import type { HistoryItem } from "./diagnosis-api";
import { stageNames } from "./stage-names";
import type { Progress } from "./unit-progress";

const zone = "Asia/Seoul";
const yearFormat = new Intl.DateTimeFormat("en-CA", {
  timeZone: zone,
  year: "numeric",
});
const withTime = (year: boolean) =>
  new Intl.DateTimeFormat("ko-KR", {
    timeZone: zone,
    ...(year ? { year: "numeric" } : {}),
    month: "long",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });
const dayOnly = (year: boolean) =>
  new Intl.DateTimeFormat("ko-KR", {
    timeZone: zone,
    ...(year ? { year: "numeric" } : {}),
    month: "long",
    day: "numeric",
  });
const formats = {
  time: [withTime(false), withTime(true)],
  day: [dayOnly(false), dayOnly(true)],
};
const clockFormat = new Intl.DateTimeFormat("ko-KR", {
  timeZone: zone,
  hour: "numeric",
  minute: "2-digit",
});
const sameYear = (date: Date, now: Date) =>
  yearFormat.format(date) === yearFormat.format(now);

/**
 * One line in Korean time (plan #58 F8): "12월 31일 오전 11:29" this year.
 * An earlier year shows the day with its year and no time, "2026년 12월
 * 31일": with the time it did not fit one phone line (2027-01-01), and for
 * last year's records the day matters more than the minute.
 */
export function formatWhen(iso: string, now = new Date()) {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";
  return sameYear(date, now)
    ? formats.time[0].format(date)
    : formats.day[1].format(date);
}
export function formatDay(iso: string, now = new Date()) {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";
  return formats.day[sameYear(date, now) ? 0 : 1].format(date);
}
/** The time of day only, "오후 5:03", under a date heading (F8). */
export function formatClock(iso: string) {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";
  return clockFormat.format(date);
}
/** "12월 30일 ~ 12월 31일", or one day when both fall on it. */
export function formatDayRange(first: string, last: string, now = new Date()) {
  const start = formatDay(first, now);
  const end = formatDay(last, now);
  return start === end ? start : `${start} ~ ${end}`;
}

/** Stopped before stage 1: nothing was graded, so no report (F-10). */
export const isNoResult = (item: HistoryItem) =>
  item.status === "aborted" && item.stage1_submitted_at === null;
export const isInProgress = (item: HistoryItem) =>
  item.status === "stage1" || item.status === "stage2";

export type RowState = Exclude<Progress, "not_started" | "unavailable">;
export const noResultText = "기본 문제를 제출하기 전에 멈췄어요";
/**
 * Re-critique F2: a finished diagnosis without a stored report is not
 * "without a report" for good, opening it makes one (`GET
 * /diagnoses/{id}/report`; reports are not counted in F-14's daily limit,
 * docs/DESIGN.md "하루 개념 체크 횟수 제한").
 */
export const noReportWords = "완료 · 리포트 아직 없음";
export const noReportNote = "열면 리포트를 만들어요";

/** A stored stage word's point; grey "완료" without a report. */
export function stageState(stage: string | null) {
  if (stage === stageNames.deep) return "deep";
  if (stage === stageNames.basic) return "basic";
  if (stage === stageNames.notYet) return "not_yet";
  return "done_unknown";
}
/** The point's state: in progress, else the stored stage. */
export function rowState(item: HistoryItem): RowState {
  return isInProgress(item) ? "in_progress" : stageState(item.unit_stage);
}

/** The bold status words before the date (plan #58 F1, F6, F13). */
export function statusWords(item: HistoryItem) {
  if (isInProgress(item)) return "진행 중";
  if (isNoResult(item)) return "결과 없음";
  return item.unit_stage ?? noReportWords;
}

/** A finished try (it has a result or a report to make). */
export const isFinished = (item: HistoryItem) =>
  item.status === "completed" ||
  (item.status === "aborted" && item.stage1_submitted_at !== null);

/**
 * The time a row shows and what it was (re-critique F3): when a finished
 * try ended, else when it started. The cards are ordered by the same time
 * (`latest_at`, backend `history.py` `shown_at`), so the dates read newest
 * to oldest from the top.
 */
export function rowTime(
  item: Pick<
    HistoryItem,
    | "status"
    | "started_at"
    | "stage1_submitted_at"
    | "completed_at"
    | "aborted_at"
  >,
): { at: string; verb: "끝냄" | "시작" } {
  if (item.status === "completed" && item.completed_at)
    return { at: item.completed_at, verb: "끝냄" };
  if (
    item.status === "aborted" &&
    item.stage1_submitted_at !== null &&
    item.aborted_at
  )
    return { at: item.aborted_at, verb: "끝냄" };
  return { at: item.started_at, verb: "시작" };
}

/** A stored stage as words; a finished result without one is "완료". */
export const stageWord = (stage: string | null) => stage ?? "완료";

/**
 * What to do after a failed load (re-critique F11): check the connection
 * only when the browser says it is offline.
 */
export function retryHint() {
  return typeof navigator !== "undefined" && navigator.onLine === false
    ? "인터넷 연결을 확인하고 다시 시도해 주세요."
    : "잠시 뒤 다시 시도해 주세요.";
}

/**
 * Why a finished diagnosis ended early, in plain words and not in a warning
 * colour (F6): stopped by the student, the stage-2 period ran out, or the
 * unit was started again.
 */
export function endNote(
  item: Pick<HistoryItem, "status" | "abort_reason" | "stage1_submitted_at">,
) {
  if (item.status !== "aborted" || item.stage1_submitted_at === null)
    return null;
  if (item.abort_reason === "stopped") return "심화 일부만 풀었어요";
  if (item.abort_reason === "expired") return "기간이 지나 끝났어요";
  return "새로 시작해서 끝났어요";
}

/** Grade, unit number and name: "중1 · 3. 문자의 사용과 식". */
export const unitTitle = (unit: HistoryItem["unit"]) =>
  `${unit.grade} · ${unit.number}. ${unit.name}`;

/**
 * The reopened report's line under its title (plan #58 F7, mockup
 * report-head.html): "중1 · 12월 31일 오전 11:29에 시작 · 완료".
 */
export function reportHeadLine(
  diagnosis: Pick<
    HistoryItem,
    "status" | "abort_reason" | "started_at" | "stage1_submitted_at"
  > & { unit: Pick<HistoryItem["unit"], "grade"> },
  now = new Date(),
) {
  const when = formatWhen(diagnosis.started_at, now);
  const start = when
    ? `${diagnosis.unit.grade} · ${when}에 시작`
    : diagnosis.unit.grade;
  if (diagnosis.status === "completed") return `${start} · 완료`;
  if (diagnosis.status !== "aborted") return start;
  if (diagnosis.stage1_submitted_at === null) return `${start} · 결과 없음`;
  if (diagnosis.abort_reason === "stopped")
    return `${start} · 완료 · 심화 일부만 풀었어요`;
  return `${start} · ${endNote(diagnosis)}`;
}
