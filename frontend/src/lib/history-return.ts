/**
 * The diagnosis last opened from a list in this page session: "지난 기록"
 * (plan #58 re-critique F5) or "내 신고" (plan #60 re-critique F2). Its
 * "← 지난 기록" / "← 내 신고" link goes back in the browser history then,
 * so the list comes back as it was; otherwise it opens the list. The menu
 * marks that list as the current place. Kept in memory only: a reload
 * starts over (the usual rules apply).
 */
type From = "history" | "reports";
let opened: { id: string; from: From } | null = null;

export function markOpenedFromHistory(id: string) {
  opened = { id, from: "history" };
}
export function markOpenedFromReports(id: string) {
  opened = { id, from: "reports" };
}
export const cameFromHistory = (id: string) =>
  opened?.id === id && opened.from === "history";
export const cameFromReports = (id: string) =>
  opened?.id === id && opened.from === "reports";
