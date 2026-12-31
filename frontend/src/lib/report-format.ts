import { useSyncExternalStore } from "react";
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
 * A diagnosis stopped before stage 1 was sent has no result and no
 * questions to show again (re-critique F1): the same rule as the server's
 * `diagnosis.finished` (status "aborted" without stage 1 submitted).
 */
export const isStoppedWithoutResult = (
  report: Pick<StudentReport, "diagnosis">,
) => report.diagnosis?.status === "aborted" && !report.diagnosis.finished;

/**
 * The question in its diagnosis: a finished one opens 문제별 결과 at it,
 * one in progress opens the solving view at it. Null when the diagnosis
 * is gone, or stopped without a result (F1).
 */
export function reportHref(
  report: Pick<StudentReport, "diagnosis" | "diagnosis_item_id">,
) {
  if (!report.diagnosis || report.diagnosis_item_id === null) return null;
  if (isStoppedWithoutResult(report)) return null;
  return `/diagnoses/${encodeURIComponent(report.diagnosis.id)}?item=${report.diagnosis_item_id}`;
}

/** Handled reports, the latest handled first (re-critique F7). */
export function byResolvedDesc(
  a: Pick<StudentReport, "resolved_at" | "created_at">,
  b: Pick<StudentReport, "resolved_at" | "created_at">,
) {
  const time = (r: typeof a) => Date.parse(r.resolved_at ?? r.created_at) || 0;
  return time(b) - time(a);
}

const spokenCommands: Record<string, string> = {
  times: "×",
  div: "÷",
  cdot: "·",
  pm: "±",
  le: "≤",
  leq: "≤",
  ge: "≥",
  geq: "≥",
  ne: "≠",
  neq: "≠",
  angle: "∠",
  triangle: "△",
  circ: "°",
  pi: "π",
  sqrt: "√",
  left: "",
  right: "",
};
/**
 * A `$…$` formula as plain text for a link's accessible name (re-critique
 * F12: the KaTeX output left the formula out of the name). A light
 * conversion, not speech: `2^3\times 5` → "2³×5", `\frac{x}{4}` → "x/4",
 * `\dot{2}` → "2̇"; other commands keep their name without "\".
 */
export function spokenMath(text: string) {
  const parts = text.split("$");
  if (parts.length % 2 === 0) return text;
  const superscripts: Record<string, string> = {
    "0": "⁰",
    "1": "¹",
    "2": "²",
    "3": "³",
    "4": "⁴",
    "5": "⁵",
    "6": "⁶",
    "7": "⁷",
    "8": "⁸",
    "9": "⁹",
  };
  return parts
    .map((part, index) => {
      if (!(index % 2)) return part;
      let math = part
        .replace(/\\dot\{([^{}]*)\}/g, "$1\u0307")
        .replace(/\^\\circ/g, "°")
        .replace(
          /\^(?:\{(\d+)\}|(\d))/g,
          (_, braced: string | undefined, single: string | undefined) =>
            [...(braced ?? single ?? "")].map((d) => superscripts[d]).join(""),
        );
      // \frac{a}{b} → a/b (innermost first).
      for (let i = 0; i < 5 && math.includes("\\frac"); i++)
        math = math.replace(/\\frac\{([^{}]*)\}\{([^{}]*)\}/g, "$1/$2");
      math = math
        .replace(/\\([a-zA-Z]+)\s*/g, (_, name: string) =>
          name in spokenCommands ? spokenCommands[name] : name,
        )
        .replace(/[{}]/g, "")
        .replace(/\s+/g, " ");
      return math.trim();
    })
    .join("");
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
  // "내 신고" is open: nothing is new for the menu any more (F7).
  setMenuFresh(false);
}

/**
 * Whether the menu's "내 신고" shows a dot (re-critique F7): a result
 * handled since this device last opened "내 신고", by `isFresh`. The menu
 * sets it from one list read when the layout mounts; opening "내 신고"
 * clears it.
 */
let menuFresh = false;
const freshListeners = new Set<() => void>();
export function setMenuFresh(next: boolean) {
  if (menuFresh === next) return;
  menuFresh = next;
  freshListeners.forEach((listener) => listener());
}
function subscribeFresh(listener: () => void) {
  freshListeners.add(listener);
  return () => {
    freshListeners.delete(listener);
  };
}
export const useMenuFresh = () =>
  useSyncExternalStore(
    subscribeFresh,
    () => menuFresh,
    () => false,
  );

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
