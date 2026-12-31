import type { StudentReport, ReportStatus } from "./reports-api";

/**
 * Words and rules for "내 신고" and the report dialog (F-12, plan #60).
 */

/** "기본 문제"/"심화 문제", the stage's name everywhere a student looks. */
export const stageTitle = (stage: number) =>
  stage === 1 ? "기본 문제" : "심화 문제";
/** One way to say where a question is (F12): "기본 문제 3번". */
export const positionLabel = (stage: number, position: number) =>
  `${stageTitle(stage)} ${position}번`;

/**
 * What each status means to the student (plan #60 decision 1, verbatim).
 * The admin's note is never shown.
 */
export const statusSentences: Record<ReportStatus, string> = {
  received: "신고가 들어왔어요. 확인하면 여기에 결과가 나와요.",
  in_review: "문제를 확인하고 있어요.",
  fixed:
    "문제를 고쳤어요. 고치기 전 문제는 더 이상 나오지 않아요. 지난 결과는 바뀌지 않아요.",
  no_issue: "확인했는데 문제에 오류가 없었어요.",
};

export const isPending = (report: Pick<StudentReport, "status">) =>
  report.status === "received" || report.status === "in_review";

/**
 * The question in its diagnosis: a finished one opens 문제별 결과 at it,
 * one in progress opens the solving view at it. Null when the diagnosis
 * is gone.
 */
export function reportHref(
  report: Pick<StudentReport, "diagnosis" | "diagnosis_item_id">,
) {
  if (!report.diagnosis || report.diagnosis_item_id === null) return null;
  return `/diagnoses/${encodeURIComponent(report.diagnosis.id)}?item=${report.diagnosis_item_id}`;
}

/** The `?item=` of a diagnosis address, as an item ID. */
export function itemParam(search: string) {
  const value = new URLSearchParams(search).get("item");
  if (!value || !/^\d+$/.test(value)) return null;
  return Number(value);
}

export const seenStorageKey = "reports-seen-at";
/** Without a stored visit, "새 결과" means the last 7 days (근거 없음). */
export const freshDays = 7;

/** When "내 신고" was last opened on this device, or null. */
export function readSeenAt(): string | null {
  try {
    const value = localStorage.getItem(seenStorageKey);
    return value && !Number.isNaN(Date.parse(value)) ? value : null;
  } catch {
    return null;
  }
}
export function writeSeenAt(iso: string) {
  try {
    localStorage.setItem(seenStorageKey, iso);
  } catch {
    // Storage can be blocked; the page works without it.
  }
}

/**
 * A result the student has not seen yet: handled after the last visit on
 * this device, or within the last 7 days when there is none.
 */
export function isFresh(
  report: Pick<StudentReport, "status" | "resolved_at">,
  seenAt: string | null,
  now = new Date(),
) {
  if (isPending(report) || !report.resolved_at) return false;
  const resolved = Date.parse(report.resolved_at);
  if (Number.isNaN(resolved)) return false;
  const since = seenAt
    ? Date.parse(seenAt)
    : now.getTime() - freshDays * 24 * 60 * 60 * 1000;
  return resolved > since;
}
