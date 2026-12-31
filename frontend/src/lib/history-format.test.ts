import { expect, test } from "vitest";
import type { HistoryItem } from "./diagnosis-api";
import {
  endNote,
  formatDayRange,
  formatWhen,
  reportHeadLine,
  rowState,
  statusWords,
} from "./history-format";

const now = new Date("2026-12-31T06:00:00Z");
const base: HistoryItem = {
  id: "d",
  status: "completed",
  abort_reason: null,
  started_at: "2026-12-31T02:29:00Z",
  stage1_submitted_at: "2026-12-31T02:35:00Z",
  completed_at: "2026-12-31T02:40:00Z",
  aborted_at: null,
  unit_stage: null,
  unit: {
    id: 3,
    grade: "중1",
    number: 3,
    name: "문자의 사용과 식",
    publisher: "동아출판",
  },
};

test("한국 시각 한 줄, 올해가 아니면 연도를 붙인다", () => {
  expect(formatWhen("2026-12-31T02:29:00Z", now)).toBe("12월 31일 오전 11:29");
  // 23:30 UTC is the next day in Seoul.
  expect(formatWhen("2026-12-30T23:30:00Z", now)).toBe("12월 31일 오전 8:30");
  expect(formatWhen("2025-12-31T02:29:00Z", now)).toBe(
    "2025년 12월 31일 오전 11:29",
  );
  expect(formatWhen("", now)).toBe("");
  expect(
    formatDayRange("2026-12-30T11:00:00Z", "2026-12-31T02:00:00Z", now),
  ).toBe("12월 30일 ~ 12월 31일");
  expect(
    formatDayRange("2026-12-31T01:00:00Z", "2026-12-31T02:00:00Z", now),
  ).toBe("12월 31일");
});

test("상태 글자와 점은 단계, 진행 중, 리포트 없는 완료를 구별한다", () => {
  expect(statusWords({ ...base, unit_stage: "깊이 이해" })).toBe("깊이 이해");
  expect(rowState({ ...base, unit_stage: "깊이 이해" })).toBe("deep");
  expect(rowState({ ...base, unit_stage: "기본 이해" })).toBe("basic");
  expect(rowState({ ...base, unit_stage: "아직 이해 못 함" })).toBe("not_yet");
  expect(statusWords(base)).toBe("완료 · 리포트 없음");
  expect(rowState(base)).toBe("done_unknown");
  const running = { ...base, status: "stage2" as const };
  expect(statusWords(running)).toBe("진행 중");
  expect(rowState(running)).toBe("in_progress");
  const none = {
    ...base,
    status: "aborted" as const,
    abort_reason: "restarted" as const,
    stage1_submitted_at: null,
  };
  expect(statusWords(none)).toBe("결과 없음");
  expect(endNote(none)).toBeNull();
  const ended = { ...base, status: "aborted" as const };
  expect(endNote({ ...ended, abort_reason: "stopped" })).toBe(
    "심화 일부만 풀었어요",
  );
  expect(endNote({ ...ended, abort_reason: "expired" })).toBe(
    "기간이 지나 끝났어요",
  );
  expect(endNote({ ...ended, abort_reason: "restarted" })).toBe(
    "새로 시작해서 끝났어요",
  );
  expect(endNote(base)).toBeNull();
});

test("다시 연 리포트 머리 줄", () => {
  expect(reportHeadLine(base, now)).toBe(
    "중1 · 12월 31일 오전 11:29에 시작 · 완료",
  );
  const ended = { ...base, status: "aborted" as const };
  expect(reportHeadLine({ ...ended, abort_reason: "stopped" }, now)).toBe(
    "중1 · 12월 31일 오전 11:29에 시작 · 완료 · 심화 일부만 풀었어요",
  );
  expect(reportHeadLine({ ...ended, abort_reason: "expired" }, now)).toBe(
    "중1 · 12월 31일 오전 11:29에 시작 · 기간이 지나 끝났어요",
  );
  expect(
    reportHeadLine(
      { ...ended, abort_reason: "expired", stage1_submitted_at: null },
      now,
    ),
  ).toBe("중1 · 12월 31일 오전 11:29에 시작 · 결과 없음");
});
