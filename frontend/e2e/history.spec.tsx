import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { Button } from "@astryxdesign/core/Button";
import { expect, test, type Page } from "@playwright/test";
import { renderToStaticMarkup } from "react-dom/server";
import StatusScreen from "../src/components/status-screen";
import {
  HistoryCards,
  HistoryHead,
  type EarlierState,
} from "../src/app/(protected)/history/history-view";
import {
  PhoneHeader,
  PhoneTabBar,
  accountItem,
  studentItems,
} from "../src/app/(protected)/home-actions";
import type { HistoryItem, HistoryUnitSummary } from "../src/lib/diagnosis-api";
import { reportHeadLine } from "../src/lib/history-format";
import { measureTextContrast } from "./indicator-contrast";

// Static renders of the history page (the logged-in page needs Supabase),
// with the data of the chosen mockup (experiments/history-mockups/
// a-unit.html, plan #58).
const styles = [
  "node_modules/@astryxdesign/core/src/reset.css",
  "node_modules/@astryxdesign/core/dist/astryx.css",
  "src/themes/concept/concept.css",
  "src/app/globals.css",
  "src/app/(protected)/learning-map.css",
  "src/app/(protected)/history/history.css",
]
  .map((path) => readFileSync(resolve(path), "utf8"))
  .join("\n");

const seoul = (day: number, hour: number, minute: number) =>
  new Date(Date.UTC(2026, 11, day, hour - 9, minute)).toISOString();
const unit = (
  id: number,
  grade: "중1" | "중2",
  number: number,
  name: string,
) => ({
  id,
  grade,
  number,
  name,
  publisher: "동아출판",
});
const item = (over: Partial<HistoryItem>): HistoryItem => ({
  id: "d",
  status: "completed",
  abort_reason: null,
  started_at: seoul(31, 11, 29),
  stage1_submitted_at: seoul(31, 11, 35),
  completed_at: seoul(31, 11, 40),
  aborted_at: null,
  unit_stage: "기본 이해",
  unit: unit(3, "중1", 3, "문자의 사용과 식"),
  ...over,
});
const card = (
  latest: HistoryItem,
  over: Partial<HistoryUnitSummary> = {},
): HistoryUnitSummary => ({
  unit: latest.unit,
  latest,
  attempt_count: 1,
  no_result_count: 0,
  no_result_first_at: null,
  no_result_last_at: null,
  stage_trail: [],
  latest_at: latest.completed_at ?? latest.aborted_at ?? latest.started_at,
  ...over,
});
const cards: HistoryUnitSummary[] = [
  card(
    item({
      id: "d9",
      status: "stage2",
      started_at: seoul(31, 14, 5),
      completed_at: null,
      unit_stage: null,
      unit: unit(13, "중2", 3, "도형의 닮음과 피타고라스 정리"),
    }),
  ),
  card(item({ id: "d8" }), {
    attempt_count: 2,
    no_result_count: 2,
    no_result_first_at: seoul(30, 20, 40),
    no_result_last_at: seoul(31, 11, 21),
    stage_trail: ["아직 이해 못 함", "기본 이해"],
  }),
  card(
    item({
      id: "d5",
      status: "aborted",
      abort_reason: "stopped",
      started_at: seoul(29, 16, 12),
      completed_at: null,
      aborted_at: seoul(29, 16, 30),
      unit: unit(4, "중1", 4, "좌표평면과 그래프"),
    }),
  ),
  card(
    item({
      id: "d4",
      unit_stage: null,
      started_at: seoul(28, 19, 30),
      unit: unit(6, "중1", 6, "평면도형의 성질"),
    }),
  ),
  card(
    item({
      id: "d2",
      status: "aborted",
      abort_reason: "expired",
      unit_stage: "아직 이해 못 함",
      started_at: seoul(23, 21, 15),
      completed_at: null,
      aborted_at: seoul(26, 21, 15),
      unit: unit(2, "중1", 2, "정수와 유리수"),
    }),
  ),
  card(
    item({
      id: "d1",
      unit_stage: "깊이 이해",
      started_at: seoul(21, 15, 40),
      unit: unit(1, "중1", 1, "소인수분해"),
    }),
  ),
  card(
    item({
      id: "d0",
      status: "aborted",
      abort_reason: "restarted",
      stage1_submitted_at: null,
      completed_at: null,
      unit_stage: null,
      started_at: seoul(20, 18, 2),
      aborted_at: seoul(20, 18, 30),
      unit: unit(5, "중1", 5, "기본 도형과 작도"),
    }),
    { attempt_count: 0, no_result_count: 1 },
  ),
];
const earlier: Record<number, EarlierState> = {
  3: {
    items: [
      item({
        id: "d3",
        unit_stage: "아직 이해 못 함",
        started_at: seoul(26, 17, 3),
      }),
    ],
    next: "c",
    loading: false,
    error: false,
    loaded: true,
  },
};
const historyPage = (
  <main className="study-page">
    <div className="history-view">
      <HistoryHead publishers={["동아출판"]} />
      <HistoryCards
        cards={cards}
        grade="all"
        openIds={[3]}
        earlier={earlier}
        noResultOpen
      />
    </div>
  </main>
);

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
/** Marks every element that holds its own text, for the contrast probe. */
const markTexts = (page: Page) =>
  page.evaluate(() => {
    for (const element of document.querySelectorAll("main *")) {
      const own = [...element.childNodes].some(
        (node) => node.nodeType === Node.TEXT_NODE && node.textContent?.trim(),
      );
      if (own && element.getBoundingClientRect().width > 0)
        element.setAttribute("data-text", "");
    }
  });

