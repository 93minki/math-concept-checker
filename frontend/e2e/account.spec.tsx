import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { expect, test, type Page } from "@playwright/test";
import type { ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import {
  AccountGroup,
  AccountHead,
  LeaveSection,
  PasswordRow,
  SecurityGroup,
  ThemeGroup,
  type AccountState,
  type LoadFailure,
  type PasswordError,
  type PasswordValues,
} from "../src/app/(protected)/account/account-view";
import {
  PhoneHeader,
  PhoneTabBar,
  accountItem,
  studentItems,
} from "../src/app/(protected)/home-actions";
import PrivacyConsent, {
  PrivacyConsentContent,
} from "../src/app/privacy-consent";
import { measureTextContrast } from "./indicator-contrast";

// Static renders of "내 정보" (the logged-in page needs Supabase) in the
// mockup's scenes (experiments/account-mockups/account.html, plan #62).
const styles = [
  "node_modules/@astryxdesign/core/src/reset.css",
  "node_modules/@astryxdesign/core/dist/astryx.css",
  "src/themes/concept/concept.css",
  "src/app/globals.css",
  "src/app/(protected)/history/history.css",
  "src/app/(protected)/account/account.css",
]
  .map((path) => readFileSync(resolve(path), "utf8"))
  .join("\n");

const email = "haneul.kim@example.com";
const now = new Date("2026-12-31T03:00:00Z");
const ready = (kakao = false): AccountState => ({
  kind: "ready",
  info: {
    email: kakao ? "haneul@kakao.example" : email,
    createdAt: "2026-11-10T03:00:00Z",
    kakao,
  },
});
const filled = {
  current: "oldpass1",
  password: "newpass12",
  repeat: "newpass12",
};
const blank: PasswordValues = { current: "", password: "", repeat: "" };
function password(
  open: boolean,
  options: {
    error?: PasswordError;
    repeat?: string;
    done?: boolean;
    values?: PasswordValues;
    checked?: boolean;
  } = {},
) {
  return (
    <PasswordRow
      email={email}
      open={open}
      values={
        options.values ??
        (open && options.repeat !== undefined
          ? { ...filled, repeat: options.repeat }
          : open
            ? filled
            : blank)
      }
      error={options.error ?? null}
      done={options.done ?? false}
      checked={options.checked}
    />
  );
}
const failed = (reason: LoadFailure): AccountState => ({
  kind: "failed",
  reason,
});
/** The page as account.tsx lays it out (re-critique F3). */
function accountPage(state: AccountState, row?: ReactNode) {
  return (
    <main className="study-page">
      <div className="history-view ac">
        <AccountHead />
        <div className="ac-cols">
          <div className="ac-col">
            <AccountGroup state={state} now={now} />
          </div>
          <div className="ac-col">
            <SecurityGroup state={state} password={row} />
            <ThemeGroup />
          </div>
        </div>
        {state.kind === "ready" && <LeaveSection kakao={state.info.kakao} />}
      </div>
    </main>
  );
}
const scenes: { name: string; markup: ReactNode }[] = [
  { name: "base", markup: accountPage(ready(), password(false)) },
  { name: "kakao", markup: accountPage(ready(true)) },
  { name: "loading", markup: accountPage({ kind: "loading" }) },
  { name: "loaderr", markup: accountPage(failed("offline")) },
  { name: "loadsession", markup: accountPage(failed("session")) },
  { name: "loadother", markup: accountPage(failed("other")) },
  {
    name: "pw-checked",
    markup: accountPage(
      ready(),
      password(true, { values: blank, checked: true }),
    ),
  },
  {
    name: "pw-limit",
    markup: accountPage(ready(), password(true, { error: "limit" })),
  },
  {
    name: "pw-mismatch",
    markup: accountPage(ready(), password(true, { repeat: "newpass1" })),
  },
  {
    name: "pw-wrong",
    markup: accountPage(ready(), password(true, { error: "wrong" })),
  },
  {
    name: "pw-offline",
    markup: accountPage(ready(), password(true, { error: "failed" })),
  },
  {
    name: "pw-done",
    markup: accountPage(ready(), password(false, { done: true })),
  },
];

async function show(page: Page, markup: string, theme: "light" | "dark") {
  await page.emulateMedia({ colorScheme: theme });
  await page.setContent(
    `<meta name="viewport" content="width=device-width, initial-scale=1"><style>${styles}</style><body style="background:var(--color-background-body)"><div data-astryx-theme="concept" style="display:contents"><div class="protected-layout"><a class="skip-link" href="#main-content">본문으로 건너뛰기</a><aside class="study-sidebar"></aside><div class="protected-content" id="main-content">${markup}</div></div></div></body>`,
  );
  await page.evaluate((mode) => {
    document.documentElement.dataset.theme = mode;
  }, theme);
}
const overflowX = (page: Page) =>
  page.evaluate(
    () =>
      document.documentElement.scrollWidth -
      document.documentElement.clientWidth,
  );
/** Marks every visible element with its own text, outside disabled controls
 * (before hydration the theme toggles are disabled in a static render). */
const markTexts = (page: Page) =>
  page.evaluate(() => {
    let count = 0;
    for (const element of document.querySelectorAll("main *")) {
      const own = [...element.childNodes].some(
        (node) => node.nodeType === Node.TEXT_NODE && node.textContent?.trim(),
      );
      if (
        own &&
        element.getBoundingClientRect().width > 0 &&
        !element.closest('[aria-disabled="true"], [disabled], .visually-hidden')
      ) {
        element.setAttribute("data-text", "");
        count++;
      }
    }
    return count;
  });
const widthsFor = (project: string) =>
  project === "mobile" ? [360, 320] : [1904, 1280];

for (const theme of ["light", "dark"] as const) {
  test(`${theme} 내 정보 화면은 넘치지 않고 44px·대비 4.5:1을 지키며 컨트롤이 제 폭이다`, async ({
    page,
  }, info) => {
    for (const width of widthsFor(info.project.name))
      for (const scene of scenes) {
        const label = `${scene.name}@${width}`;
        await page.setViewportSize({ width, height: 900 });
        await show(page, renderToStaticMarkup(scene.markup), theme);
        expect(await overflowX(page), label).toBeLessThanOrEqual(0);

        // Nothing sticks out of the page or is cut inside its box.
        const boxes = await page.locator("main *").evaluateAll((nodes) =>
          nodes.map((node) => {
            const box = node.getBoundingClientRect();
            return {
              name: `${node.tagName}.${node.className.toString()}`,
              outside:
                box.width > 0 &&
                (box.right > document.documentElement.clientWidth + 0.5 ||
                  box.left < -0.5),
              clipped:
                box.width > 0 &&
                getComputedStyle(node).overflow !== "visible" &&
                node.scrollWidth > node.clientWidth + 1,
            };
          }),
        );
        expect(
          boxes.filter((box) => box.outside),
          label,
        ).toEqual([]);
        expect(
          boxes.filter(
            (box) => box.clipped && !box.name.includes("visually-hidden"),
          ),
          label,
        ).toEqual([]);

        // Every button and field is a 44px target.
        const hits = await page
          .locator(".ac :is(a, button, input:not([type='hidden']))")
          .evaluateAll((nodes) =>
            nodes
              .map((node) => node.getBoundingClientRect())
              .filter((box) => box.width > 0)
              .map((box) => ({ width: box.width, height: box.height })),
          );
        expect(hits.length, label).toBeGreaterThan(3);
        for (const hit of hits) {
          expect(hit.height, label).toBeGreaterThanOrEqual(44);
          expect(hit.width, label).toBeGreaterThanOrEqual(44);
        }

        // All text reads at 4.5:1, the danger red and the hints included.
        expect(await markTexts(page), label).toBeGreaterThan(5);
        const texts = await page
          .locator("[data-text]")
          .evaluateAll(measureTextContrast);
        for (const text of texts)
          expect(text.contrast, label).toBeGreaterThanOrEqual(4.5);

        // F1: buttons keep their own width, fields at most 24rem.
        const card = await page.locator(".ac-card").first().boundingBox();
        for (const box of await page
          .locator(".ac .astryx-button:visible")
          .evaluateAll((nodes) =>
            nodes.map((node) => node.getBoundingClientRect().width),
          ))
          expect(box, label).toBeLessThan(card!.width * 0.75);
        for (const box of await page
          .locator(".ac input[type='password']")
          .evaluateAll((nodes) =>
            nodes.map((node) => node.getBoundingClientRect().width),
          ))
          expect(box, label).toBeLessThanOrEqual(24 * 16 + 0.5);

        // F17: the body's sign-out is for phones only (DESIGN.md).
        await expect(page.locator(".ac-row.ac-phone-only"), label).toBeVisible({
          visible: width < 900,
        });

        // Re-critique F16: each button sits under its own words.
        for (const split of await page
          .locator(".ac-split")
          .evaluateAll((nodes) =>
            nodes
              .filter((node) => node.getBoundingClientRect().width > 0)
              .map((node) => {
                const text = node.firstElementChild!.getBoundingClientRect();
                const button = node
                  .querySelector(".astryx-button")!
                  .getBoundingClientRect();
                return {
                  below: button.top >= text.bottom - 0.5,
                  left: Math.abs(button.left - text.left),
                };
              }),
          )) {
          expect(split.below, label).toBe(true);
          expect(split.left, label).toBeLessThanOrEqual(1);
        }

        // Re-critique F18: the theme choices are one line, or one per line
        // across the card, never a pill wrapped into two lines.
        const choices = await page
          .locator(".ac-theme button")
          .evaluateAll((nodes) =>
            nodes.map((node) => node.getBoundingClientRect().toJSON()),
          );
        const rows = new Set(choices.map((box) => Math.round(box.top))).size;
        expect([1, choices.length], label).toContain(rows);

        // Re-critique F14: the email breaks only after "@".
        const email = page.locator(".ac-email");
        if (await email.count()) {
          const lines = await email.evaluate((node) => {
            const range = document.createRange();
            range.selectNodeContents(node);
            return [...range.getClientRects()].length;
          });
          const text = (await email.textContent()) ?? "";
          if (lines > 1) {
            // The first line ends with "@".
            const first = await email.evaluate((node) => {
              const range = document.createRange();
              range.setStart(node.firstChild!, 0);
              range.setEnd(
                node.firstChild!,
                node.firstChild!.textContent!.length,
              );
              return range.getClientRects().length;
            });
            expect(first, `${label} ${text}`).toBe(1);
          }
        }
      }
  });

  test(`${theme} 넓은 화면은 두 칸, 폰은 한 칸이고 위험 빨강은 데이터 빨강이다`, async ({
    page,
  }, info) => {
    const width = info.project.name === "mobile" ? 360 : 1280;
    await page.setViewportSize({ width, height: 900 });
    await show(
      page,
      renderToStaticMarkup(
        accountPage(ready(), password(true, { error: "wrong" })),
      ),
      theme,
    );
    const [left, right] = await page
      .locator(".ac-col")
      .evaluateAll((nodes) =>
        nodes.map((node) => node.getBoundingClientRect().toJSON()),
      );
    if (width >= 900) expect(right.left).toBeGreaterThan(left.right);
    else expect(right.top).toBeGreaterThanOrEqual(left.bottom);
    // Re-critique F3: 회원 탈퇴 is the page's end, below both columns, its
    // rule as wide as the content and its text narrow.
    const leave = await page.locator(".ac-leave").boundingBox();
    const cols = await page.locator(".ac-cols").boundingBox();
    expect(leave!.y).toBeGreaterThanOrEqual(cols!.y + cols!.height);
    expect(Math.abs(leave!.width - cols!.width)).toBeLessThanOrEqual(1);
    expect(
      (await page.locator(".ac-leave-body").boundingBox())!.width,
    ).toBeLessThanOrEqual(36 * 16 + 0.5);

    // One left line for the head and the first column.
    const head = await page.locator(".hv-head").boundingBox();
    expect(Math.abs(head!.x - left.left)).toBeLessThanOrEqual(1);

    const red = theme === "light" ? "rgb(211, 17, 48)" : "rgb(251, 125, 135)";
    const look = await page.evaluate(() => ({
      withdraw: getComputedStyle(document.querySelector(".ac-withdraw")!)
        .borderTopColor,
      withdrawText: getComputedStyle(document.querySelector(".ac-withdraw")!)
        .color,
      withdrawBg: getComputedStyle(document.querySelector(".ac-withdraw")!)
        .backgroundColor,
      error: getComputedStyle(document.querySelector(".ac-err")!).color,
      invalid: getComputedStyle(
        document.querySelector("input[aria-invalid='true']")!,
      ).borderTopColor,
    }));
    expect(look).toEqual({
      withdraw: red,
      withdrawText: red,
      withdrawBg: "rgba(0, 0, 0, 0)",
      error: red,
      invalid: red,
    });
    if (width >= 900) {
      // Closed, the two columns are about as tall (right: password +
      // theme).
      await show(
        page,
        renderToStaticMarkup(accountPage(ready(), password(false))),
        theme,
      );
      const heights = await page
        .locator(".ac-col")
        .evaluateAll((nodes) =>
          nodes.map((node) => node.getBoundingClientRect().height),
        );
      expect(Math.abs(heights[0] - heights[1])).toBeLessThan(120);
    }
    // The failure card is not tinted like an alert (F2).
    await show(
      page,
      renderToStaticMarkup(accountPage(failed("offline"))),
      theme,
    );
    expect(
      await page
        .locator(".ac-failed")
        .evaluate((node) => getComputedStyle(node).backgroundColor),
    ).toBe("rgba(0, 0, 0, 0)");
  });

  test(`${theme} 개인정보 처리 안내는 안쪽 스크롤 칸이 없고 가입 화면의 칸은 그대로다`, async ({
    page,
  }) => {
    await show(
      page,
      renderToStaticMarkup(
        <main className="study-page">
          <div className="ac-dialog-text" id="dialog">
            <PrivacyConsentContent inDialog />
          </div>
          <div className="auth-page" id="signup">
            <PrivacyConsent checked={false} onChange={() => {}} />
          </div>
        </main>,
      ),
      theme,
    );
    const box = (selector: string) =>
      page.locator(selector).evaluate((node) => {
        const style = getComputedStyle(node);
        return {
          overflow: style.overflowY,
          maxHeight: style.maxHeight,
          scrolls: node.scrollHeight > node.clientHeight + 1,
        };
      });
    expect(await box("#dialog .privacy-consent-content")).toEqual({
      overflow: "visible",
      maxHeight: "none",
      scrolls: false,
    });
    expect(await box("#signup .privacy-consent-content")).toMatchObject({
      overflow: "auto",
      maxHeight: "220px",
    });
  });

  test(`${theme} 폰에서 Tab 포커스가 아래 탭 바에 가리지 않는다`, async ({
    page,
  }, info) => {
    test.skip(info.project.name !== "mobile", "폰 너비 전용");
    for (const width of [360, 320]) {
      await page.setViewportSize({ width, height: 640 });
      await show(
        page,
        renderToStaticMarkup(
          <div className="protected-layout">
            <PhoneHeader home="/" />
            <div className="protected-content">
              {accountPage(ready(), password(true, { error: "failed" }))}
            </div>
            <PhoneTabBar
              items={[...studentItems, accountItem]}
              pathname="/account"
            />
          </div>,
        ),
        theme,
      );
      await page.evaluate(() => window.scrollTo(0, 0));
      await page.locator(".ac button").first().focus();
      let steps = 0;
      for (; steps < 40; steps++) {
        const box = await page.evaluate(() => {
          const node = document.activeElement!.getBoundingClientRect();
          const tabbar = document
            .querySelector(".phone-tabbar")!
            .getBoundingClientRect();
          return {
            inBar: !document.activeElement!.closest("main"),
            bottom: node.bottom,
            top: tabbar.top,
          };
        });
        if (box.inBar) break;
        expect(box.bottom).toBeLessThanOrEqual(box.top);
        await page.keyboard.press("Tab");
      }
      expect(steps).toBeGreaterThan(8);
    }
  });

  test(`${theme} 불러오는 중에서 실패로 바뀌어도 화면이 거의 움직이지 않는다`, async ({
    page,
  }, info) => {
    // Re-critique F19 (was 0.0765 on a phone): only the parts React swaps
    // change; everything else stays and is measured by the browser.
    const widths = info.project.name === "mobile" ? [360, 320] : [1280];
    for (const width of widths)
      for (const reason of ["offline", "other", "session"] as const) {
        const label = `${reason}@${width}`;
        await page.setViewportSize({ width, height: 800 });
        await show(
          page,
          renderToStaticMarkup(accountPage({ kind: "loading" })),
          theme,
        );
        const after = renderToStaticMarkup(accountPage(failed(reason)));
        const shift = await page.evaluate(async (html) => {
          const next = new DOMParser().parseFromString(html, "text/html");
          let total = 0;
          new PerformanceObserver((list) => {
            for (const entry of list.getEntries())
              total += (entry as unknown as { value: number }).value;
          }).observe({ type: "layout-shift" });
          const frame = () =>
            new Promise((done) =>
              requestAnimationFrame(() => requestAnimationFrame(done)),
            );
          await frame();
          for (const selector of [".ac-top", ".ac-hold"])
            document
              .querySelector(selector)!
              .replaceWith(next.querySelector(selector)!);
          await frame();
          await frame();
          return total;
        }, after);
        expect(shift, label).toBeLessThan(0.02);
      }
  });

  test(`${theme} 데스크톱에서 내용이 짧으면 세로 스크롤이 생기지 않는다`, async ({
    page,
  }, info) => {
    test.skip(info.project.name === "mobile", "데스크톱 전용");
    // Re-critique F12: the 100dvh sidebar plus the body's 24px bottom
    // padding made a 24px scroll on every short protected page.
    await page.setViewportSize({ width: 1280, height: 900 });
    await show(
      page,
      renderToStaticMarkup(accountPage({ kind: "loading" })),
      theme,
    );
    expect(
      await page.evaluate(
        () => document.documentElement.scrollHeight - window.innerHeight,
      ),
    ).toBeLessThanOrEqual(0);
    // The skip link takes no grid cell: the content is still beside the
    // sidebar.
    const content = await page.locator(".protected-content").boundingBox();
    expect(content!.x).toBeGreaterThan(12 * 16);
    // Out of sight until focused, then on screen.
    const link = page.locator(".skip-link");
    expect(
      (await link.boundingBox())!.y + (await link.boundingBox())!.height,
    ).toBeLessThanOrEqual(0);
    await page.keyboard.press("Tab");
    await expect(link).toBeFocused();
    expect((await link.boundingBox())!.y).toBeGreaterThanOrEqual(0);
  });
}
