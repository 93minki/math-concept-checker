import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { expect, test, type Page } from "@playwright/test";
import { renderToStaticMarkup } from "react-dom/server";
import {
  ReportsHead,
  ReportsList,
} from "../src/app/(protected)/reports/reports-view";
import {
  ReportsEmpty,
  ReportsFailed,
} from "../src/app/(protected)/reports/reports";
import type { StudentReport } from "../src/lib/reports-api";
import { measureTextContrast } from "./indicator-contrast";

// Static renders of "내 신고" (the logged-in page needs Supabase) with the
// mockup's data (experiments/reports-mockups/list.html, plan #60).
const styles = [
  "node_modules/@astryxdesign/core/src/reset.css",
  "node_modules/@astryxdesign/core/dist/astryx.css",
  "node_modules/katex/dist/katex.min.css",
  "src/themes/concept/concept.css",
  "src/app/globals.css",
  "src/app/(protected)/learning-map.css",
  "src/app/(protected)/history/history.css",
  "src/app/(protected)/reports/reports.css",
]
  .map((path) => readFileSync(resolve(path), "utf8"))
  .join("\n");

const seoul = (day: number, hour: number, minute: number) =>
  new Date(Date.UTC(2026, 11, day, hour - 9, minute)).toISOString();
const report = (over: Partial<StudentReport>): StudentReport => ({
  id: "r",
  kind: "text",
  description: "",
  status: "received",
  created_at: seoul(31, 16, 40),
  resolved_at: null,
  unit: { grade: "중1", number: 3, name: "문자의 사용과 식" },
  stage: 1,
  position: 1,
  diagnosis_item_id: 1,
  diagnosis: {
    id: "d",
    status: "completed",
    finished: true,
    started_at: seoul(31, 11, 0),
  },
  body_excerpt:
    "빨간 리본의 길이는 파란 리본의 길이의 4배이다. 빨간 리본의 길이가 $x$ cm일 때, 파란 리본의 길이를 cm를 단위로 하여 나타낸 식은?",
  ...over,
});
export const sampleReports: StudentReport[] = [
  report({
    id: "r7",
    status: "in_review",
    unit: { grade: "중2", number: 3, name: "부등식과 연립방정식" },
    stage: 2,
    position: 2,
    diagnosis_item_id: 7,
    body_excerpt: "다음 중 $x$에 대한 일차부등식은 어느 것인가?",
    description: "보기 ③이 등식인데 부등식처럼 보여요.",
  }),
  report({
    id: "r6",
    kind: "choice_answer",
    unit: { grade: "중1", number: 1, name: "소인수분해" },
    position: 3,
    diagnosis_item_id: 6,
    created_at: seoul(31, 14, 15),
    body_excerpt:
      "두 자연수 $2^3\\times 3^2\\times 5$와 $2^2\\times 3^3\\times 7$의 최대공약수를 나타낸 것은?",
    description:
      "최대공약수는 공통인 소인수의 지수가 작은 쪽을 곱해야 하는데, 보기 중에 그렇게 계산한 답이 두 개 있는 것 같아요. ②도 맞고 ④도 맞는 것 같은데 정답이 하나만 있어서 헷갈려요.",
  }),
  report({
    id: "r5",
    kind: "figure",
    unit: { grade: "중1", number: 6, name: "평면도형의 성질" },
    position: 5,
    diagnosis_item_id: 5,
    created_at: seoul(30, 20, 2),
    body_excerpt:
      "삼각형 $ABC$에서 $\\angle ABC=73^\\circ$이다. 변 $AB$를 점 $B$ 쪽으로 늘인 선 위에 점 $D$를 잡았다. 외각 $\\angle DBC$의 크기는?",
  }),
  report({
    id: "r4",
    kind: "choice_answer",
    status: "fixed",
    unit: { grade: "중2", number: 1, name: "유리수와 순환소수" },
    position: 2,
    diagnosis_item_id: 4,
    created_at: seoul(29, 19, 30),
    resolved_at: seoul(31, 10, 12),
    body_excerpt:
      "다음 세 소수를 보고 옳은 설명을 고르시오. $x=0.424242$, $y=0.4\\dot{2}$, $z=0.\\dot{4}\\dot{2}$",
    description: "y와 z가 같은 수로 보이는데 보기에는 다르다고 나와요.",
  }),
  report({
    id: "r3",
    status: "no_issue",
    created_at: seoul(28, 21, 5),
    resolved_at: seoul(30, 15, 0),
    diagnosis_item_id: 3,
    description: "빨간 리본이 4배인지 파란 리본이 4배인지 문장이 헷갈려요.",
  }),
  report({
    id: "r1",
    kind: "out_of_curriculum",
    status: "no_issue",
    created_at: seoul(20, 18, 44),
    resolved_at: seoul(22, 13, 15),
    unit: null,
    stage: null,
    position: null,
    diagnosis: null,
    diagnosis_item_id: null,
  }),
];
// "새 결과": handled after this visit time.
export const sampleSeenAt = seoul(30, 12, 0);
export const listPage = (
  <main className="study-page">
    <div className="history-view rv">
      <ReportsHead />
      <ReportsList
        reports={sampleReports}
        seenAt={sampleSeenAt}
        now={new Date(seoul(31, 18, 0))}
      />
    </div>
  </main>
);

