import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { expect, test, type Page } from "@playwright/test";
import { renderToStaticMarkup } from "react-dom/server";
import LearningMap, {
  Details,
  Summary,
  type UnitActions,
} from "../src/app/(protected)/learning-map";
import {
  PhoneNav,
  accountItem,
  studentItems,
} from "../src/app/(protected)/home-actions";
import type { Unit } from "../src/lib/diagnosis-api";
import { layoutPath } from "../src/lib/path-layout";
import { measureTextContrast } from "./indicator-contrast";

// Static renders (the logged-in page needs Supabase), laid out in the
// browser by the same `layoutPath` the page runs.
const styles = [
  "node_modules/@astryxdesign/core/src/reset.css",
  "node_modules/@astryxdesign/core/dist/astryx.css",
  "src/themes/concept/concept.css",
  "src/app/globals.css",
  "src/app/(protected)/learning-map.css",
]
  .map((path) => readFileSync(resolve(path), "utf8"))
  .join("\n");

// The longest 중2·중3 names, so two-line wrapping is exercised at 320px.
const names = [
  "도형의 닮음과 피타고라스 정리",
  "다항식의 곱셈과 인수분해",
  "부등식과 연립방정식",
  "자료의 분포와 관계",
  "일차함수와 그래프",
  "유리수와 순환소수",
  "이차함수와 그래프",
  "경우의 수와 확률",
];
const result = (stage: string) => ({
  diagnosis_id: "r",
  unit_stage: stage,
  completed_at: "2026-12-20",
});
const units: Unit[] = names.map((name, index) => ({
  id: index + 1,
  grade: "중2",
  number: index + 1,
  name,
  publisher: "동아출판",
  aliases: [],
  concepts: [
    "상황을 문자를 사용한 식으로 나타내기",
    "문자를 사용한 식의 표현 규칙 (곱셈·나눗셈 기호 생략)",
    "식의 값",
    "문자를 사용한 식의 유용성",
    "항, 계수, 차수, 일차식의 뜻",
    "동류항",
    "일차식의 덧셈과 뺄셈",
    "등식의 뜻",
  ],
  status: index === 7 ? "unavailable" : "full",
  in_progress_diagnosis_id: index === 2 ? "p" : null,
  latest_result:
    index === 0
      ? result("깊이 이해")
      : index === 1
        ? result("아직 이해 못 함")
        : index === 3
          ? result("기본 이해")
          : null,
}));
const actions: UnitActions = {
  starting: null,
  startError: null,
  start: () => {},
  conflictNode: () => null,
};
async function show(page: Page, markup: string, theme: "light" | "dark") {
  await page.emulateMedia({ colorScheme: theme });
  await page.setContent(
    `<meta name="viewport" content="width=device-width, initial-scale=1"><style>${styles}</style><div data-astryx-theme="concept" style="display:contents">${markup}</div>`,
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

for (const theme of ["light", "dark"] as const) {
  test(`${theme} 학습 지도 경로는 넘치거나 잘리지 않고 고른 단원 주변 띠가 옮겨 간다`, async ({
    page,
  }, info) => {
    const widths = info.project.name === "mobile" ? [360, 320] : [1280];
    for (const width of widths) {
      await page.setViewportSize({ width, height: 800 });
      await show(
        page,
        renderToStaticMarkup(
          <main className="study-page home-page">
            <Summary units={units} grade="중2" quota={null} />
            <LearningMap units={units} grade="중2" {...actions} />
          </main>,
        ),
        theme,
      );
      const plot = page.locator(".path-plot");
      const first = await plot.evaluate(layoutPath);
      expect(first.points).toHaveLength(8);
      expect(await overflowX(page)).toBeLessThanOrEqual(0);

      // Names wrap to at most two lines, never clipped or past the card.
      const names = await page.locator(".path-name").evaluateAll((nodes) =>
        nodes.map((node) => {
          const box = node.getBoundingClientRect();
          const card = node.closest(".path-plot")!.getBoundingClientRect();
          const line = parseFloat(getComputedStyle(node).lineHeight);
          return {
            lines: Math.round(box.height / line),
            clipped: node.scrollWidth - node.clientWidth,
            right: box.right - card.right,
            left: card.left - box.left,
          };
        }),
      );
      for (const name of names) {
        expect(name.lines).toBeLessThanOrEqual(2);
        expect(name.clipped).toBeLessThanOrEqual(0);
        expect(name.right).toBeLessThanOrEqual(1);
        expect(name.left).toBeLessThanOrEqual(1);
      }
      // Rows never overlap, and each node is a 44px target.
      const rows = await page
        .locator(".path-node")
        .evaluateAll((nodes) =>
          nodes.map((node) => node.getBoundingClientRect().toJSON()),
        );
      for (const [index, row] of rows.entries()) {
        expect(row.height).toBeGreaterThanOrEqual(44);
        expect(row.width).toBeGreaterThanOrEqual(44);
        if (index)
          expect(row.top).toBeGreaterThanOrEqual(rows[index - 1].bottom);
      }
      // Every name starts on one column, whichever side its dot is on.
      const starts = await page
        .locator(".path-name")
        .evaluateAll((nodes) =>
          nodes.map((node) => Math.round(node.getBoundingClientRect().left)),
        );
      const edgeRows = await page
        .locator('.path-row[data-edge="true"]')
        .count();
      if (!edgeRows) expect(new Set(starts).size).toBe(1);

      // The band is drawn through every dot, and the deeper part sits on the
      // selected unit (3, in progress, preselected on desktop render).
      const band = await page.locator(".path-band").getAttribute("d");
      expect(band?.split("C").length).toBe(8 + 2);
      const glow = () =>
        page.locator(".path-glow").evaluate((node) => ({
          r: Number(node.getAttribute("r")),
          cx: parseFloat(getComputedStyle(node).getPropertyValue("cx")),
          cy: parseFloat(getComputedStyle(node).getPropertyValue("cy")),
        }));
      const before = await glow();
      expect(before.r).toBeGreaterThan(0);
      expect(before.cy).toBeCloseTo(first.points[2][1], 0);
      await page.evaluate(() => {
        const nodes = document.querySelectorAll(".path-node");
        nodes[2].removeAttribute("aria-current");
        nodes[5].setAttribute("aria-current", "true");
      });
      await plot.evaluate(layoutPath);
      await expect
        .poll(async () => (await glow()).cy, { timeout: 2000 })
        .toBeCloseTo(first.points[5][1], 0);

      // Names and stage words stay readable in both themes; every dot's
      // rim (the stage colour) stands 3:1 off the card (WCAG 1.4.11).
      const texts = await page
        .locator(".path-node:not(:disabled) :is(.path-name, .path-state)")
        .evaluateAll(measureTextContrast);
      expect(texts).toHaveLength(14);
      for (const text of texts)
        expect(text.contrast).toBeGreaterThanOrEqual(4.5);
      const rims = await page
        .locator(".path-node:not(:disabled) .path-dot")
        .evaluateAll((dots) => {
          const probes = dots.map((dot) => {
            const probe = document.createElement("span");
            probe.style.color = getComputedStyle(dot).borderTopColor;
            dot.closest(".path-card")!.append(probe);
            return probe;
          });
          return probes;
        })
        .then(() =>
          page.locator(".path-card > span").evaluateAll(measureTextContrast),
        );
      expect(rims).toHaveLength(7);
      for (const rim of rims) expect(rim.contrast).toBeGreaterThanOrEqual(3);

      // Keyboard focus shows a ring on the node.
      await page.locator(".path-node").first().focus();
      expect(
        await page
          .locator(".path-node")
          .first()
          .evaluate((node) => getComputedStyle(node).outlineStyle),
      ).not.toBe("none");
      // The disabled "준비 중" unit is dimmed.
      await expect(page.locator(".path-node").last()).toBeDisabled();
    }
  });

  test(`${theme} 폰 단원 시트는 360×800에서 시작 버튼이 첫 화면 안에 있다`, async ({
    page,
  }, info) => {
    test.skip(info.project.name !== "mobile", "폰 너비 전용");
    await page.setViewportSize({ width: 360, height: 800 });
    const unit = { ...units[4], name: "문자의 사용과 식" };
    // Astryx BottomSheet only renders its content once presented, so this
    // measures the sheet's content as it sits in the sheet: 16px side inset,
    // 24px under the grab bar. A "hug" sheet is at most 92% of the screen
    // tall and rests on the bottom edge, so a button within the first 92%
    // of the content is on the first screen (the real sheet is checked in
    // experiments/home-build captures).
    await show(
      page,
      renderToStaticMarkup(
        <main className="study-page home-page">
          <div
            className="astryx-bottom-sheet"
            style={{ padding: "24px 16px 0" }}
          >
            <section aria-label="단원 내용" className="unit-sheet">
              <button type="button" className="sheet-close" aria-label="닫기" />
              <Details unit={unit} actions={actions} />
            </section>
          </div>
        </main>,
      ),
      theme,
    );
    const start = page.getByRole("button", { name: "진단 시작하기" });
    await expect(start).toBeVisible();
    const box = await start.boundingBox();
    const sheetTop = (await page.locator(".astryx-bottom-sheet").boundingBox())!
      .y;
    expect(box!.y + box!.height - sheetTop).toBeLessThanOrEqual(800 * 0.92);
    expect(box!.height).toBeGreaterThanOrEqual(44);
    const closeBox = await page
      .getByRole("button", { name: "닫기" })
      .boundingBox();
    expect(closeBox!.width).toBeGreaterThanOrEqual(44);
    expect(closeBox!.height).toBeGreaterThanOrEqual(44);
    // Five concepts and a "3개 더 보기" toggle, not eight chips.
    await expect(page.locator(".concept-section li")).toHaveCount(5);
    await expect(
      page.getByRole("button", { name: "3개 더 보기" }),
    ).toBeVisible();
    expect(await overflowX(page)).toBeLessThanOrEqual(0);
  });

  test(`${theme} 폰 아래 탭 바는 44px 이상이고 본문을 가리지 않는다`, async ({
    page,
  }, info) => {
    const widths = info.project.name === "mobile" ? [360, 320] : [1280];
    for (const width of widths) {
      await page.setViewportSize({ width, height: 800 });
      await show(
        page,
        renderToStaticMarkup(
          <div className="protected-layout">
            <PhoneNav
              items={[...studentItems, accountItem]}
              home="/"
              pathname="/"
            />
            <div className="protected-content">
              <main className="study-page home-page">
                <Summary units={units} grade="중2" quota={null} />
                <LearningMap units={units} grade="중2" {...actions} />
                <p id="page-end">끝</p>
              </main>
            </div>
          </div>,
        ),
        theme,
      );
      await page.locator(".path-plot").evaluate(layoutPath);
      const bar = page.getByRole("navigation", { name: "주 메뉴" });
      if (width >= 900) {
        await expect(bar).toBeHidden();
        await expect(page.locator(".protected-header")).toBeHidden();
        continue;
      }
      const links = await bar.getByRole("link").evaluateAll((nodes) =>
        nodes.map((node) => ({
          text: node.textContent,
          current: node.getAttribute("aria-current"),
          height: node.getBoundingClientRect().height,
          width: node.getBoundingClientRect().width,
        })),
      );
      expect(links.map((link) => link.text)).toEqual([
        "학습하기",
        "지난 기록",
        "내 신고",
        "내 정보",
      ]);
      expect(links.map((link) => link.current)).toEqual([
        "page",
        null,
        null,
        null,
      ]);
      for (const link of links) {
        expect(link.height).toBeGreaterThanOrEqual(44);
        expect(link.width).toBeGreaterThanOrEqual(44);
      }
      // Logo on the body's 16px line (F27), theme button in the same line.
      const brand = await page
        .locator(".phone-brand .brand-mark")
        .boundingBox();
      expect(Math.round(brand!.x)).toBe(16);
      const title = await page
        .locator(".unit-selection, main > *")
        .first()
        .boundingBox();
      expect(Math.round(title!.x)).toBe(16);
      // At the bottom of the page the last line sits above the tab bar.
      await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
      const end = await page.locator("#page-end").boundingBox();
      const top = await bar.boundingBox();
      expect(end!.y + end!.height).toBeLessThanOrEqual(top!.y);
      expect(await overflowX(page)).toBeLessThanOrEqual(0);
    }
  });
}
