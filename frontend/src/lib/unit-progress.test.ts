import { expect, test } from "vitest";
import type { Unit } from "./diagnosis-api";
import {
  gradeProgress,
  initialGrade,
  progressLabels,
  searchUnits,
  unitProgress,
} from "./unit-progress";
const base: Unit = {
  id: 1,
  grade: "중1",
  number: 1,
  name: "단원",
  publisher: "출판",
  aliases: [],
  concepts: [],
  status: "full",
  in_progress_diagnosis_id: null,
  latest_result: null,
};
const result = (stage: string | null) => ({
  diagnosis_id: "id",
  unit_stage: stage,
  completed_at: "2026-01-01",
});
test.each([
  [{}, "not_started", "시작 전"],
  [{ status: "unavailable" }, "unavailable", "준비 중"],
  [{ latest_result: result("깊이 이해") }, "deep", "깊이 이해"],
  [{ latest_result: result("기본 이해") }, "basic", "기본 이해"],
  [{ latest_result: result("아직 이해 못 함") }, "not_yet", "아직 이해 못 함"],
  [{ latest_result: result(null) }, "done_unknown", "완료"],
  [
    { latest_result: result("깊이 이해"), in_progress_diagnosis_id: "old" },
    "in_progress",
    "진행 중",
  ],
] as const)("단원 상태 %o", (changes, state, label) => {
  expect(unitProgress({ ...base, ...changes })).toBe(state);
  expect(progressLabels[state]).toBe(label);
});
test("상태 이름은 리포트 단계 이름과 같고 정복·다시 도전은 없다", () => {
  const labels = Object.values(progressLabels);
  expect(labels).toEqual(
    expect.arrayContaining(["깊이 이해", "기본 이해", "아직 이해 못 함"]),
  );
  expect(labels).not.toContain("정복");
  expect(labels).not.toContain("다시 도전");
});
test("학년 진도는 해당 학년의 진단한 단원을 단계별로 센다", () => {
  const progress = gradeProgress(
    [
      { ...base, latest_result: result("기본 이해") },
      { ...base, id: 2, latest_result: result("깊이 이해") },
      { ...base, id: 3, latest_result: result("아직 이해 못 함") },
      { ...base, id: 4 },
      { ...base, id: 5, in_progress_diagnosis_id: "p" },
      { ...base, id: 6, grade: "중2", latest_result: result("깊이 이해") },
    ],
    "중1",
  );
  expect(progress.total).toBe(5);
  expect(progress.diagnosed).toBe(3);
  expect(progress.counts).toEqual({
    deep: 1,
    basic: 1,
    not_yet: 1,
    done_unknown: 0,
  });
  // Best stage first, one cell per diagnosed unit.
  expect(progress.cells).toEqual(["deep", "basic", "not_yet"]);
});
test("다시 푸는 단원은 마지막 결과로 센다", () => {
  expect(
    gradeProgress(
      [
        {
          ...base,
          latest_result: result("깊이 이해"),
          in_progress_diagnosis_id: "current",
        },
        { ...base, id: 2, latest_result: result(null) },
      ],
      "중1",
    ),
  ).toMatchObject({
    diagnosed: 2,
    counts: { deep: 1, done_unknown: 1 },
    cells: ["deep", "done_unknown"],
  });
});
test.each([
  [
    "이 기기에서 마지막에 고른 학년이 먼저",
    [{ ...base, grade: "중3", in_progress_diagnosis_id: "p" }],
    "중2",
    "중2",
  ],
  [
    "저장값이 없으면 진행 중인 학년",
    [{ ...base, grade: "중3", in_progress_diagnosis_id: "p" }],
    null,
    "중3",
  ],
  [
    "저장값이 이상하면 진행 중인 학년",
    [{ ...base, grade: "중3", in_progress_diagnosis_id: "p" }],
    "중9",
    "중3",
  ],
  ["진행 중도 없으면 이 기기에서 마지막에 본 학년", [base], "중2", "중2"],
  ["저장값이 이상하면 중1", [base], "중9", "중1"],
  ["저장값이 없으면 중1", [base], null, "중1"],
] as const)("처음 학년: %s", (_, units, stored, expected) => {
  expect(initialGrade([...units], stored)).toBe(expected);
});
test("이름·별칭·개념 이름으로 찾고 개념으로 찾았으면 그 개념을 알려 준다", () => {
  const units: Unit[] = [
    {
      ...base,
      name: "문자의 사용과 식",
      aliases: ["문자와 식"],
      concepts: ["등식의 뜻", "일차방정식의 풀이"],
    },
    { ...base, id: 2, name: "좌표평면과 그래프", concepts: ["순서쌍"] },
  ];
  expect(searchUnits(units, "일차방정식")).toEqual([
    { unit: units[0], concept: "일차방정식의 풀이" },
  ]);
  expect(searchUnits(units, "문자와 식")).toEqual([
    { unit: units[0], concept: null },
  ]);
  // Spaces and case do not matter.
  expect(searchUnits(units, "좌표 평면")).toEqual([
    { unit: units[1], concept: null },
  ]);
  expect(searchUnits(units, "없는 개념")).toEqual([]);
});