async function show(page: Page, markup: string, theme: "light" | "dark") {
  await page.emulateMedia({ colorScheme: theme });
  await page.setContent(
    `<meta name="viewport" content="width=device-width, initial-scale=1"><style>${styles}</style><body style="background:var(--color-background-body)"><div data-astryx-theme="concept" style="display:contents"><div class="protected-layout"><aside class="study-sidebar"></aside><div class="protected-content">${markup}</div></div></div></body>`,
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
const markTexts = (page: Page) =>
  page.evaluate(() => {
    for (const element of document.querySelectorAll("main *")) {
      const own = [...element.childNodes].some(
        (node) => node.nodeType === Node.TEXT_NODE && node.textContent?.trim(),
      );
      if (
        own &&
        element.getBoundingClientRect().width > 0 &&
        !element.closest(".visually-hidden, .katex-mathml")
      )
        element.setAttribute("data-text", "");
    }
  });

/** The status colours as painted: ring, stripe, tag, and the icon shape. */
const statusLook = (page: Page) =>
  page.locator(".rv-card").evaluateAll((cards) => {
    const context = document.createElement("canvas").getContext("2d")!;
    const rgb = (color: string, under = "white") => {
      context.fillStyle = under;
      context.fillRect(0, 0, 1, 1);
      context.fillStyle = color;
      context.fillRect(0, 0, 1, 1);
      return Array.from(context.getImageData(0, 0, 1, 1).data).slice(0, 3);
    };
    const lum = (value: number[]) => {
      const [r, g, b] = value.map((part) => {
        const n = part / 255;
        return n <= 0.04045 ? n / 12.92 : ((n + 0.055) / 1.055) ** 2.4;
      });
      return 0.2126 * r + 0.7152 * g + 0.0722 * b;
    };
    const ratio = (a: number[], b: number[]) => {
      const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p);
      return (x + 0.05) / (y + 0.05);
    };
    const body = rgb(getComputedStyle(document.body).backgroundColor);
    return cards.map((card) => {
      const style = getComputedStyle(card);
      const surface = rgb(style.backgroundColor, `rgb(${body.join(",")})`);
      const dot = card.querySelector(".rv-dot")!;
      const dotStyle = getComputedStyle(dot);
      const ring = rgb(dotStyle.borderTopColor);
      const stripe = rgb(style.borderInlineStartColor);
      return {
        status: card.getAttribute("data-status"),
        ring,
        ringStyle: dotStyle.borderTopStyle,
        filled: dotStyle.backgroundColor !== style.backgroundColor,
        icon: dot.querySelector("svg")!.innerHTML,
        ringContrast: ratio(ring, surface),
        stripeWidth: parseFloat(style.borderInlineStartWidth),
        stripeOnCard: ratio(stripe, surface),
        stripeOnBody: ratio(stripe, body),
      };
    });
  });

for (const theme of ["light", "dark"] as const) {
  test(`${theme} 내 신고 카드는 넘치지 않고 상태 넷이 색과 모양으로 갈리며 대비를 지킨다`, async ({
    page,
  }, info) => {
    const widths = info.project.name === "mobile" ? [360, 320] : [1280, 1904];
    for (const width of widths) {
      await page.setViewportSize({ width, height: 800 });
      await show(page, renderToStaticMarkup(listPage), theme);
      expect(await overflowX(page)).toBeLessThanOrEqual(0);
      await expect(page.locator(".rv-card")).toHaveCount(6);
      await expect(page.locator(".rv-group h2")).toHaveText([
        /^처리 기다리는 신고/,
        /^처리된 신고/,
      ]);
      // Re-critique F5: the status sentences once per group, none on cards.
      await expect(page.locator(".rv-legend-item")).toHaveCount(4);
      await expect(page.locator(".rv-card .rv-legend-text")).toHaveCount(0);

      // Nothing sticks out of the page.
      const outside = await page.locator("main *").evaluateAll((nodes) =>
        nodes
          .map((node) => {
            const box = node.getBoundingClientRect();
            return box.width > 0 &&
              (box.right > document.documentElement.clientWidth + 0.5 ||
                box.left < -0.5)
              ? node.className.toString()
              : null;
          })
          .filter(Boolean),
      );
      expect(outside).toEqual([]);

      // Links and buttons are 44px targets; the card link covers the card.
      for (const hit of await page
        .locator(".rv :is(a, button)")
        .evaluateAll((nodes) =>
          nodes.map((node) => node.getBoundingClientRect().toJSON()),
        )) {
        expect(hit.height).toBeGreaterThanOrEqual(44);
        expect(hit.width).toBeGreaterThanOrEqual(44);
      }
      await expect(page.locator("a.rv-link")).toHaveCount(5);
      const more = page.locator("button.rv-more");
      await expect(more).toHaveCount(1);
      // "더 보기" sits above the stretched link and outside it.
      expect(await more.evaluate((node) => node.closest("a"))).toBeNull();
      await more.scrollIntoViewIfNeeded();
      const center = await more.evaluate((node) => {
        const box = node.getBoundingClientRect();
        const hit = document.elementFromPoint(
          box.left + box.width / 2,
          box.top + box.height / 2,
        );
        return !!hit && node.contains(hit);
      });
      expect(center).toBe(true);

      // All text reads at 4.5:1, the status tags included.
      await markTexts(page);
      const texts = await page
        .locator("[data-text]")
        .evaluateAll(measureTextContrast);
      expect(texts.length).toBeGreaterThan(30);
      for (const text of texts)
        expect(text.contrast).toBeGreaterThanOrEqual(4.5);
      for (const tag of await page
        .locator(".rv-tag")
        .evaluateAll(measureTextContrast))
        expect(tag.contrast).toBeGreaterThanOrEqual(4.5);

      // User 2026-12-31: four statuses, each its own colour AND shape;
      // points and stripes 3:1 on the card and on the page.
      const looks = await statusLook(page);
      const byStatus = new Map(looks.map((look) => [look.status, look]));
      expect([...byStatus.keys()].sort()).toEqual([
        "fixed",
        "in_review",
        "no_issue",
        "received",
      ]);
      for (const look of looks) {
        expect(look.ringContrast, look.status!).toBeGreaterThanOrEqual(3);
        expect(look.stripeOnCard, look.status!).toBeGreaterThanOrEqual(3);
        expect(look.stripeOnBody, look.status!).toBeGreaterThanOrEqual(3);
        expect(look.stripeWidth).toBeGreaterThanOrEqual(3);
        expect(look.stripeWidth).toBeLessThanOrEqual(4);
      }
      const distinct = [...byStatus.values()];
      for (let a = 0; a < distinct.length; a++)
        for (let b = a + 1; b < distinct.length; b++) {
          const [x, y] = [distinct[a], distinct[b]];
          const distance = Math.hypot(
            ...x.ring.map((value, index) => value - y.ring[index]),
          );
          expect(distance, `${x.status}/${y.status}`).toBeGreaterThan(60);
          expect(
            [x.ringStyle, x.filled, x.icon].join("|") !==
              [y.ringStyle, y.filled, y.icon].join("|"),
          ).toBe(true);
        }
      expect(byStatus.get("received")!.ringStyle).toBe("dashed");
      expect(byStatus.get("fixed")!.filled).toBe(true);
      expect(byStatus.get("no_issue")!.filled).toBe(false);

      // Wide: two columns (question | my report) with the arrow at the
      // right edge; phone: one column.
      const columns = await page
        .locator(".rv-card")
        .first()
        .evaluate((card) => {
          const link = card.querySelector(".rv-link")!.getBoundingClientRect();
          const foot = card.querySelector(".rv-foot")!.getBoundingClientRect();
          const chev = card.querySelector(".rv-chev")!.getBoundingClientRect();
          const box = card.getBoundingClientRect();
          return {
            side:
              foot.left >= link.right - 1 && Math.abs(foot.top - link.top) < 12,
            chevAtEdge: box.right - chev.right < 24,
          };
        });
      expect(columns.side).toBe(width >= 1280);
      expect(columns.chevAtEdge).toBe(true);

      const layout = await page.locator(".rv-card").evaluateAll((cards) =>
        cards.map((card) => {
          const mid = (box: DOMRect) => box.top + box.height / 2;
          const chev = card.querySelector(".rv-chev");
          const tag = card.querySelector(".rv-tag")!.getBoundingClientRect();
          const link = card.querySelector(".rv-link")!;
          const body = card.querySelector(".rv-body");
          const pad = parseFloat(getComputedStyle(link).paddingLeft);
          return {
            footLeft: card.querySelector(".rv-foot")!.getBoundingClientRect()
              .left,
            chevOffset: chev
              ? Math.abs(mid(chev.getBoundingClientRect()) - mid(tag))
              : 0,
            bodyFull: body
              ? Math.abs(
                  body.getBoundingClientRect().width -
                    (link.getBoundingClientRect().width - 2 * pad),
                ) < 1
              : true,
          };
        }),
      );
      if (width >= 1280) {
        // F15: the right column starts on one line, with or without a link.
        const lefts = layout.map((card) => card.footLeft);
        expect(Math.max(...lefts) - Math.min(...lefts)).toBeLessThan(0.5);
      } else
        for (const card of layout) {
          // F13: the arrow on the status line, the problem full width.
          expect(card.chevOffset).toBeLessThan(3);
          expect(card.bodyFull).toBe(true);
        }

      // "내가 쓴 신고 내역" with its times top right, one time per line, both
      // right-aligned, no "·" left over (user 2026-12-31).
      for (const foot of await page.locator(".rv-foot").evaluateAll((nodes) =>
        nodes.map((node) => {
          const title = node.querySelector(".rv-foot-title")!;
          // Each "time + 신고/처리" piece.
          const times = [...node.querySelectorAll(".rv-dates .nw")].map(
            (piece) => piece.getBoundingClientRect(),
          );
          const titleBox = title.getBoundingClientRect();
          const footBox = node.getBoundingClientRect();
          const sep = node.querySelector<HTMLElement>(".rv-dates .sep");
          return {
            title: title.textContent,
            firstOnTitleLine: Math.abs(times[0].top - titleBox.top) < 6,
            stacked: times.length < 2 || times[1].top >= times[0].bottom - 1,
            rightAligned:
              times.length < 2 || Math.abs(times[0].right - times[1].right) < 1,
            sepHidden: !sep || sep.getBoundingClientRect().width === 0,
            inside: times.every((box) => box.right <= footBox.right + 0.5),
          };
        }),
      )) {
        expect(foot.title).toBe("내가 쓴 신고 내역");
        expect(foot.firstOnTitleLine).toBe(true);
        expect(foot.stacked).toBe(true);
        expect(foot.rightAligned).toBe(true);
        expect(foot.sepHidden).toBe(true);
        expect(foot.inside).toBe(true);
      }
    }
  });

  test(`${theme} 빈 목록·실패 화면은 넘치지 않고 대비를 지킨다`, async ({
    page,
  }, info) => {
    const widths = info.project.name === "mobile" ? [360, 320] : [1280];
    for (const width of widths) {
      await page.setViewportSize({ width, height: 800 });
      await show(
        page,
        renderToStaticMarkup(
          <main className="study-page">
            <div className="history-view rv">
              <ReportsHead />
              <ReportsFailed hint="잠시 뒤 다시 시도해 주세요." />
              <ReportsEmpty />
            </div>
          </main>,
        ),
        theme,
      );
      expect(await overflowX(page)).toBeLessThanOrEqual(0);
      // The failure screen is plain, no alert tint behind 개념이.
      const tint = await page
        .locator(".rv-error")
        .evaluate((node) => getComputedStyle(node).backgroundColor);
      expect(tint).toBe("rgba(0, 0, 0, 0)");
      await expect(
        page.getByRole("button", { name: "다시 시도" }),
      ).toBeVisible();
      await markTexts(page);
      for (const text of await page
        .locator("[data-text]")
        .evaluateAll(measureTextContrast))
        expect(text.contrast).toBeGreaterThanOrEqual(4.5);
    }
  });
}
