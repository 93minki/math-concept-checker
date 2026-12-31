/**
 * The diagnosis last opened from the history list in this page session
 * (plan #58 re-critique F5). Its "← 지난 기록" link goes back in the
 * browser history then, so the list comes back as it was; otherwise it
 * opens `/history`. Kept in memory only: a reload starts over.
 */
let openedFromHistory: string | null = null;

export function markOpenedFromHistory(id: string) {
  openedFromHistory = id;
}
export const cameFromHistory = (id: string) => openedFromHistory === id;
