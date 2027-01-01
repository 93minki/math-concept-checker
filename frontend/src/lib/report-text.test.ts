import { expect, test } from "vitest";
import type { Item, Report } from "./diagnosis-api";
import {
  closingPlan,
  conceptItems,
  failureText,
  failureWords,
  nextSteps,
  orderedConcepts,
  scopeSentence,
  shownSections,
  spokenQuestion,
  verdictText,
  type Concept,
} from "./report-text";

const concept = (
  name: string,
  stage: string | null,
  extra: Partial<Concept> = {},
): Concept => ({
  name,
  stage,
  not_measured: stage === null,
  deep_not_attempted: false,
  deep_not_measured: false,
  misconceptions: [],
  item_ids: [],
  ...extra,
});

test.each([
  ["깊이 이해", "원의 성질, 깊이 이해했어요"],
  ["기본 이해", "원의 성질, 기본은 이해했어요"],
  ["아직 이해 못 함", "원의 성질, 아직 이해하지 못했어요"],
  [null, "원의 성질, 이번엔 잴 문제가 없었어요"],
])("판정 문장: %s", (stage, text) => {
  expect(verdictText("원의 성질", stage)).toBe(text);
});

test("측정 범위 문장: 측정 못 한 개념이 있으면 측정한 만큼만 말한다 (F3)", () => {
  const scope = scopeSentence([
    concept("이차함수의 뜻", null),
    concept("상황을 이차함수로", null),
    concept("함숫값", null),
    concept("꼭짓점과 축", "깊이 이해"),
    concept("그래프의 모양", "깊이 이해"),
    concept("최댓값과 최솟값", "깊이 이해"),
    concept("알맞은 그래프", "깊이 이해"),
  ]);
  expect(scope.lead).toBe("측정한 4개 개념은 모두 깊이 이해했어요.");
  expect(scope.focus).toBeNull();
  expect(scope.unmeasured).toBe("3개 개념은 이번에 문제가 없었어요.");
});

test("측정 범위 문장: 모두 측정했으면 측정 못 한 문장이 없다", () => {
  const scope = scopeSentence([
    concept("가", "깊이 이해"),
    concept("나", "깊이 이해"),
  ]);
  expect(scope.lead).toBe("2개 개념을 모두 깊이 이해했어요.");
  expect(scope.unmeasured).toBeNull();
});

test("측정 범위 문장: 기본 이해가 섞이면 다시 볼 개념을 말한다 (재크리틱 F15)", () => {
  const scope = scopeSentence([
    concept("현의 수직이등분선", "기본 이해"),
    concept("접선과 반지름", "깊이 이해"),
    concept("원주각", "깊이 이해"),
  ]);
  expect(scope.lead).toBe("3개 개념 중 2개는 깊이 이해했어요.");
  expect(scope.focus).toEqual({
    label: "다시 볼 개념:",
    names: "현의 수직이등분선",
  });
});

test("측정 범위 문장: 다시 볼 개념이 많으면 세 개와 나머지 수", () => {
  const scope = scopeSentence([
    concept("소수와 합성수", "아직 이해 못 함"),
    concept("거듭제곱", "깊이 이해"),
    concept("소인수분해", "아직 이해 못 함"),
    concept("최대공약수", "아직 이해 못 함"),
    concept("최소공배수", "아직 이해 못 함"),
    concept("서로소", "아직 이해 못 함"),
  ]);
  expect(scope.lead).toBe("6개 개념 중 거듭제곱은 깊이 이해했어요.");
  expect(scope.focus).toEqual({
    label: "다시 볼 개념:",
    names: "소수와 합성수, 소인수분해, 최대공약수 외 2개",
  });
});

test("측정 범위 문장: 모두 기본 이해, 모두 측정 못 함", () => {
  expect(scopeSentence([concept("등식", "기본 이해")]).lead).toBe(
    "등식은 기본까지 이해했어요.",
  );
  expect(
    scopeSentence([concept("가", "기본 이해"), concept("나", "기본 이해")])
      .lead,
  ).toBe("2개 개념을 모두 기본까지 이해했어요.");
  const none = scopeSentence([concept("가", null)]);
  expect(none.lead).toBe("이번 진단에서는 잴 수 있는 문제가 없었어요.");
  expect(none.unmeasured).toBe("1개 개념은 이번에 문제가 없었어요.");
});

/**
 * Re-critique F7: every sentence the scope can make (up to four concepts,
 * each stage or not measured) has no doubled topic marker ("…는 기본은").
 */
test("측정 범위 문장은 어떤 조합에서도 조사가 겹치지 않는다 (재크리틱 F7)", () => {
  const stages = ["깊이 이해", "기본 이해", "아직 이해 못 함", null];
  const names = ["등식", "방정식의 해", "일차방정식", "이항"];
  let count = 0;
  for (let size = 1; size <= 4; size++)
    for (let code = 0; code < stages.length ** size; code++) {
      const concepts = names
        .slice(0, size)
        .map((name, index) =>
          concept(
            name,
            stages[Math.floor(code / stages.length ** index) % stages.length],
          ),
        );
      const { lead, focus, unmeasured } = scopeSentence(concepts);
      const all = [lead, focus?.label, unmeasured].join(" ");
      expect(all).not.toMatch(/[은는] 기본은|[은는] [^ ]+[은는] /);
      expect(all).not.toMatch(/더 다져/);
      count++;
    }
  expect(count).toBe(4 + 16 + 64 + 256);
  expect(
    scopeSentence([
      concept("가", "기본 이해"),
      concept("나", "기본 이해"),
      concept("다", "아직 이해 못 함"),
    ]).lead,
  ).toBe("3개 개념 중 2개는 기본까지 이해했어요.");
});

