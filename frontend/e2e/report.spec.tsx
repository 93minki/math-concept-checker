import { mkdirSync } from "node:fs";
import { resolve } from "node:path";
import { expect, test, type Page } from "@playwright/test";
import { renderToStaticMarkup } from "react-dom/server";
import { ReportFailureBox } from "../src/app/(protected)/diagnoses/[id]/report-parts";
import { measureTextContrast } from "./indicator-contrast";
import {
  reportScenes,
  showReport,
  stateScenes,
  type ReportScene,
} from "./report-scenes";

// 리포트 화면 (plan #66): the mockup's scenes and the account states that
// differ, as static renders. Screenshots go to experiments/report-build2/
// (git-ignored) for the visual check.
const widthsFor = (project: string) =>
  project === "mobile" ? [360, 320] : [1904, 1280];
const heightFor = (width: number) => (width === 1904 ? 965 : 800);
const shots = resolve("../experiments/report-build2");
mkdirSync(shots, { recursive: true });
const overflowX = (page: Page) =>
  page.evaluate(
    () =>
      document.documentElement.scrollWidth -
      document.documentElement.clientWidth,
  );

/** Non-text paint (fill, else border, else inset edge, else dashed
 * gradient, else the mark's color) against what is painted behind it. */
function paintContrast(nodes: Element[]) {
  const context = document.createElement("canvas").getContext("2d")!;
  const paint = (color: string) => {
    context.fillStyle = color;
    context.fillRect(0, 0, 1, 1);
  };
  const pixel = () =>
    Array.from(context.getImageData(0, 0, 1, 1).data).slice(0, 3);
  const lum = (rgb: number[]) => {
    const [r, g, b] = rgb.map((value) => {
      const n = value / 255;
      return n <= 0.04045 ? n / 12.92 : ((n + 0.055) / 1.055) ** 2.4;
    });
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
  };
  const visible = (color: string) =>
    color && color !== "transparent" && !/rgba\([^)]*,\s*0\)$/.test(color);
  return nodes.map((node) => {
    const layers: string[] = [];
    for (let at = node.parentElement; at; at = at.parentElement)
      layers.push(getComputedStyle(at).backgroundColor);
    paint("white");
    layers.reverse().forEach(paint);
    const back = pixel();
    const style = getComputedStyle(node);
    const shadow = style.boxShadow;
    const gradient = /(rgba?\([^)]*\)|oklch\([^)]*\)|color\([^)]*\))/.exec(
      style.backgroundImage,
    );
    // A dashed outline (not answered, re-critique F26) is its border.
    const border =
      style.borderTopStyle !== "none" && parseFloat(style.borderTopWidth) > 0;
    // A chip is a filled card; its outline is what tells it apart.
    const chip = node.classList.contains("sv-chip");
    paint(
      chip
        ? style.borderTopColor
        : visible(style.backgroundColor)
          ? style.backgroundColor
          : border
            ? style.borderTopColor
            : shadow && shadow !== "none"
              ? shadow.slice(0, shadow.search(/\)\s/) + 1)
              : gradient
                ? gradient[1]
                : style.color,
    );
    const fill = pixel();
    const [a, b] = [lum(back), lum(fill)];
    return {
      name: `${node.className || node.tagName} ${node.closest("[data-r]")?.getAttribute("data-r") ?? node.parentElement?.getAttribute("data-stage") ?? ""}`,
      contrast: (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05),
    };
  });
}

async function checkScene(page: Page, entry: ReportScene, label: string) {
  expect(await overflowX(page), label).toBeLessThanOrEqual(0);
  const outside = await page.locator("main *").evaluateAll((nodes) =>
    nodes
      .filter((node) => {
        const box = node.getBoundingClientRect();
        return (
          box.width > 1 &&
          // KaTeX clips its long root sign inside .hide-tail.
          !node.closest(".katex-mathml, .visually-hidden, .hide-tail") &&
          (box.right > document.documentElement.clientWidth + 0.5 ||
            box.left < -0.5)
        );
      })
      .map(
        (node) =>
          `${node.tagName}.${node.className.toString()} in ${node.closest("[class]:not(svg *)")?.className} ${JSON.stringify(node.getBoundingClientRect())}`,
      ),
  );
  expect(outside, label).toEqual([]);
  // Every control is a 44px target (grouped cells are an inert picture).
  const hits = await page
    .locator("main :is(a, button, summary)")
    .evaluateAll((nodes) =>
      nodes
        .filter(
          (node) =>
            node.getBoundingClientRect().width > 0 && !node.closest("[inert]"),
        )
        .map((node) => {
          const box = node.getBoundingClientRect();
          return {
            name: (node.getAttribute("aria-label") ?? node.textContent ?? "")
              .trim()
              .slice(0, 24),
            width: box.width,
            height: box.height,
          };
        }),
    );
  expect(hits.length, label).toBeGreaterThan(0);
  for (const hit of hits) {
    expect(hit.height, `${label} ${hit.name}`).toBeGreaterThanOrEqual(44);
    expect(hit.width, `${label} ${hit.name}`).toBeGreaterThanOrEqual(44);
  }
  // Text 4.5:1 (inside and outside the sheet).
  await page.evaluate(() => {
    for (const element of document.querySelectorAll("main *")) {
      const own = [...element.childNodes].some(
        (node) => node.nodeType === Node.TEXT_NODE && node.textContent?.trim(),
      );
      if (
        own &&
        element.getBoundingClientRect().width > 0 &&
        !element.closest(".visually-hidden, .katex-mathml, svg, [inert]")
      )
        element.setAttribute("data-text", "");
    }
  });
  const texts = await page
    .locator("[data-text]")
    .evaluateAll(measureTextContrast);
  for (const text of texts)
    expect(text.contrast, label).toBeGreaterThanOrEqual(4.5);
  // F14: stage cells (the empty ones too) and the result map read 3:1.
  const cells = await page
    .locator(
      ".rp-bar i, .rp-mini i, .rp .st-seg, .rp .st-flag, .rp-evid svg, .rp .sv-mark, .rp .sv-chip[data-r=none]",
    )
    .evaluateAll(paintContrast);
  if (entry.report) expect(cells.length, label).toBeGreaterThan(0);
  for (const cell of cells)
    expect(cell.contrast, `${label} ${cell.name}`).toBeGreaterThanOrEqual(3);
}

