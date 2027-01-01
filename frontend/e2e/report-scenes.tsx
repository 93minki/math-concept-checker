import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import type { Page } from "@playwright/test";
import type { ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { BackLink } from "../src/app/(protected)/diagnoses/[id]/solve-parts";
import {
  ReportScreen,
  firstShown,
} from "../src/app/(protected)/diagnoses/[id]/report-view";
import {
  StepModeOverride,
  stepModeFor,
  type StepMode,
} from "../src/app/(protected)/diagnoses/[id]/step-bar";
import {
  PhoneHeader,
  PhoneTabBar,
  accountItem,
  studentItems,
} from "../src/app/(protected)/home-actions";
import type { Diagnosis, Item, Report } from "../src/lib/diagnosis-api";
import {
  backLabels,
  resultOrder,
  type ReportFailure,
  type ReportFrom,
} from "../src/lib/report-text";

// Static renders of the 리포트 화면 (plan #66, mockup experiments/report-
// mockups/report.html) laid out as diagnosis-view.tsx lays them out. The
// concept names and shapes follow test account A's five real reports; the
// question text is invented with the same shape (bank text stays out of
// the repo). Beyond the mockup's scenes, the account states that differ:
// no 심화 at all, only written questions, many questions, no
// misconception, every concept measured (the solve screen broke on a state
// its harness did not have).
export const reportStyles = [
  "node_modules/@astryxdesign/core/src/reset.css",
  "node_modules/@astryxdesign/core/dist/astryx.css",
  "src/themes/concept/concept.css",
  "node_modules/katex/dist/katex.min.css",
  "src/app/globals.css",
  "src/app/(protected)/diagnoses/[id]/solve.css",
  "src/app/(protected)/diagnoses/[id]/report.css",
]
  .map((path) => readFileSync(resolve(path), "utf8"))
  .join("\n");

type R = "ok" | "bad" | "none";
type C = {
  name: string;
  stage: string | null;
  items?: [number, number, R][];
  mis?: string[];
  notAttempted?: boolean;
  noDeep?: boolean;
};

const choice = (no: number, text: string) => ({ no, text, figure: null });
let nextId = 1;
function question(
  stage: number,
  position: number,
  r: R,
  written = false,
): Item {
  const id = nextId++;
  const base = {
    id,
    stage,
    position,
    figure: null,
    open_report: null,
  };
  if (written)
    return {
      ...base,
      question_type: "written",
      body: "$x^2+7x+12$를 인수분해하고, 인수분해한 식을 다시 전개하여 처음 식이 되는지 확인하는 과정을 써라.",
      choices: [],
      answer:
        r === "none"
          ? null
          : {
              selected_choice: null,
              written_text: "(x+3)(x+4)이다. 전개하면 처음 식이 된다.",
              updated_at: "now",
            },
      result:
        r === "none"
          ? null
          : {
              passed: r === "ok",
              explanation:
                "곱이 $12$, 합이 $7$인 두 수는 $3$과 $4$이므로 $x^2+7x+12=(x+3)(x+4)$이다. 전개하면 처음 식이 된다.",
              model_answer:
                "$x^2+7x+12=(x+3)(x+4)$이다. $(x+3)(x+4)=x^2+4x+3x+12=x^2+7x+12$이므로 처음 식과 같다.",
              elements: [
                {
                  description: "인수분해한 결과 $(x+3)(x+4)$를 바르게 썼다",
                  met: true,
                  reason: "학생이 $(x+3)(x+4)$라고 바르게 썼어요.",
                },
                {
                  description:
                    "전개하는 과정을 보이고 처음 식과 같음을 확인했다",
                  met: r === "ok",
                  reason:
                    "x^2+4x+3x+12를 정리하는 과정 없이 결과가 같다고만 썼어요.",
                },
              ],
            },
    };
  const selected = r === "ok" ? 3 : r === "bad" ? 2 : null;
  return {
    ...base,
    question_type: "multiple_choice",
    body: "원 $O$의 현 $AB$의 길이가 $16$이고, 원 $O$의 반지름의 길이가 $10$이다. 중심 $O$에서 현 $AB$까지의 거리는?",
    choices: [
      choice(1, "$4$"),
      choice(2, "$5$"),
      choice(3, "$6$"),
      choice(4, "$7$"),
      choice(5, "$8$"),
    ],
    answer:
      selected === null
        ? null
        : { selected_choice: selected, written_text: null, updated_at: "now" },
    result:
      selected === null
        ? null
        : {
            passed: r === "ok",
            correct_choice: 3,
            explanation:
              "중심에서 현에 내린 수선은 현을 이등분하므로 현의 절반은 $8$이다. 피타고라스 정리에서 거리는 $\\sqrt{10^2-8^2}=6$이다.",
          },
  };
}

export type ReportScene = {
  name: string;
  diagnosis: Diagnosis;
  items: Item[];
  report: Report | null;
  busy?: boolean;
  failure?: ReportFailure | null;
  /** The question shown (stage, position); else the first. */
  currentAt?: [number, number];
  from?: ReportFrom;
};

function scene(
  name: string,
  unit: { grade: "중1" | "중2" | "중3"; number: number; name: string },
  stage: string | null,
  concepts: C[],
  text: Partial<Report["text"]> = {},
  extra: Partial<ReportScene> & {
    status?: Diagnosis["status"];
    abort_reason?: Diagnosis["abort_reason"];
    written?: boolean;
  } = {},
): ReportScene {
  const items: Item[] = [];
  const reportConcepts = concepts.map((c) => {
    const ids = (c.items ?? []).map(([s, p, r]) => {
      const item = question(s, p, r, extra.written);
      items.push(item);
      return item.id;
    });
    return {
      name: c.name,
      stage: c.stage,
      not_measured: c.stage === null,
      deep_not_attempted: !!c.notAttempted,
      deep_not_measured: !!c.noDeep,
      misconceptions: c.mis ?? [],
      item_ids: ids,
    };
  });
  const diagnosis: Diagnosis = {
    id: name,
    status: extra.status ?? "completed",
    abort_reason: extra.abort_reason ?? null,
    started_at: "2026-11-13T01:00:00Z",
    stage1_submitted_at: "2026-11-13T01:20:00Z",
    unit: { id: 1, publisher: "동아출판", status: "full", ...unit },
    items,
  };
  return {
    name,
    diagnosis,
    items,
    report: {
      unit_stage: stage,
      concepts: reportConcepts,
      text: {
        not_understood: "",
        misconception_explanations: "",
        next_steps: "",
        ...text,
      },
    },
    ...extra,
  };
}

const D = "깊이 이해";
const B = "기본 이해";
const N = "아직 이해 못 함";
const ok = (s: number, p: number): [number, number, R] => [s, p, "ok"];
const bad = (s: number, p: number): [number, number, R] => [s, p, "bad"];
const none = (s: number, p: number): [number, number, R] => [s, p, "none"];
const g3q = { grade: "중3" as const, number: 4, name: "이차함수와 그래프" };
const g3c = { grade: "중3" as const, number: 6, name: "원의 성질" };
const g3f = {
  grade: "중3" as const,
  number: 2,
  name: "다항식의 곱셈과 인수분해",
};
const g1p = { grade: "중1" as const, number: 1, name: "소인수분해" };
const g2p = { grade: "중2" as const, number: 8, name: "경우의 수와 확률" };

const prime = scene(
  "prime",
  g1p,
  N,
  [
    {
      name: "소수와 합성수",
      stage: N,
      items: [bad(1, 1), bad(1, 2)],
      mis: [
        "1이 아닌 홀수는 모두 소수라고 생각한다. 9, 15, 21 같은 홀수를 소수로 본다.",
      ],
    },
    { name: "거듭제곱", stage: D, items: [ok(1, 3), ok(2, 1)] },
    { name: "소인수분해", stage: N, items: [ok(1, 4), bad(1, 5), bad(2, 2)] },
    {
      name: "소인수분해를 이용한 최대공약수",
      stage: N,
      items: [bad(1, 6), bad(1, 7)],
      mis: [
        "최대공약수와 최소공배수에서 지수를 고르는 규칙을 바꿔 쓴다. 최대공약수에 큰 지수를, 최소공배수에 작은 지수를 고른다.",
      ],
    },
    {
      name: "소인수분해를 이용한 최소공배수",
      stage: N,
      items: [bad(1, 8)],
      mis: [
        "최소공배수를 구할 때 공통인 소인수만 곱하고, 한 수에만 있는 소인수를 빠뜨린다.",
      ],
    },
    { name: "서로소", stage: N, items: [bad(1, 9)] },
    {
      name: "최대공약수·최소공배수를 구하는 원리",
      stage: N,
      items: [bad(1, 10)],
    },
  ],
  {
    not_understood:
      "소수와 합성수를 구별하는 방법, 수를 소수끼리 곱한 모양으로 나타내는 방법이 아직 어려워요. 이를 이용해 최대공약수와 최소공배수를 구하는 방법도 다시 살펴보면 좋아요.",
    misconception_explanations:
      "1이 아닌 홀수는 모두 소수라고 생각해 9나 15를 소수로 볼 수 있어요. 최소공배수를 구할 때 한 수에만 있는 소수를 빠뜨릴 수 있어요.",
    next_steps:
      "먼저 9를 3으로 나누어 보며 홀수라도 소수가 아닐 수 있다는 것을 확인해 보세요. 다음으로 수를 소수의 곱으로 나타내는 연습을 해 보세요. 최대공약수에는 공통으로 들어 있는 소수의 작은 지수를, 최소공배수에는 들어 있는 모든 소수의 큰 지수를 골라 곱해 보세요. 두 수의 공약수와 공배수를 직접 찾아 답을 확인해 보세요.",
  },
);

export const reportScenes: ReportScene[] = [
  // 깊이 이해, 측정 못 한 개념 있음 (맨 아래), 오개념 없음.
  scene(
    "quad",
    g3q,
    D,
    [
      { name: "이차함수의 뜻", stage: null },
      { name: "상황을 이차함수로 나타내기", stage: null },
      { name: "이차함수의 함숫값", stage: null },
      {
        name: "그래프의 꼭짓점과 축",
        stage: D,
        items: [ok(1, 1), ok(1, 2), ok(2, 1), ok(2, 2)],
      },
      {
        name: "a의 부호와 크기에 따른 그래프의 모양",
        stage: D,
        items: [ok(1, 3), ok(2, 3)],
      },
      {
        name: "최댓값과 최솟값",
        stage: D,
        items: [ok(1, 4), ok(1, 5), ok(2, 4), ok(2, 5)],
      },
      { name: "식에 알맞은 그래프", stage: D, items: [ok(1, 6), ok(2, 6)] },
    ],
    {
      not_understood: "",
      misconception_explanations: "",
      next_steps:
        "이차함수의 뜻, 상황을 이차함수로 나타내기, 함숫값은 이번에 측정하지 않았어요. 이차함수의 뜻을 살펴보고, 상황을 식으로 나타내 보세요.",
    },
  ),
  // 깊이 이해, 모두 측정, 기본 이해 섞임, AI의 "없어요" 문장은 숨김.
  scene(
    "circle",
    g3c,
    D,
    [
      {
        name: "현의 수직이등분선",
        stage: B,
        items: [ok(1, 1), ok(1, 2), ok(2, 1), bad(2, 2)],
      },
      {
        name: "현의 길이와 중심까지의 거리",
        stage: D,
        items: [ok(1, 3), ok(1, 4), ok(2, 3), ok(2, 4)],
      },
      {
        name: "접선과 반지름",
        stage: D,
        items: [ok(1, 5), ok(1, 6), ok(2, 5)],
      },
      {
        name: "원 밖의 한 점에서 그은 두 접선",
        stage: B,
        items: [ok(1, 7), ok(1, 8), bad(2, 6), ok(2, 7)],
      },
      {
        name: "원주각과 중심각의 관계",
        stage: B,
        items: [ok(1, 9), ok(1, 10), bad(2, 8)],
      },
      {
        name: "한 호에 대한 원주각",
        stage: D,
        items: [ok(1, 11), ok(1, 12), ok(2, 9)],
      },
      { name: "반원에 대한 원주각", stage: D, items: [ok(1, 13), ok(2, 10)] },
    ],
    {
      not_understood: "이번 진단에서 아직 이해하지 못한 부분은 없어요.",
      misconception_explanations: "이번 진단에서 나타난 오개념은 없어요.",
      next_steps:
        "현의 수직이등분선이 원의 중심을 지나는지 그림으로 확인해 보세요. 원 밖의 한 점에서 그은 두 접선의 길이도 비교해 보세요. 같은 호에 대한 중심각과 원주각의 관계를 이용해 각의 크기를 구하는 문제도 풀어 보세요.",
    },
    { currentAt: [2, 2] },
  ),
  // 기본 이해, 서술형 문제만.
  scene(
    "factor-written",
    g3f,
    B,
    [
      {
        name: "곱셈 공식을 이용한 다항식의 곱셈",
        stage: D,
        items: [ok(1, 1), ok(2, 1)],
      },
      { name: "인수분해", stage: D, items: [ok(1, 2), ok(2, 2)] },
      {
        name: "곱셈과 인수분해의 관계",
        stage: N,
        items: [ok(1, 3), bad(1, 4)],
      },
    ],
    {
      not_understood: "곱셈과 인수분해의 관계는 아직 이해하지 못했어요.",
      misconception_explanations: "이번 진단에서 나온 오개념은 없어요.",
      next_steps:
        "곱셈 공식을 이용해 식을 곱해 보고, 나온 식을 다시 인수분해하며 두 과정의 관계를 살펴보세요.",
    },
    { written: true, currentAt: [1, 4] },
  ),
  // 아직 이해 못 함, 개념 7개, 오개념 3개.
  prime,
  // 제출 직후 (단원 선택으로, 지난 기록 보기).
  { ...prime, name: "prime-submit", from: "submit" },
  // 기간 만료: 심화 일부를 풀지 않음.
  scene(
    "expired",
    g2p,
    N,
    [
      {
        name: "동시에 일어나지 않는 두 사건의 경우의 수",
        stage: B,
        items: [ok(1, 1), none(2, 1)],
        notAttempted: true,
      },
      {
        name: "동시에 일어나는 두 사건의 경우의 수",
        stage: N,
        items: [bad(1, 2), bad(1, 3)],
      },
      {
        name: "더할지 곱할지 구별하기",
        stage: N,
        items: [bad(1, 4), bad(1, 5)],
        mis: ["두 가지 중 하나만 고르는 경우의 수를 곱한다."],
      },
      { name: "확률의 뜻", stage: N, items: [bad(1, 6)] },
      {
        name: "확률의 기본 성질",
        stage: B,
        items: [ok(1, 7), none(2, 2)],
        notAttempted: true,
      },
      { name: "확률 구하기", stage: N, items: [bad(1, 8), bad(1, 9)] },
    ],
    {
      not_understood:
        "두 사건이 동시에 일어날 때의 경우의 수와, 더할지 곱할지 고르는 방법이 아직 어려워요.",
      misconception_explanations:
        "한 가지만 고르는 경우에도 경우의 수를 곱할 수 있어요.",
      next_steps:
        "'또는'이면 더하고 '동시에'이면 곱한다는 것을 짧은 예로 먼저 확인해 보세요. 동전 2개를 던지는 경우를 모두 적어 보세요.",
    },
    { status: "aborted", abort_reason: "expired" },
  ),
  // 심화 없음: 기본만 있고 심화 문제는 준비 중 (기본 이해).
  scene(
    "no-deep",
    g1p,
    B,
    [
      {
        name: "소수와 합성수",
        stage: B,
        items: [ok(1, 1), ok(1, 2)],
        noDeep: true,
      },
      { name: "거듭제곱", stage: B, items: [ok(1, 3)], noDeep: true },
      { name: "서로소", stage: null },
    ],
    { next_steps: "심화 문제가 준비되면 다시 확인해 보세요." },
  ),
  // 문제 수가 많음 (기본 20, 심화 14): 1280에서도 번호판이 된다.
  scene(
    "many",
    g3c,
    B,
    Array.from({ length: 10 }, (_, index) => ({
      name: `개념 ${index + 1}의 아주 긴 이름을 가진 성질과 관계`,
      stage: index % 3 === 0 ? N : index % 3 === 1 ? B : D,
      items: [
        [1, index * 2 + 1, index % 3 === 0 ? "bad" : "ok"],
        [1, index * 2 + 2, "ok"],
        ...(index < 7
          ? [
              [2, index * 2 + 1, index % 2 ? "ok" : "bad"] as [
                number,
                number,
                R,
              ],
            ]
          : []),
        ...(index < 7 ? [[2, index * 2 + 2, "ok"] as [number, number, R]] : []),
      ] as [number, number, R][],
      mis: index === 0 ? ["현의 길이를 반지름과 같다고 본다."] : [],
    })),
    {
      not_understood: "몇 개념은 아직 어려워요.",
      misconception_explanations: "현의 길이를 반지름과 헷갈릴 수 있어요.",
      next_steps:
        "먼저 틀린 문제를 다시 풀어 보세요. 다음으로 비슷한 문제를 찾아 풀어 보세요.",
    },
  ),
];
// 리포트 쓰는 중과 실패 (코드별): the prime page without its report.
export const stateScenes: ReportScene[] = (
  [
    ["writing", null],
    ["fail503", "failed"],
    ["failchanged", "answers_changed"],
    ["failnoreport", "no_report"],
  ] as const
).map(([name, failure]) => ({
  ...prime,
  name,
  report: null,
  busy: failure === null,
  failure,
}));

export function sceneMarkup(entry: ReportScene) {
  const from = entry.from ?? "history";
  const at = entry.currentAt;
  // As the app opens it: the asked one, else the first wrong (F4).
  const current = firstShown(
    resultOrder(entry.items),
    entry.items.find(
      (item) => at && item.stage === at[0] && item.position === at[1],
    )?.id ?? null,
  );
  const back = backLabels[from];
  return (
    <div className="sv">
      <BackLink href={back.href} label={back.label} />
      <ReportScreen
        diagnosis={entry.diagnosis}
        items={entry.items}
        report={entry.report}
        busy={!!entry.busy}
        failure={entry.failure ?? null}
        current={current}
        from={from}
      />
    </div>
  );
}

const withMode = (markup: ReactNode, mode: StepMode) => (
  <StepModeOverride.Provider value={mode}>{markup}</StepModeOverride.Provider>
);
export function reportPage(markup: ReactNode, section: "learn" | "history") {
  const body = renderToStaticMarkup(
    <div className="protected-layout">
      <a className="skip-link" href="#main-content">
        본문으로 건너뛰기
      </a>
      <aside className="study-sidebar" />
      <PhoneHeader home="/" />
      <div className="protected-content" id="main-content">
        <main className="study-page">{markup}</main>
      </div>
      <PhoneTabBar
        items={[...studentItems, accountItem]}
        pathname="/"
        section={section}
      />
    </div>,
  );
  // The app server of this run serves the mascot pictures (next/image).
  const base = `http://127.0.0.1:${process.env.E2E_PORT ?? "3000"}/`;
  return `<base href="${base}"><meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover"><style>${reportStyles}</style><body style="background:var(--color-background-body)"><div data-astryx-theme="concept" style="display:contents">${body}</div></body>`;
}
/**
 * The result map measures itself in the app; a static render cannot, so it
 * is drawn grouped, measured with the real layout (`stepModeFor`, the
 * longer row's count), and drawn again in the mode it picks.
 */
export async function showReport(
  page: Page,
  entry: ReportScene,
  theme: "light" | "dark",
) {
  const markup = sceneMarkup(entry);
  const section = entry.from === "submit" ? "learn" : "history";
  await page.emulateMedia({ colorScheme: theme });
  await page.setContent(reportPage(withMode(markup, "grouped"), section));
  const found = await page.evaluate(() => {
    const row = document.querySelector(".rp .st-row");
    const nav = document.querySelector<HTMLElement>(".rp .st");
    return row && nav
      ? {
          width: row.getBoundingClientRect().width,
          count: Number(nav.style.getPropertyValue("--n")),
          viewport: window.innerWidth,
        }
      : null;
  });
  const mode = found
    ? stepModeFor(found.width, found.count, found.viewport)
    : "grouped";
  if (mode === "direct")
    await page.setContent(reportPage(withMode(markup, "direct"), section));
  await page.evaluate((value) => {
    document.documentElement.dataset.theme = value;
  }, theme);
  await page.evaluate(() => document.fonts.ready);
  return mode;
}
