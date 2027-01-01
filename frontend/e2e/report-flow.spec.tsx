import { realpathSync } from "node:fs";
import { createRequire } from "node:module";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { expect, test, type Page } from "@playwright/test";
import { apiBase } from "./report-flow/stubs";
import { reportPage, reportScenes, type ReportScene } from "./report-scenes";

// 리포트 도착 (re-critique F1, F23, F24): the real ReportView — its state,
// the short delay before the "쓰고 있어요" box, the kept place and the
// reading position — bundled into a plain page (Next.js and Supabase
// stubbed, e2e/report-flow/stubs.tsx) and fed GET /report by page.route
// with a delay. Not the static scenes of report.spec.tsx.

const widthsFor = (project: string) =>
  project === "mobile" ? [360, 320] : [1904, 1280];
const heightFor = (width: number) => (width === 1904 ? 965 : 800);

let bundle = "";
test.beforeAll(async () => {
  test.setTimeout(120_000);
  // vite comes with @vitejs/plugin-react (a dev dependency already).
  // (pnpm: resolved from the plugin's real folder, not the link.)
  const plugin = createRequire(
    realpathSync(resolve("node_modules/@vitejs/plugin-react/package.json")),
  );
  type Chunk = { type: string; code?: string };
  const vite = (await import(pathToFileURL(plugin.resolve("vite")).href)) as {
    build: (
      config: Record<string, unknown>,
    ) => Promise<{ output: Chunk[] } | { output: Chunk[] }[]>;
  };
  const react = (await import("@vitejs/plugin-react")).default;
  const stubs = resolve("e2e/report-flow/stubs.tsx");
  const output = await vite.build({
    configFile: false,
    logLevel: "warn",
    root: resolve("."),
    plugins: [
      {
        // The page gets the same stylesheets as the scenes (reportPage).
        name: "no-css",
        enforce: "pre",
        resolveId: (id: string) => (id.endsWith(".css") ? "\0no-css" : null),
        load: (id: string) => (id === "\0no-css" ? "export default {};" : null),
      },
      react(),
    ],
    resolve: {
      alias: [
        { find: /^next\/navigation$/, replacement: stubs },
        { find: /^next\/image$/, replacement: stubs },
        {
          find: /^next\/link$/,
          replacement: resolve("e2e/report-flow/link.tsx"),
        },
        { find: /^@\/lib\/supabase\/client$/, replacement: stubs },
        { find: /^@\/lib\/env$/, replacement: stubs },
        { find: /^@\//, replacement: `${resolve("src")}/` },
      ],
    },
    define: {
      "process.env.NODE_ENV": JSON.stringify("production"),
    },
    build: {
      write: false,
      minify: false,
      lib: {
        entry: resolve("e2e/report-flow/entry.tsx"),
        formats: ["iife"],
        name: "reportFlow",
      },
    },
  });
  const results = Array.isArray(output) ? output : [output];
  for (const result of results)
    for (const file of result.output)
      if (file.type === "chunk") bundle += file.code ?? "";
  expect(bundle.length).toBeGreaterThan(1000);
});

/**
 * Records layout shifts and whether the waiting box ever showed, from the
 * page's first frame (a script before the bundle: setContent runs no init
 * scripts).
 */
function watch() {
  const flow = window as unknown as {
    shifts: { value: number; sources: string[] }[];
    waitSeen: boolean;
    watching?: boolean;
  };
  flow.shifts = [];
  flow.waitSeen = false;
  // setContent keeps the window (document.open), so the observers stay:
  // start them once.
  if (flow.watching) return;
  flow.watching = true;
  new PerformanceObserver((list) => {
    for (const entry of list.getEntries()) {
      const shift = entry as unknown as {
        value: number;
        hadRecentInput: boolean;
        sources?: { node?: Node | null }[];
      };
      if (shift.hadRecentInput) continue;
      flow.shifts.push({
        value: shift.value,
        sources: (shift.sources ?? []).map((source) =>
          source.node instanceof Element
            ? `${source.node.tagName}.${source.node.className}`
            : String(source.node?.nodeName),
        ),
      });
    }
  }).observe({ type: "layout-shift", buffered: true });
  new MutationObserver(() => {
    if (document.querySelector(".rp-wait")) flow.waitSeen = true;
  }).observe(document, { childList: true, subtree: true });
}

type Flow = {
  /** Lets GET /report answer. */
  release: () => void;
};
/** Opens the report page; GET /report waits until `release()`. */
async function openFlow(
  page: Page,
  entry: ReportScene,
  width: number,
  theme: "light" | "dark" = "light",
): Promise<Flow> {
  await page.setViewportSize({ width, height: heightFor(width) });
  await page.emulateMedia({ colorScheme: theme });
  let release = () => {};
  const gate = new Promise<void>((done) => {
    release = done;
  });
  await page.unroute(`${apiBase}/**`);
  await page.route(`${apiBase}/**`, async (route) => {
    const url = route.request().url();
    if (route.request().method() === "GET" && url.endsWith("/report")) {
      await gate;
      return route.fulfill({ json: entry.report });
    }
    return route.fulfill({ status: 404, json: { detail: null } });
  });
  // A function, so "$&" and the like in the bundle are not patterns.
  const html = reportPage(<div id="flow" />, "history").replace(
    "</body>",
    () =>
      `<script>(${watch.toString()})()</script><script>window.reportFlow=${JSON.stringify({ diagnosis: entry.diagnosis })}</script><script>${bundle.replaceAll("</script", "<\\/script")}</script></body>`,
  );
  const errors: string[] = [];
  page.removeAllListeners("pageerror");
  page.on("pageerror", (error) => errors.push(error.message));
  await page.setContent(html);
  await expect(page.locator(".rp-name h1"), errors.join("\n")).toBeAttached();
  await page.evaluate((value) => {
    document.documentElement.dataset.theme = value;
  }, theme);
  return { release };
}

const shifts = (page: Page) =>
  page.evaluate(
    () =>
      (window as unknown as { shifts: { value: number; sources: string[] }[] })
        .shifts,
  );
const total = (list: { value: number }[]) =>
  list.reduce((sum, shift) => sum + shift.value, 0);
const settle = (page: Page) =>
  page.evaluate(
    () =>
      new Promise((done) =>
        requestAnimationFrame(() =>
          requestAnimationFrame(() => setTimeout(done, 300)),
        ),
      ),
  );

// The longest summary (prime: 7 concepts) and the shortest (no-deep: 3).
const scenes = ["prime", "no-deep"].map((name) =>
  reportScenes.find((entry) => entry.name === name)!,
);

test("이미 있는 리포트를 다시 열면 기다림 상자 없이 바로 그리고 움직이지 않는다 (재크리틱 F1, F23)", async ({
  page,
}, info) => {
  for (const width of widthsFor(info.project.name))
    for (const entry of scenes) {
      const label = `${entry.name}@${width}`;
      const flow = await openFlow(page, entry, width);
      // A stored report answers fast (well within the delay).
      await page.waitForTimeout(150);
      flow.release();
      await expect(page.locator(".rp-verdict"), label).toBeVisible();
      await settle(page);
      await page.waitForTimeout(800);
      const waitSeen = await page.evaluate(
        () => (window as unknown as { waitSeen: boolean }).waitSeen,
      );
      expect(waitSeen, label).toBe(false);
      await expect(
        page.locator(".rp [role=status].visually-hidden"),
      ).toHaveText("");
      const list = await shifts(page);
      expect(total(list), `${label} ${JSON.stringify(list)}`).toBeLessThan(
        0.05,
      );
    }
});

test("기다린 뒤 리포트가 와도 문제별 결과가 움직이지 않는다 (재크리틱 F1, F24)", async ({
  page,
}, info) => {
  test.setTimeout(120_000);
  for (const width of widthsFor(info.project.name))
    for (const theme of ["light", "dark"] as const)
      for (const entry of scenes) {
        const label = `${entry.name}@${width} ${theme}`;
        const flow = await openFlow(page, entry, width, theme);
        await expect(page.locator(".rp-wait"), label).toBeVisible();
        await expect(page.locator(".rp-results"), label).toBeVisible();
        // While waiting the results start below the first screen.
        const results = (await page.locator(".rp-results").boundingBox())!;
        expect(results.y, label).toBeGreaterThanOrEqual(heightFor(width) - 1);
        await page.waitForTimeout(1200);
        flow.release();
        await expect(page.locator(".rp-verdict"), label).toBeVisible();
        await settle(page);
        const list = await shifts(page);
        expect(total(list), `${label} ${JSON.stringify(list)}`).toBeLessThan(
          0.05,
        );
        // A report written while the student waited is read out (F23).
        await expect(
          page.locator(".rp [role=status].visually-hidden"),
        ).toContainText("리포트를 다 썼어요.");
      }
});

for (const anchoring of ["auto", "none"] as const)
  test(`결과를 읽는 중에 리포트가 와도 읽던 위치가 그대로다 (scroll anchoring ${anchoring}, 재크리틱 F1)`, async ({
    page,
  }, info) => {
    test.setTimeout(120_000);
    for (const width of widthsFor(info.project.name))
      for (const entry of scenes) {
        const label = `${entry.name}@${width}`;
        const flow = await openFlow(page, entry, width);
        // "none": no scroll anchoring, as in Safari — the code keeps it.
        if (anchoring === "none")
          await page.addStyleTag({
            content: "html, body, * { overflow-anchor: none !important; }",
          });
        await expect(page.locator(".rp-wait"), label).toBeVisible();
        await page.locator("#rp-q-title").evaluate((node) => {
          const top = node.getBoundingClientRect().top + window.scrollY;
          window.scrollTo(0, top - 120);
        });
        await settle(page);
        const before = await page
          .locator("#rp-q-title")
          .evaluate((node) => node.getBoundingClientRect().top);
        expect(
          await page.evaluate(() => window.scrollY),
          label,
        ).toBeGreaterThan(0);
        expect(before, label).toBeGreaterThan(0);
        expect(before, label).toBeLessThan(heightFor(width));
        flow.release();
        await expect(page.locator(".rp-verdict"), label).toBeAttached();
        await settle(page);
        const after = await page
          .locator("#rp-q-title")
          .evaluate((node) => node.getBoundingClientRect().top);
        expect(Math.abs(after - before), label).toBeLessThanOrEqual(2);
        expect(total(await shifts(page)), label).toBeLessThan(0.05);
      }
  });
