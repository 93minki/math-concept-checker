import { expect, test, type Page } from "@playwright/test";
import { renderToStaticMarkup } from "react-dom/server";
import {
  measureIndicatorContrast,
  measureTextContrast,
} from "./indicator-contrast";
import {
  choose,
  dialogScenes,
  fraction,
  passScene,
  showSolve,
  solveScene,
  solveScenes,
} from "./solve-scenes";

// 풀이 화면 (F-06, plan #64): the mockup's scenes as static renders.
const widthsFor = (project: string) =>
  project === "mobile" ? [360, 320] : [1904, 1280];
const heightFor = (width: number) => (width === 1904 ? 965 : 800);
const scene = (name: string) =>
  solveScenes.find((entry) => entry.name === name)!.markup;
const overflowX = (page: Page) =>
  page.evaluate(
    () =>
      document.documentElement.scrollWidth -
      document.documentElement.clientWidth,
  );
/** Marks every visible element with its own text, outside disabled
 * controls (WCAG 1.4.3 exempts inactive components). */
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
        !element.closest(
          '[aria-disabled="true"], [disabled], .visually-hidden, .katex-mathml, svg',
        )
      ) {
        element.setAttribute("data-text", "");
        count++;
      }
    }
    return count;
  });

for (const theme of ["light", "dark"] as const) {
  test(`${theme} 풀이 화면 장면은 넘치거나 잘리지 않고 44px·대비 4.5:1, 진행 막대 3:1을 지킨다`, async ({
    page,
  }, info) => {
    for (const width of widthsFor(info.project.name))
      for (const entry of [...solveScenes, ...dialogScenes]) {
        const label = `${entry.name}@${width}`;
        await page.setViewportSize({ width, height: heightFor(width) });
        await showSolve(page, entry.markup, theme);
        expect(await overflowX(page), label).toBeLessThanOrEqual(0);

        const boxes = await page.locator("main *").evaluateAll((nodes) =>
          nodes.map((node) => {
            const box = node.getBoundingClientRect();
            const style = getComputedStyle(node);
            return {
              name: `${node.tagName}.${node.className.toString()}`,
              // The bar's fill slides inside its clipped track; Astryx's
              // visually hidden live regions sit at 1px.
              outside:
                box.width > 1 &&
                !node.closest(".katex-mathml, .astryx-progress-bar-track") &&
                (box.right > document.documentElement.clientWidth + 0.5 ||
                  box.left < -0.5),
              clipped:
                box.width > 1 &&
                node.tagName !== "TEXTAREA" &&
                !node.closest(".katex, .visually-hidden, .astryx-button") &&
                (style.overflowX !== "visible" ||
                  style.textOverflow === "ellipsis") &&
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

        // Every control is a 44px target (F27: the back link too).
        const hits = await page
          .locator("main :is(a, button, label.choice, textarea)")
          .evaluateAll((nodes) =>
            nodes
              .filter((node) => node.getBoundingClientRect().width > 0)
              .map((node) => {
                const box = node.getBoundingClientRect();
                return {
                  name: (
                    node.getAttribute("aria-label") ??
                    node.textContent ??
                    ""
                  ).slice(0, 20),
                  width: box.width,
                  height: box.height,
                };
              }),
          );
        // The grading wait has no control on purpose (F2).
        if (entry.name !== "grading")
          expect(hits.length, label).toBeGreaterThan(0);
        for (const hit of hits) {
          expect(hit.height, `${label} ${hit.name}`).toBeGreaterThanOrEqual(44);
          expect(hit.width, `${label} ${hit.name}`).toBeGreaterThanOrEqual(44);
        }

        expect(await markTexts(page), label).toBeGreaterThan(1);
        const texts = await page
          .locator("[data-text]")
          .evaluateAll(measureTextContrast);
        for (const text of texts)
          expect(text.contrast, label).toBeGreaterThanOrEqual(4.5);

        // F7: the answered part of the bar reads against its track and the
        // page (non-text 3:1).
        const bars = await page
          .locator(".sv-progress .astryx-progress-bar-fill")
          .evaluateAll(measureIndicatorContrast);
        for (const bar of bars) {
          expect(bar.trackContrast, label).toBeGreaterThanOrEqual(3);
          expect(bar.backgroundContrast, label).toBeGreaterThanOrEqual(3);
        }
      }
  });

  test(`${theme} 넓은 화면은 문제 판(720px 이하)과 번호 카드 두 칸, 폰은 한 칸에 접는 번호 목록이다`, async ({
    page,
  }, info) => {
    for (const width of widthsFor(info.project.name)) {
      await page.setViewportSize({ width, height: heightFor(width) });
      await showSolve(page, scene("base"), theme);
      const sheet = (await page.locator(".problem-sheet").boundingBox())!;
      const nav = (await page.locator(".sv-nav").boundingBox())!;
      const toggle = page.locator(".sv-disclose");
      if (width >= 900) {
        // F12: the sheet stays near 720px, the list sits beside it.
        expect(sheet.width).toBeLessThanOrEqual(720.5);
        expect(sheet.width).toBeGreaterThan(600);
        expect(nav.x).toBeGreaterThan(sheet.x + sheet.width);
        expect(Math.abs(nav.y - sheet.y)).toBeLessThan(200);
        await expect(toggle).toBeHidden();
        await expect(page.locator(".sv-chips")).toBeVisible();
        expect(
          await page
            .locator(".sv-nav")
            .evaluate((node) => getComputedStyle(node).position),
        ).toBe("sticky");
      } else {
        expect(nav.y).toBeGreaterThan(sheet.y + sheet.height);
        await expect(toggle).toBeVisible();
        await expect(toggle).toHaveAttribute("aria-expanded", "false");
        await expect(page.locator(".sv-chips")).toBeHidden();
      }
      // F11: current / answered / empty differ in shape, not color alone.
      const chips = await page.locator(".sv-chip").evaluateAll((nodes) =>
        nodes.map((node) => ({
          state: node.getAttribute("data-state"),
          current: node.getAttribute("aria-current"),
          mark: !!node.querySelector(".sv-mark svg"),
          border: getComputedStyle(node).borderTopWidth,
        })),
      );
      expect(chips[2]).toMatchObject({ current: "step", border: "2px" });
      expect(chips[0]).toMatchObject({ state: "answered", mark: true });
      expect(chips[5]).toMatchObject({ state: "empty", mark: false });
    }
  });

  test(`${theme} 고른 보기는 보라 고정값이고 문제 판은 흰 판·검은 글씨다`, async ({
    page,
  }) => {
    await showSolve(page, scene("base"), theme);
    const chosen = page.locator(".choice:has(input:checked)");
    await expect(chosen).toHaveCSS("border-top-color", "rgb(103, 68, 197)");
    await expect(chosen).toHaveCSS("background-color", "rgb(241, 237, 252)");
    await expect(chosen.locator(".choice-number")).toHaveCSS(
      "background-color",
      "rgb(103, 68, 197)",
    );
    await expect(page.locator(".problem-sheet")).toHaveCSS(
      "background-color",
      "rgb(255, 255, 255)",
    );
    // F23: the body sits on the sheet, no box inside the box.
    await expect(page.locator(".problem-sheet .question")).toHaveCSS(
      "border-top-width",
      "0px",
    );
    await expect(page.locator(".problem-sheet .question")).toHaveCSS(
      "background-color",
      "rgba(0, 0, 0, 0)",
    );
  });

  test(`${theme} 폰 첫 화면에 보기 다섯 개와 이전·다음이 탭 바 위에 보이고 머리는 고정되지 않는다`, async ({
    page,
  }, info) => {
    test.skip(info.project.name !== "mobile", "폰 너비 전용");
    for (const width of [360, 320]) {
      // The mockup's measurement: 800px tall (measure.json first screen).
      await page.setViewportSize({ width, height: 800 });
      await showSolve(page, scene("base"), theme);
      const first = await page.evaluate(() => {
        const bar = document
          .querySelector(".phone-tabbar")!
          .getBoundingClientRect().top;
        const fully = (node: Element) => {
          const box = node.getBoundingClientRect();
          return box.top >= 0 && box.bottom <= bar;
        };
        return {
          choices: [...document.querySelectorAll("label.choice")].filter(fully)
            .length,
          actions: fully(document.querySelector(".sv-actions")!),
        };
      });
      expect(first, `${width}`).toEqual({ choices: 5, actions: true });
      // F17: the head scrolls away with the page.
      expect(
        await page
          .locator(".sv-head")
          .evaluate((node) => getComputedStyle(node).position),
      ).toBe("static");
      const moved = await page.evaluate(() => {
        const head = () =>
          document.querySelector(".sv-head")!.getBoundingClientRect().top;
        window.scrollTo(0, 0);
        const before = head();
        window.scrollTo(0, 300);
        return { by: before - head(), scrolled: window.scrollY };
      });
      expect(moved.scrolled).toBeGreaterThan(0);
      expect(moved.by).toBe(moved.scrolled);
    }
  });

  test(`${theme} 폰에서 서술형을 쓰는 동안 입력칸과 글자 수를 탭 바가 가리지 않는다`, async ({
    page,
  }, info) => {
    test.skip(info.project.name !== "mobile", "폰 너비 전용");
    for (const width of [360, 320]) {
      for (const height of [800, 640]) {
        await page.setViewportSize({ width, height });
        await showSolve(page, scene("written"), theme);
        await page.evaluate(() => window.scrollTo(0, 0));
        const bar = page.locator(".phone-tabbar");
        await expect(bar).toBeVisible();
        // F17: while the answer is being typed (on a phone the keyboard is
        // up), the bar steps aside; nothing else moves.
        const before = await page.locator("#answer-count").boundingBox();
        await page.locator("textarea").focus();
        await expect(bar).toBeHidden();
        await page.evaluate(() => window.scrollTo(0, 0));
        const after = await page.locator("#answer-count").boundingBox();
        expect(after!.y, `${width}x${height}`).toBe(before!.y);
        await page.locator("textarea").blur();
        await expect(bar).toBeVisible();
      }
    }
  });

  test(`${theme} 폰 Tab 순서는 본문이 탭 바보다 먼저다`, async ({
    page,
  }, info) => {
    test.skip(info.project.name !== "mobile", "폰 너비 전용");
    await page.setViewportSize({ width: 360, height: 800 });
    await showSolve(page, scene("unanswered"), theme);
    // F28: in the DOM the bar comes after the body.
    expect(
      await page.evaluate(
        () =>
          document
            .querySelector("main")!
            .compareDocumentPosition(document.querySelector(".phone-tabbar")!) &
          Node.DOCUMENT_POSITION_FOLLOWING,
      ),
    ).toBeTruthy();
    // From the skip link and the header, Tab walks the whole body first.
    const order: string[] = [];
    for (let step = 0; step < 40; step++) {
      await page.keyboard.press("Tab");
      const where = await page.evaluate(() => {
        const node = document.activeElement!;
        return node.closest(".phone-tabbar")
          ? "tabbar"
          : node.closest("main")
            ? "main"
            : "other";
      });
      order.push(where);
      if (where === "tabbar") break;
    }
    expect(order.at(-1)).toBe("tabbar");
    const firstMain = order.indexOf("main");
    expect(firstMain).toBeGreaterThan(-1);
    expect(order.lastIndexOf("other")).toBeLessThan(firstMain);
    expect(order.filter((where) => where === "main").length).toBeGreaterThan(5);
    // While walking, focus never hides behind the bar.
  });

  test(`${theme} 폰 보기 그림 글자는 읽을 수 있는 크기다`, async ({
    page,
  }, info) => {
    test.skip(info.project.name !== "mobile", "폰 너비 전용");
    for (const [width, least] of [
      [360, 12],
      [320, 11],
    ]) {
      await page.setViewportSize({ width, height: 800 });
      await showSolve(page, scene("figure"), theme);
      // F21: the rendered size of the figure labels in the choices.
      const sizes = await page.locator(".choice .figure").evaluateAll((svgs) =>
        svgs.map((svg) => {
          const box = svg.getBoundingClientRect();
          const viewBox = svg.getAttribute("viewBox")!.split(" ").map(Number);
          const text = svg.querySelector("text")!;
          return (
            (Number(text.getAttribute("font-size")) * box.width) / viewBox[2]
          );
        }),
      );
      expect(sizes).toHaveLength(5);
      for (const size of sizes)
        expect(size, `${width}`).toBeGreaterThanOrEqual(least);
    }
  });

  test(`${theme} 1단계 통과 카드로 바뀌어도 화면이 거의 움직이지 않는다`, async ({
    page,
  }, info) => {
    // F10 (was CLS 0.08): the card takes the column the last question
    // left, so the list below or beside it stays.
    for (const width of info.project.name === "mobile" ? [360, 320] : [1280])
      for (const scroll of ["top", "bottom"] as const) {
        const label = `${width} ${scroll}`;
        await page.setViewportSize({ width, height: 800 });
        await showSolve(page, scene("last"), theme);
        const shift = await page.evaluate(
          async ({ scroll, pass }) => {
            if (scroll === "bottom")
              window.scrollTo(0, document.documentElement.scrollHeight);
            const main = document.querySelector<HTMLElement>(".sv-main")!;
            const height = main.offsetHeight;
            const next = new DOMParser().parseFromString(
              pass.replace("__HEIGHT__", String(height)),
              "text/html",
            );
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
            main.replaceWith(next.querySelector(".sv-main")!);
            document
              .querySelector(".sv-nav")!
              .replaceWith(next.querySelector(".sv-nav")!);
            await frame();
            await frame();
            return total;
          },
          {
            scroll,
            pass: renderToStaticMarkup(passScene(-1)).replace(
              "min-height:-1px",
              "min-height:__HEIGHT__px",
            ),
          },
        );
        expect(shift, label).toBeLessThan(0.02);
      }
  });
}

// Real bank items with fractions (dev run 2027-01-01): a \dfrac in the body
// or a choice is never cut top or bottom, and choosing an answer does not
// move the 이전·다음 row by even a pixel.
test("분수가 든 문제는 잘리지 않고, 답을 골라도 이전·다음 줄이 움직이지 않는다", async ({
  page,
}, info) => {
  for (const width of widthsFor(info.project.name)) {
    await page.setViewportSize({ width, height: heightFor(width) });
    const rowY = async (answer: number) => {
      await showSolve(
        page,
        solveScene({
          item: fraction(5, 5),
          answer: choose(answer),
          answered: answer ? [1, 2, 3, 4, 5] : [1, 2, 3, 4],
          save: answer ? "saved" : undefined,
        }),
        "light",
      );
      const clipped = await page
        .locator(".question, .choice > .math-text")
        .evaluateAll(
          (nodes) =>
            nodes.filter((node) => node.scrollHeight > node.clientHeight)
              .length,
        );
      expect(clipped, `${width} clipped`).toBe(0);
      return page
        .locator(".sv-actions")
        .evaluate((node) => node.getBoundingClientRect().top + scrollY);
    };
    const before = await rowY(0);
    for (const no of [1, 4, 5])
      expect(await rowY(no), `${width} choice ${no}`).toBe(before);
  }
});