test("측정 못 한 개념은 목록 맨 아래로 간다 (순서는 그대로)", () => {
  const names = orderedConcepts([
    concept("A", null),
    concept("B", "깊이 이해"),
    concept("C", null),
    concept("D", "아직 이해 못 함"),
  ]).map((value) => value.name);
  expect(names).toEqual(["B", "D", "A", "C"]);
});

const text = {
  not_understood: "아직 어려워요.",
  misconception_explanations: "헷갈릴 수 있어요.",
  next_steps: "다시 해 보세요.",
};
test("빈 절 숨김: 단계와 오개념으로 정한다 (F8)", () => {
  const report = (concepts: Concept[]): Report => ({
    unit_stage: "깊이 이해",
    concepts,
    text,
  });
  expect(shownSections(report([concept("가", "깊이 이해")]))).toEqual({
    notUnderstood: false,
    misconceptions: false,
    nextSteps: true,
  });
  expect(
    shownSections(
      report([
        concept("가", "아직 이해 못 함", {
          misconceptions: ["…했을 수 있어요"],
        }),
      ]),
    ),
  ).toEqual({ notUnderstood: true, misconceptions: true, nextSteps: true });
  expect(
    shownSections({
      unit_stage: "아직 이해 못 함",
      concepts: [concept("가", "아직 이해 못 함")],
      text: {
        not_understood: " ",
        misconception_explanations: "",
        next_steps: "",
      },
    }),
  ).toEqual({ notUnderstood: false, misconceptions: false, nextSteps: false });
});

test("다음 학습 방향은 할 일 문장마다 한 단계, 수식 안의 점은 나누지 않는다 (F9)", () => {
  expect(
    nextSteps(
      "먼저 $0.5$를 분수로 써 보세요. 다음으로 $x=1.5$일 때를 확인해 봐요! 끝",
    ),
  ).toEqual({
    notes: ["끝"],
    steps: [
      "먼저 $0.5$를 분수로 써 보세요.",
      "다음으로 $x=1.5$일 때를 확인해 봐요!",
    ],
  });
});

test("할 일이 아닌 문장은 번호 없는 안내로 뺀다 (재크리틱 F8)", () => {
  expect(
    nextSteps(
      "이차함수의 뜻, 함숫값은 이번에 측정하지 않았어요. 이차함수의 뜻을 살펴보세요. 식에 값을 넣어 함숫값을 구해 보세요.",
    ),
  ).toEqual({
    notes: ["이차함수의 뜻, 함숫값은 이번에 측정하지 않았어요."],
    steps: [
      "이차함수의 뜻을 살펴보세요.",
      "식에 값을 넣어 함숫값을 구해 보세요.",
    ],
  });
  expect(nextSteps("비슷한 문제를 풀어 봐요.")).toEqual({
    notes: [],
    steps: ["비슷한 문제를 풀어 봐요."],
  });
});

test.each([
  // 단원 단계, 틀린 문제 수 → 주 행동, 끝 문장
  ["아직 이해 못 함", 3, "review", "괜찮아요. 틀린 문제부터 하나씩 다시 봐요."],
  [
    "기본 이해",
    1,
    "review",
    "기본은 탄탄해요. 틀린 문제부터 다시 보며 다져 봐요.",
  ],
  // 기본 이해인데 틀린 문제가 없음 (심화를 풀지 않았거나 준비 중).
  ["기본 이해", 0, "next", "기본은 탄탄해요. 다른 단원도 확인해 볼까요?"],
  ["깊이 이해", 2, "next", "잘 이해하고 있어요. 다른 단원도 확인해 볼까요?"],
  // 재크리틱 F14: 잰 개념이 하나도 없음.
  [null, 0, "next", "이번엔 잴 문제가 없었어요. 다른 단원을 골라 볼까요?"],
] as const)(
  "끝 문장과 주 행동이 맞는다 (재크리틱 F2, F14): %s, 틀림 %i",
  (stage, wrong, first, line) => {
    expect(closingPlan(stage, wrong)).toMatchObject({ first, line });
  },
);

test("다시 시도가 또 실패하면 글이 바뀐다 (재크리틱 F10)", () => {
  expect(failureText("failed", false)).toBe(failureWords.failed);
  expect(failureText("failed", true).title).toBe(
    "다시 시도했지만 또 만들지 못했어요",
  );
  expect(failureText("answers_changed", true).title).toBe(
    "다시 시도했지만 답이 또 바뀌었어요",
  );
  expect(failureText("no_report", true)).toBe(failureWords.no_report);
});

const item = (
  id: number,
  stage: number,
  position: number,
  passed?: boolean,
): Item => ({
  id,
  stage,
  position,
  question_type: "multiple_choice",
  body: "",
  figure: null,
  choices: [],
  answer: null,
  result:
    passed === undefined
      ? null
      : { passed, explanation: "", correct_choice: 1 },
});

test("개념의 관련 문제는 item_ids로 찾고 기본 → 심화 순서", () => {
  const items = [
    item(1, 1, 1, true),
    item(2, 1, 2, false),
    item(3, 2, 1, true),
  ];
  expect(
    conceptItems(
      concept("가", "기본 이해", { item_ids: [3, 1, 99] }),
      items,
    ).map((value) => value.id),
  ).toEqual([1, 3]);
});

test("문제를 넘기면 위치와 결과를 읽는다 (F19)", () => {
  expect(spokenQuestion(item(2, 1, 2, false))).toBe("기본 문제 2번, 틀렸어요");
  expect(spokenQuestion(item(3, 2, 1, true))).toBe("심화 문제 1번, 맞았어요");
  expect(spokenQuestion(item(4, 2, 2))).toBe("심화 문제 2번, 풀지 않은 문제");
});
