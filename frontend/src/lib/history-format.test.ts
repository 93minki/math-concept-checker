import { expect, test, vi } from "vitest";
import type { HistoryItem } from "./diagnosis-api";
import {
  endNote,
  formatDayRange,
  formatWhen,
  noResultText,
  reportHeadLine,
  retryHint,
  rowState,
  rowTime,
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
  // An earlier year: the day with its year, no time (2027-01-01: with the
  // time it did not fit one phone line).
  expect(formatWhen("2025-12-31T02:29:00Z", now)).toBe("2025년 12월 31일");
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
  // Opening it makes the report (re-critique F2).
  expect(statusWords(base)).toBe("완료 · 리포트 아직 없음");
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

test("줄의 시각은 끝난 진단이면 끝낸 때, 아니면 시작한 때", () => {
  expect(rowTime(base)).toEqual({ at: base.completed_at, verb: "끝냄" });
  const stopped = {
    ...base,
    status: "aborted" as const,
    abort_reason: "stopped" as const,
    completed_at: null,
    aborted_at: "2026-12-31T03:00:00Z",
  };
  expect(rowTime(stopped)).toEqual({
    at: "2026-12-31T03:00:00Z",
    verb: "끝냄",
  });
  expect(rowTime({ ...stopped, stage1_submitted_at: null })).toEqual({
    at: base.started_at,
    verb: "시작",
  });
  expect(rowTime({ ...base, status: "stage2", completed_at: null })).toEqual({
    at: base.started_at,
    verb: "시작",
  });
});

test("결과 없는 시도는 제출하기 전에 멈췄다고 쓴다", () => {
  expect(noResultText).toBe("기본 문제를 제출하기 전에 멈췄어요");
});

test("실패 안내는 오프라인일 때만 인터넷 연결을 말한다", () => {
  expect(retryHint()).toBe("잠시 뒤 다시 시도해 주세요.");
  const online = vi.spyOn(navigator, "onLine", "get").mockReturnValue(false);
  expect(retryHint()).toBe("인터넷 연결을 확인하고 다시 시도해 주세요.");
  online.mockRestore();
});
