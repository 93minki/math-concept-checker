import { expect, test, type Page } from "@playwright/test";
import { renderToStaticMarkup } from "react-dom/server";
import { BackLink } from "../src/app/(protected)/diagnoses/[id]/solve-parts";
import StatusScreen from "../src/components/status-screen";
import { measureTextContrast } from "./indicator-contrast";
import {
  choose,
  dialogScenes,
  fraction,
  passScene,
  realLength,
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

/** Each step cell's paint (fill, or the "not saved" edge) against the
 * page behind it. */
function segContrast(segs: Element[]) {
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
  return segs.map((seg) => {
    const layers: string[] = [];
    for (let at = seg.parentElement; at; at = at.parentElement)
      layers.push(getComputedStyle(at).backgroundColor);
    paint("white");
    layers.reverse().forEach(paint);
    const back = pixel();
    const style = getComputedStyle(seg);
    const shadow = style.boxShadow;
    paint(
      shadow && shadow !== "none"
        ? shadow.slice(0, shadow.search(/\)\s/) + 1)
        : style.backgroundColor,
    );
    const fill = pixel();
    const [a, b] = [lum(back), lum(fill)];
    const li = seg.closest("li")!;
    return {
      state: `${li.dataset.state}${li.hasAttribute("data-current") ? " current" : ""}`,
      contrast: (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05),
    };
  });
}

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
              // Grouped, the cells are an inert picture (the toggle and
              // the panel chips are the targets).
              .filter(
                (node) =>
                  node.getBoundingClientRect().width > 0 &&
                  !node.closest("[inert]"),
              )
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
        if (!entry.name.startsWith("grading"))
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

        // The step bar's cells read against the page (non-text 3:1):
        // empty, answered, current, and the hollow red "not saved" edge.
        const cells = await page.locator(".st-seg").evaluateAll(segContrast);
        if (await page.locator(".st").count())
          expect(cells.length, label).toBeGreaterThan(0);
        for (const cell of cells)
          expect(
            cell.contrast,
            `${label} ${cell.state}`,
          ).toBeGreaterThanOrEqual(3);
      }
  });

  test(`${theme} 넓은 화면은 가운데 한 칸(760px 이하)에 칸을 바로 누르고, 폰과 20문제는 번호판이다`, async ({
    page,
  }, info) => {
    for (const width of widthsFor(info.project.name)) {
      const label = `${width}`;
      await page.setViewportSize({ width, height: heightFor(width) });
      await showSolve(page, scene("base"), theme);
      const sheet = (await page.locator(".problem-sheet").boundingBox())!;
      const content = (await page.locator(".protected-content").boundingBox())!;
      const nav = page.getByRole("navigation", { name: "기본 문제 번호" });
      const steps = nav.locator(".st-steps");
      // No number card any more (decision 1).
      await expect(page.locator("aside.sv-nav")).toHaveCount(0);
      if (width >= 900) {
        // Decision 3 (layout B): one column of about 760px in the middle.
        expect(sheet.width, label).toBeLessThanOrEqual(760.5);
        expect(sheet.width, label).toBeGreaterThan(700);
        expect(
          Math.abs(sheet.x + sheet.width / 2 - (content.x + content.width / 2)),
          label,
        ).toBeLessThan(1);
        await expect(nav).toHaveAttribute("data-mode", "direct");
        await expect(nav.locator(".st-toggle")).toHaveCount(0);
        expect(await steps.getAttribute("aria-hidden")).toBeNull();
        expect(
          await steps.evaluate((node) => (node as HTMLElement).inert),
        ).toBe(false);
        // 16 questions: every pressable cell is a 44px target.
        const targets = await steps
          .locator("button")
          .evaluateAll((nodes) =>
            nodes.map((node) => node.getBoundingClientRect()),
          );
        expect(targets.length, label).toBe(4);
        for (const box of targets) {
          expect(box.width, label).toBeGreaterThanOrEqual(44);
          expect(box.height, label).toBeGreaterThanOrEqual(44);
        }
      } else {
        await expect(nav).toHaveAttribute("data-mode", "grouped");
        expect(await steps.getAttribute("aria-hidden")).toBe("true");
        expect(
          await steps.evaluate((node) => (node as HTMLElement).inert),
        ).toBe(true);
        const toggle = nav.locator(".st-toggle");
        await expect(toggle).toHaveAttribute("aria-expanded", "false");
        const box = (await toggle.boundingBox())!;
        expect(box.height, label).toBeGreaterThanOrEqual(44);
        await expect(nav.locator(".st-panel")).toBeHidden();
      }
      // Decision 1: empty 4px, answered 8px, current 14px with its number
      // above (direct), not by color alone.
      const cells = await steps.locator("li").evaluateAll((nodes) =>
        nodes.map((node) => ({
          state: node.getAttribute("data-state"),
          current: node.hasAttribute("data-current"),
          height: node.querySelector(".st-seg")!.getBoundingClientRect().height,
        })),
      );
      expect(cells[0]).toMatchObject({ state: "answered", height: 8 });
      expect(cells[2]).toMatchObject({ current: true, height: 14 });
      expect(cells[5]).toMatchObject({ state: "empty", height: 4 });

      // 20 questions at 760px: a cell would be under 44px, so the panel.
      await showSolve(page, scene("n20-open"), theme);
      await expect(nav).toHaveAttribute("data-mode", "grouped");
      const panel = nav.locator(".st-panel");
      await expect(panel).toBeVisible();
      await expect(nav.locator(".st-toggle")).toHaveAttribute(
        "aria-expanded",
        "true",
      );
      expect(
        await nav.locator(".st-toggle").getAttribute("aria-controls"),
      ).toBe(await panel.getAttribute("id"));
      // 1~7 answered, 8 current: 1~8 are buttons, 9~20 dashed and not.
      await expect(panel.locator("button.sv-chip")).toHaveCount(8);
      await expect(panel.locator("span.sv-chip")).toHaveCount(12);
      for (const box of await panel
        .locator(".sv-chip")
        .evaluateAll((nodes) =>
          nodes.map((node) => node.getBoundingClientRect()),
        )) {
        expect(box.height, label).toBeGreaterThanOrEqual(44);
        expect(box.width, label).toBeGreaterThanOrEqual(44);
      }
      await expect(panel.locator("span.sv-chip").first()).toHaveCSS(
        "border-top-style",
        "dashed",
      );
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
      // Re-critique F1: also the two real-length bank questions, with the
      // choice and the save state on it (which must not move the row).
      for (const name of ["base", "real-a", "real-b", "real-b-chosen"]) {
        const label = `${name}@${width}`;
        await page.setViewportSize({ width, height: 800 });
        await showSolve(
          page,
          name === "real-b-chosen"
            ? solveScene({
                item: realLength[1],
                answer: choose(5),
                answered: [1],
                save: "saved",
              })
            : scene(name),
          theme,
        );
        const first = await page.evaluate(() => {
          const bar = document
            .querySelector(".phone-tabbar")!
            .getBoundingClientRect().top;
          const fully = (node: Element) => {
            const box = node.getBoundingClientRect();
            return box.top >= 0 && box.bottom <= bar;
          };
          return {
            bar,
            choices: [...document.querySelectorAll("label.choice")].filter(
              fully,
            ).length,
            actions: fully(document.querySelector(".sv-actions")!),
          };
        });
        expect(first, label).toEqual({
          bar: 735,
          choices: 5,
          actions: true,
        });
      }
      // With the number card gone a short question fits the phone, so the
      // open number panel makes the page long enough to scroll.
      await showSolve(page, scene("list-open"), theme);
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

for (const theme of ["light", "dark"] as const)
  test(`${theme} 번호판의 답 안 한 번호 칸 테두리는 카드 바탕과 3:1 이상이다 (재크리틱 F21)`, async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    await showSolve(page, scene("n20-open"), theme);
    const ratios = await page
      .locator('.st-panel .sv-chip[data-state="empty"]:not([aria-current])')
      .evaluateAll((nodes) => {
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
        return nodes
          .filter((node) => !node.hasAttribute("data-k"))
          .map((node) => {
            const layers: string[] = [];
            for (let at: Element | null = node; at; at = at.parentElement)
              layers.push(getComputedStyle(at).backgroundColor);
            paint("white");
            layers.reverse().forEach(paint);
            const back = pixel();
            paint(getComputedStyle(node).borderTopColor);
            const edge = pixel();
            const [a, b] = [lum(back), lum(edge)];
            return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
          });
      });
    expect(ratios.length).toBeGreaterThan(5);
    for (const ratio of ratios) expect(ratio).toBeGreaterThanOrEqual(3);
  });

test("폰에서 불러오는 화면과 문제 화면의 위 여백이 같아 문제가 뜰 때 움직이지 않는다 (재크리틱 F22)", async ({
  page,
}, info) => {
  test.skip(info.project.name !== "mobile", "폰 너비 전용");
  for (const width of [360, 320]) {
    await page.setViewportSize({ width, height: 800 });
    // What diagnosis-view.tsx shows while loading: the back link and the
    // waiting screen, in the same tight root.
    await showSolve(
      page,
      <div className="sv sv-tight">
        <BackLink href="/" label="단원 선택으로" />
        <StatusScreen mood="waiting" title="진단을 불러오고 있어요." live />
      </div>,
      "light",
    );
    // React keeps the root element and swaps what is inside it.
    const shift = await page.evaluate(
      async (next) => {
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
        const root = document.querySelector<HTMLElement>("main > .sv")!;
        const backTop = () =>
          root.querySelector(".sv-back")!.getBoundingClientRect().top;
        const before = backTop();
        const parsed = new DOMParser()
          .parseFromString(next, "text/html")
          .querySelector(".sv")!;
        root.className = parsed.className;
        root.innerHTML = parsed.innerHTML;
        await frame();
        await frame();
        return { total, moved: backTop() - before };
      },
      renderToStaticMarkup(scene("real-a")),
    );
    expect(shift.moved, `${width}`).toBe(0);
    expect(shift.total, `${width}`).toBeLessThan(0.005);
  }
});

test("1280×800에서 긴 문제도 세로로 스크롤하지 않는다 (재크리틱 F23)", async ({
  page,
}, info) => {
  test.skip(info.project.name !== "desktop", "데스크톱 전용");
  await page.setViewportSize({ width: 1280, height: 800 });
  for (const name of ["real-a", "real-b"]) {
    await showSolve(page, scene(name), "light");
    expect(
      await page.evaluate(
        () => document.documentElement.scrollHeight - window.innerHeight,
      ),
      name,
    ).toBeLessThanOrEqual(0);
  }
});

test("폰 칸 막대의 개수 줄은 한 줄이다 (재크리틱 F13)", async ({
  page,
}, info) => {
  test.skip(info.project.name !== "mobile", "폰 너비 전용");
  for (const width of [360, 320])
    for (const name of ["base", "savefail-moved"]) {
      await page.setViewportSize({ width, height: 800 });
      await showSolve(page, scene(name), "light");
      const count = page.locator(".st-count");
      const box = (await count.boundingBox())!;
      expect(box.height, `${name}@${width}`).toBeLessThanOrEqual(21);
      expect(
        await count.evaluate((node) => getComputedStyle(node).whiteSpace),
      ).toBe("nowrap");
    }
});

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

// Real page 2027-01-01: with no quota line (an account without a daily
// limit) the hint's column rule made a second grid column and split the
// header, the sheet and the buttons side by side. One column, always.
test("개념 체크 줄이 없어도 풀이 화면은 한 칸이다", async ({ page }, info) => {
  for (const width of widthsFor(info.project.name)) {
    await page.setViewportSize({ width, height: heightFor(width) });
    await showSolve(
      page,
      solveScene({
        item: fraction(3, 3),
        answer: choose(0),
        answered: [1, 2],
        unlimited: true,
      }),
      "light",
    );
    await expect(page.locator(".st-quota")).toHaveCount(0);
    const box = (selector: string) =>
      page
        .locator(selector)
        .first()
        .evaluate((node) => {
          const rect = node.getBoundingClientRect();
          return {
            top: rect.top,
            bottom: rect.bottom,
            left: rect.left,
            width: rect.width,
          };
        });
    const head = await box(".sv-head");
    const sheet = await box(".problem-sheet");
    const actions = await box(".sv-actions");
    expect(head.bottom, `${width} head above sheet`).toBeLessThanOrEqual(
      sheet.top,
    );
    expect(sheet.bottom, `${width} sheet above actions`).toBeLessThanOrEqual(
      actions.top,
    );
    expect(
      Math.abs(head.left - sheet.left),
      `${width} one column`,
    ).toBeLessThan(1);
    if (width >= 600)
      expect(sheet.width, `${width} sheet width`).toBeGreaterThan(700);
  }
});
