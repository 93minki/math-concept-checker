import { useSyncExternalStore } from "react";

/**
 * Which menu place a diagnosis page belongs to (plan #58 re-critique F5):
 * a finished diagnosis is read from "지난 기록", one in progress is solved
 * from "학습하기", and one opened from "내 신고" belongs there (plan #60
 * re-critique F2). The page sets it; the sidebar and the phone tab bar
 * read it, since `/diagnoses/[id]` alone does not say which.
 */
export type NavSection = "learn" | "history" | "reports" | null;

let section: NavSection = null;
const listeners = new Set<() => void>();

export function setNavSection(next: NavSection) {
  if (section === next) return;
  section = next;
  listeners.forEach((listener) => listener());
}
function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}
export const useNavSection = () =>
  useSyncExternalStore(
    subscribe,
    () => section,
    () => null,
  );
