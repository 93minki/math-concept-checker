import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { VStack } from "@astryxdesign/core/VStack";
import { expect, test } from "@playwright/test";
import { renderToStaticMarkup } from "react-dom/server";
import ReportSummary from "../src/app/(protected)/diagnoses/[id]/report-summary";
import type { Report } from "../src/lib/diagnosis-api";
import { measureIndicatorContrast } from "./indicator-contrast";

const report: Report = {
  unit_stage: "기본 이해",
  concepts: [
    {
      name: "등식의 뜻",
      stage: "깊이 이해",
      not_measured: false,
      deep_not_attempted: false,
      deep_not_measured: false,
      misconceptions: [],
      item_ids: [],
    },
    {
      name: "방정식과 항등식의 구별",
      stage: "아직 이해 못 함",
      not_measured: false,
      deep_not_attempted: false,
      deep_not_measured: false,
      misconceptions: [
        "문자가 들어 있는 등식은 모두 방정식이라고 생각했을 수 있어요.",
      ],
      item_ids: [],
    },
  ],
  text: {
    not_understood: "방정식과 항등식을 다시 구별해 봐요.",
    misconception_explanations: "문자가 있다는 것만으로 정해지지 않아요.",
    next_steps: "여러 값을 대입해 등식이 항상 참인지 확인해 보세요.",
  },
};

const styles = [
  "node_modules/@astryxdesign/core/src/reset.css",
  "node_modules/@astryxdesign/core/dist/astryx.css",
  "src/themes/concept/concept.css",
  "src/app/globals.css",
  "src/app/(protected)/diagnoses/[id]/stage-progress.css",
]
  .map((path) => readFileSync(resolve(path), "utf8"))
  .join("\n");

for (const theme of ["light", "dark"] as const) {
  // The landing's report preview (the report screen: e2e/report.spec.tsx).
  test(`${theme} 리포트 예시는 화면 너비 안에 표시된다`, async ({ page }) => {
    const markup = renderToStaticMarkup(
      <main className="study-page" data-astryx-theme="concept">
        <VStack gap={6}>
          <ReportSummary report={report} />
        </VStack>
      </main>,
    );
    await page.setContent(
      `<meta name="viewport" content="width=device-width, initial-scale=1"><style>${styles}</style><div data-astryx-theme="concept">${markup}</div>`,
    );
    await page.evaluate((mode) => {
      document.documentElement.dataset.theme = mode;
    }, theme);

    expect(
      await page.evaluate(
        () =>
          document.documentElement.scrollWidth -
          document.documentElement.clientWidth,
      ),
    ).toBeLessThanOrEqual(0);
    await expect(
      page.getByRole("progressbar", {
        name: "단원 이해 단계: 기본 이해",
      }),
    ).toBeVisible();
    await expect(
      page.locator(".stage-progress .astryx-progress-bar-track").first(),
    ).toHaveCSS("mask-image", /linear-gradient/);
    const stageColors = await page
      .locator(".stage-progress .astryx-progress-bar-fill")
      .evaluateAll(measureIndicatorContrast);
    expect(stageColors).toHaveLength(3);
    for (const stage of stageColors) {
      expect(stage.backgroundContrast).toBeGreaterThanOrEqual(3);
      expect(stage.trackContrast).toBeGreaterThanOrEqual(3);
    }
  });
}