for (const theme of ["light", "dark"] as const) {
  test(`${theme} 리포트 장면은 넘치지 않고 44px·대비를 지키며 판정이 첫 화면에 있다`, async ({
    page,
  }, info) => {
    test.setTimeout(240_000);
    for (const width of widthsFor(info.project.name))
      for (const entry of [...reportScenes, ...stateScenes]) {
        const label = `${entry.name}@${width}`;
        await page.setViewportSize({ width, height: heightFor(width) });
        const mode = await showReport(page, entry, theme);
        await checkScene(page, entry, label);
        if (entry.report) {
          // F2: the verdict is read on the first screen.
          const verdict = (await page.locator(".rp-verdict").boundingBox())!;
          expect(verdict.y + verdict.height, label).toBeLessThanOrEqual(
            heightFor(width) - (width < 900 ? 72 : 0),
          );
          // Wide screens: concepts left, the AI text right.
          const concepts = (await page.locator(".rp-concepts").boundingBox())!;
          const side = (await page.locator(".rp-side").boundingBox())!;
          if (width >= 1280)
            expect(side.x, label).toBeGreaterThan(concepts.x + concepts.width);
          else expect(side.y, label).toBeGreaterThan(concepts.y);
        }
        // Phones and many questions: the number panel; wide: direct cells.
        if (width < 600) expect(mode, label).toBe("grouped");
        else if (entry.name !== "many") expect(mode, label).toBe("direct");
        await page.screenshot({
          path: `${shots}/${entry.name}-${width}-${theme}.png`,
          fullPage: true,
        });
      }
  });
}

test("다크 모드에서도 문제 판 안의 결과 색은 라이트와 같다 (F18)", async ({
  page,
}) => {
  const entry = reportScenes.find((value) => value.name === "prime")!;
  const colors = async (theme: "light" | "dark") => {
    await showReport(page, entry, theme);
    return page.evaluate(() =>
      [".problem-sheet", ".report-choice-wrong", ".report-choice-correct"].map(
        (selector) => {
          const style = getComputedStyle(document.querySelector(selector)!);
          return [style.backgroundColor, style.borderColor, style.color];
        },
      ),
    );
  };
  const light = await colors("light");
  expect(await colors("dark")).toEqual(light);
  expect(light[0][0]).toBe("rgb(255, 255, 255)");
});

test("리포트를 쓰는 중에서 실패로 바뀌어도 아래가 움직이지 않는다 (F22)", async ({
  page,
}, info) => {
  const writing = stateScenes.find((value) => value.name === "writing")!;
  for (const width of widthsFor(info.project.name))
    for (const failure of ["failed", "answers_changed", "no_report"] as const) {
      await page.setViewportSize({ width, height: heightFor(width) });
      await showReport(page, writing, "light");
      const box = renderToStaticMarkup(
        <ReportFailureBox failure={failure} action={() => {}} />,
      );
      const shift = await page.evaluate(async (markup) => {
        let total = 0;
        const observer = new PerformanceObserver((list) => {
          for (const entry of list.getEntries())
            total += (entry as unknown as { value: number }).value;
        });
        observer.observe({ type: "layout-shift" });
        const wait = document.querySelector(".rp-wait")!;
        const holder = document.createElement("div");
        holder.innerHTML = markup;
        wait.replaceWith(holder.firstElementChild!);
        await new Promise((done) =>
          requestAnimationFrame(() => requestAnimationFrame(done)),
        );
        await new Promise((done) => setTimeout(done, 100));
        observer.disconnect();
        return total;
      }, box);
      expect(shift, `${failure}@${width}`).toBeLessThan(0.05);
    }
});