for (const theme of ["light", "dark"] as const) {
  test(`${theme} 지난 기록 카드는 넘치거나 잘리지 않고 44px·대비 4.5:1을 지킨다`, async ({
    page,
  }, info) => {
    const widths = info.project.name === "mobile" ? [360, 320] : [1280];
    for (const width of widths) {
      await page.setViewportSize({ width, height: 800 });
      await show(page, renderToStaticMarkup(historyPage), theme);
      expect(await overflowX(page)).toBeLessThanOrEqual(0);
      await expect(page.locator(".hv-card")).toHaveCount(7);

      // Nothing sticks out of the page or is cut inside its box.
      const boxes = await page.locator("main *").evaluateAll((nodes) =>
        nodes
          .filter((node) => !node.closest("[hidden]"))
          .map((node) => {
            const box = node.getBoundingClientRect();
            return {
              outside:
                box.width > 0 &&
                (box.right > document.documentElement.clientWidth + 0.5 ||
                  box.left < -0.5),
              clipped:
                getComputedStyle(node).overflow !== "visible" &&
                node.scrollWidth > node.clientWidth + 1,
              name: node.className.toString(),
            };
          }),
      );
      expect(boxes.filter((box) => box.outside)).toEqual([]);
      expect(
        boxes.filter(
          (box) => box.clipped && !box.name.includes("visually-hidden"),
        ),
      ).toEqual([]);

      // Every link and button is a 44px target.
      const hits = await page
        .locator(".history-view :is(a, button)")
        .evaluateAll((nodes) =>
          nodes.map((node) => node.getBoundingClientRect().toJSON()),
        );
      expect(hits.length).toBeGreaterThan(10);
      for (const hit of hits) {
        expect(hit.height).toBeGreaterThanOrEqual(44);
        expect(hit.width).toBeGreaterThanOrEqual(44);
      }

      // All text, the small notes included, reads at 4.5:1.
      await markTexts(page);
      const texts = await page
        .locator("[data-text]")
        .evaluateAll(measureTextContrast);
      expect(texts.length).toBeGreaterThan(30);
      for (const text of texts)
        expect(text.contrast).toBeGreaterThanOrEqual(4.5);

      // The no-result lines say it in words at full strength (F4).
      const none = page.locator(".hv-row-none");
      await expect(none).toHaveCount(2);
      for (const value of await none.evaluateAll((nodes) =>
        nodes.map((node) => getComputedStyle(node).opacity),
      ))
        expect(value).toBe("1");
      const noneTexts = await page
        .locator(".hv-row-none :is(.hv-title, .hv-note, .hv-meta span)")
        .evaluateAll(measureTextContrast);
      for (const text of noneTexts)
        expect(text.contrast).toBeGreaterThanOrEqual(4.5);
      await expect(page.locator(".hv-row-none a")).toHaveCount(0);

      // The date is one line, and "·" goes with it so no line ends on
      // "·"; when the date wraps, its "·" is clipped, so no line starts
      // with it either (F8, re-critique F10, measured at 360 and 320).
      const lines = await page.locator(".hv-meta").evaluateAll((nodes) =>
        nodes.map((meta) => {
          const box = meta.getBoundingClientRect();
          const sep = meta.querySelector(".sep")!.getBoundingClientRect();
          const time = meta.querySelector("time")!.getClientRects()[0];
          const stage = meta.querySelector(".hv-stage")!;
          const range = document.createRange();
          range.selectNodeContents(stage);
          const words = [...range.getClientRects()].at(-1)!;
          const group = meta.querySelector(".nw")!;
          const line = parseFloat(getComputedStyle(meta).lineHeight);
          const wrapped = Math.abs(sep.top - words.top) > 2;
          return {
            text: meta.textContent,
            withDate: Math.abs(sep.top - time.top) < 2,
            dateLines: Math.round(group.getBoundingClientRect().height / line),
            sepShown: wrapped
              ? sep.right <= box.left + 0.5
                ? "hidden"
                : "line start"
              : sep.left >= box.left - 0.5
                ? "after status"
                : "cut",
            dateStart: Math.round(time.left - box.left),
          };
        }),
      );
      expect(lines.length).toBeGreaterThan(5);
      for (const line of lines) {
        expect(line, line.text ?? "").toMatchObject({
          withDate: true,
          dateLines: 1,
        });
        expect(["hidden", "after status"], line.text ?? "").toContain(
          line.sepShown,
        );
        // A wrapped date starts on the text's left line.
        if (line.sepShown === "hidden")
          expect(line.dateStart, line.text ?? "").toBeLessThanOrEqual(5);
      }
      // No line of the stage change ends on "→".
      for (const arrow of await page
        .locator(".hv-change .hv-arrow")
        .evaluateAll((nodes) =>
          nodes.map((node) => {
            const step = node.nextElementSibling!.getBoundingClientRect();
            return Math.abs(node.getBoundingClientRect().top - step.top) < 4;
          }),
        ))
        expect(arrow).toBe(true);

      // Re-critique F4: the stage change is in words; its points are the
      // learning map's, 20px, beside each word.
      const steps = page.locator(".hv-change .hv-step");
      await expect(steps).toHaveCount(2);
      for (const box of await steps
        .locator(".path-dot")
        .evaluateAll((nodes) =>
          nodes.map((node) => node.getBoundingClientRect().width),
        ))
        expect(box).toBe(20);

      // One left line (F19): the title, band, chips, count and cards start
      // together.
      const starts = await page
        .locator(
          ".history-view > :is(.hv-head, .resume-band, .hv-filters, .hv-live, .hv-cards, .hv-stopped)",
        )
        .evaluateAll((nodes) =>
          nodes.map((node) => Math.round(node.getBoundingClientRect().left)),
        );
      expect(new Set(starts).size).toBe(1);
      // The list fills the page column like other pages (user 2026-12-31:
      // a 45rem list floated in the middle of the desktop).
      const list = await page.locator(".hv-cards").boundingBox();
      const column = await page.locator(".history-view").boundingBox();
      expect(Math.abs(list!.width - column!.width)).toBeLessThanOrEqual(1);
      // Every row link shows the same arrow (in progress too).
      const rows = page.locator("a.hv-row:visible");
      for (let index = 0; index < (await rows.count()); index++)
        await expect(rows.nth(index).locator("svg").last()).toBeVisible();
      // The stage-change point keeps its icon inside the circle.
      for (const dot of await page
        .locator(".hv-change .path-dot:visible:has(svg)")
        .all()) {
        const outer = (await dot.boundingBox())!;
        const icon = (await dot.locator("svg").boundingBox())!;
        expect(icon.x).toBeGreaterThanOrEqual(outer.x);
        expect(icon.y).toBeGreaterThanOrEqual(outer.y);
        expect(icon.x + icon.width).toBeLessThanOrEqual(outer.x + outer.width);
        expect(icon.y + icon.height).toBeLessThanOrEqual(
          outer.y + outer.height,
        );
      }
    }
  });

  test(`${theme} 빈 목록·실패 화면과 다시 연 리포트 머리는 읽기 쉽고 넘치지 않는다`, async ({
    page,
  }, info) => {
    const widths = info.project.name === "mobile" ? [360, 320] : [1280];
    for (const width of widths) {
      await page.setViewportSize({ width, height: 800 });
      await show(
        page,
        renderToStaticMarkup(
          <main className="study-page">
            <div className="history-view">
              <HistoryHead />
              <div className="hv-error" role="alert">
                <StatusScreen
                  mood="thinking"
                  title="지난 기록을 불러오지 못했어요"
                  description="잠시 뒤 다시 시도해 주세요."
                  compact
                  actions={
                    <Button label="다시 시도" variant="primary" size="lg" />
                  }
                />
              </div>
              <StatusScreen
                mood="waving"
                title="아직 진단 기록이 없어요"
                description="단원을 하나 골라 첫 진단을 해 보세요. 끝나면 결과가 여기에 쌓여요."
              />
            </div>
            <div className="report-head">
              <h1>4. 좌표평면과 그래프</h1>
              <p>
                {reportHeadLine({
                  status: "aborted",
                  abort_reason: "stopped",
                  started_at: seoul(29, 16, 12),
                  stage1_submitted_at: seoul(29, 16, 20),
                  unit: { grade: "중1" },
                })}
              </p>
            </div>
          </main>,
        ),
        theme,
      );
      expect(await overflowX(page)).toBeLessThanOrEqual(0);
      // No alert tint behind 개념이 (mockup error.html).
      expect(
        await page
          .locator(".hv-error")
          .evaluate((node) => getComputedStyle(node).backgroundColor),
      ).toBe("rgba(0, 0, 0, 0)");
      await markTexts(page);
      const texts = await page
        .locator("[data-text]")
        .evaluateAll(measureTextContrast);
      for (const text of texts)
        expect(text.contrast).toBeGreaterThanOrEqual(4.5);
    }
  });

  test(`${theme} 폰에서 Tab 포커스가 아래 탭 바에 가리지 않는다`, async ({
    page,
  }, info) => {
    test.skip(info.project.name !== "mobile", "폰 너비 전용");
    for (const width of [360, 320]) {
      await page.setViewportSize({ width, height: 800 });
      await show(
        page,
        renderToStaticMarkup(
          <div className="protected-layout">
            <PhoneHeader home="/" />
            <div className="protected-content">{historyPage}</div>
            <PhoneTabBar
              items={[...studentItems, accountItem]}
              pathname="/history"
            />
          </div>,
        ),
        theme,
      );
      await page.evaluate(() => window.scrollTo(0, 0));
      await page.locator(".history-view a").first().focus();
      let steps = 0;
      for (; steps < 30; steps++) {
        const box = await page.evaluate(() => {
          const node = document.activeElement!.getBoundingClientRect();
          const tabbar = document
            .querySelector(".phone-tabbar")!
            .getBoundingClientRect();
          return {
            // The tab bar comes first in the page, so after the last card
            // focus leaves the content.
            inBar: !document.activeElement!.closest("main"),
            bottom: node.bottom,
            top: tabbar.top,
          };
        });
        if (box.inBar) break;
        expect(box.bottom).toBeLessThanOrEqual(box.top);
        await page.keyboard.press("Tab");
      }
      expect(steps).toBeGreaterThan(10);
    }
  });
}
