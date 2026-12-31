"use client";

import StatusScreen from "@/components/status-screen";
import { Button } from "@astryxdesign/core/Button";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import {
  authRedirect,
  getHistory,
  getHistoryUnits,
  type HistoryItem,
  type HistoryUnitSummary,
} from "@/lib/diagnosis-api";
import { isFinished, retryHint } from "@/lib/history-format";
import { markOpenedFromHistory } from "@/lib/history-return";
import { grades } from "@/lib/unit-progress";
import { ArrowIcon } from "../learning-map";
import {
  HistoryCards,
  HistoryHead,
  earlierResults,
  type EarlierState,
  type GradeFilter,
} from "./history-view";

/** What the page remembers in this tab (plan #58 F3). */
type Saved = {
  grade: GradeFilter;
  open: number[];
  /** Earlier tries loaded per unit, to load as many again. */
  loaded: Record<number, number>;
  /** The diagnosis last opened from here, focused on return. */
  last: string | null;
  /** "결과 없이 멈춘 단원" is open (re-critique F1). */
  stoppedOpen: boolean;
};
export const historyStorageKey = "history-view";
// Re-critique F8: the server leaves out the no-result tries
// (`with_result=true`), so every "더 보기" adds the same number of rows.
export const pageSize = 10;
const maxLimit = 50;
/** How long the row a report was opened from stays tinted (F9). */
export const returnedMs = 2000;
export const returnedReducedMs = 3000;
const emptyEarlier: EarlierState = {
  items: [],
  next: null,
  loading: false,
  error: false,
  loaded: false,
};

function readSaved(): Saved | null {
  try {
    const raw = sessionStorage.getItem(historyStorageKey);
    if (!raw) return null;
    const value = JSON.parse(raw) as Partial<Saved>;
    return {
      grade:
        grades.find((grade) => grade === value.grade) ?? ("all" as GradeFilter),
      open: Array.isArray(value.open)
        ? value.open.filter((id) => typeof id === "number")
        : [],
      loaded:
        value.loaded && typeof value.loaded === "object" ? value.loaded : {},
      last: typeof value.last === "string" ? value.last : null,
      stoppedOpen: value.stoppedOpen === true,
    };
  } catch {
    return null;
  }
}
function writeSaved(value: Saved) {
  try {
    sessionStorage.setItem(historyStorageKey, JSON.stringify(value));
  } catch {
    // Storage can be blocked; the page works without it.
  }
}

export default function History() {
  const router = useRouter();
  const [cards, setCards] = useState<HistoryUnitSummary[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [grade, setGrade] = useState<GradeFilter>("all");
  const [openIds, setOpenIds] = useState<number[]>([]);
  const [stoppedOpen, setStoppedOpen] = useState(false);
  const [failHint, setFailHint] = useState("");
  const [earlier, setEarlier] = useState<Record<number, EarlierState>>({});
  const [announce, setAnnounce] = useState("");
  /** Where focus goes once the next render shows it (F3, F11). */
  const [focusTarget, setFocusTarget] = useState<{
    selector: string;
    scroll: boolean;
    /** Tint the row for a moment: the student came back to it (F9). */
    returned?: boolean;
  } | null>(null);
  const earlierRef = useRef(earlier);
  const lastRef = useRef<string | null>(null);
  const rootRef = useRef<HTMLDivElement>(null);
  const errorRetryRef = useRef<HTMLButtonElement>(null);
  const restored = useRef(false);
  const returnedTimer = useRef<number | undefined>(undefined);
  const retried = useRef(false);

  const patch = useCallback(
    (id: number, value: Partial<EarlierState>) =>
      setEarlier((current) => {
        const next = {
          ...current,
          [id]: { ...emptyEarlier, ...current[id], ...value },
        };
        earlierRef.current = next;
        return next;
      }),
    [],
  );

  /**
   * Loads the unit's earlier results (newest first) through the unit filter
   * with `with_result=true`, dropping the head, until `want` new ones came
   * or none are left. Returns the new ones, or null on failure.
   */
  const load = useCallback(
    async (
      card: HistoryUnitSummary,
      more: boolean,
      want = pageSize,
    ): Promise<HistoryItem[] | null> => {
      const id = card.unit.id;
      const current = earlierRef.current[id];
      const have = more ? (current?.items ?? []) : [];
      const total = earlierResults(card);
      let before = more ? (current?.next ?? undefined) : undefined;
      patch(id, { loading: true, error: false });
      try {
        const added: HistoryItem[] = [];
        do {
          // The head is the unit's newest result, so it can only be on the
          // first page: ask for one more there to still add `want`.
          const head = before === undefined ? 1 : 0;
          const result = await getHistory(
            Math.min(maxLimit, want - added.length + head),
            before,
            id,
            true,
          );
          const seen = new Set([...have, ...added].map((item) => item.id));
          added.push(
            ...result.items.filter(
              (item) => item.id !== card.latest.id && !seen.has(item.id),
            ),
          );
          before = result.next_before ?? undefined;
        } while (
          before &&
          added.length < want &&
          have.length + added.length < total
        );
        const items = [...have, ...added];
        patch(id, {
          items,
          next: before && items.length < total ? before : null,
          loading: false,
          loaded: true,
        });
        return added;
      } catch (error) {
        if (!authRedirect(error, router.push))
          patch(id, { loading: false, error: true, hint: retryHint() });
        return null;
      }
    },
    [patch, router],
  );

  const fetchCards = useCallback(async () => {
    setFailed(false);
    setCards(null);
    try {
      const data = await getHistoryUnits();
      const saved = restored.current ? null : readSaved();
      restored.current = true;
      if (saved) {
        setGrade(saved.grade);
        setStoppedOpen(saved.stoppedOpen);
        lastRef.current = saved.last;
        const open = saved.open.filter((id) =>
          data.some((card) => card.unit.id === id),
        );
        setOpenIds(open);
        setCards(data);
        await Promise.all(
          open.map((id) => {
            const card = data.find((item) => item.unit.id === id)!;
            return earlierResults(card) > 0
              ? load(card, false, Math.max(saved.loaded[id] ?? 0, pageSize))
              : null;
          }),
        );
        // Back from a report: the row it was opened from (F3).
        if (saved.last)
          setFocusTarget({
            selector: `.hv-cards a[data-diagnosis-id="${CSS.escape(saved.last)}"]`,
            scroll: true,
            returned: true,
          });
      } else setCards(data);
    } catch (error) {
      if (!authRedirect(error, router.push)) {
        setFailHint(retryHint());
        setFailed(true);
      }
    }
  }, [load, router]);

  useEffect(() => {
    if (!focusTarget) return;
    const node = rootRef.current?.querySelector<HTMLElement>(
      focusTarget.selector,
    );
    if (!node) return;
    if (focusTarget.scroll) node.scrollIntoView?.({ block: "center" });
    node.focus({ preventScroll: focusTarget.scroll });
    setFocusTarget(null);
    if (!focusTarget.returned) return;
    // Re-critique F9: a mouse user sees no focus ring, so the row is tinted
    // for a moment. Reduced motion: the tint holds still, then goes.
    const reduced = window.matchMedia?.(
      "(prefers-reduced-motion: reduce)",
    ).matches;
    node.setAttribute("data-returned", reduced ? "still" : "fade");
    returnedTimer.current = window.setTimeout(
      () => node.removeAttribute("data-returned"),
      reduced ? returnedReducedMs : returnedMs,
    );
  }, [focusTarget, cards, earlier]);
  useEffect(() => () => window.clearTimeout(returnedTimer.current), []);

  useEffect(() => {
    const timer = window.setTimeout(() => void fetchCards(), 0);
    return () => window.clearTimeout(timer);
  }, [fetchCards]);

  // Remember the view in this tab whenever it changes.
  useEffect(() => {
    if (!cards) return;
    writeSaved({
      grade,
      open: openIds,
      loaded: Object.fromEntries(
        Object.entries(earlier).map(([id, value]) => [id, value.items.length]),
      ),
      last: lastRef.current,
      stoppedOpen,
    });
  }, [cards, grade, openIds, earlier, stoppedOpen]);

  // A failed retry keeps focus on "다시 시도" (the first failure only
  // announces itself, role="alert").
  useEffect(() => {
    if (failed && retried.current) errorRetryRef.current?.focus();
  }, [failed]);

  /** After loading: the first new row, or "다시 시도" when it failed (F11). */
  function focusAfter(card: HistoryUnitSummary, added: HistoryItem[] | null) {
    if (added === null)
      setFocusTarget({
        selector: `#history-earlier-${card.unit.id} .hv-earlier-foot button`,
        scroll: false,
      });
    else if (added.length)
      setFocusTarget({
        selector: `#history-earlier-${card.unit.id} a[data-diagnosis-id="${CSS.escape(added[0].id)}"]`,
        scroll: false,
      });
  }

  async function toggle(card: HistoryUnitSummary) {
    const id = card.unit.id;
    const opening = !openIds.includes(id);
    setOpenIds((current) =>
      opening ? [...current, id] : current.filter((item) => item !== id),
    );
    const state = earlierRef.current[id];
    if (!opening || state?.loaded || state?.loading) return;
    if (earlierResults(card) === 0) {
      patch(id, { loaded: true });
      return;
    }
    const added = await load(card, false);
    if (added) setAnnounce(`지난 시도 ${added.length}개를 불러왔어요`);
    focusAfter(card, added);
  }
  async function more(card: HistoryUnitSummary) {
    const added = await load(card, true);
    if (added) setAnnounce(`${added.length}개 더 불러왔어요`);
    focusAfter(card, added);
  }
  async function retry(card: HistoryUnitSummary) {
    const state = earlierRef.current[card.unit.id];
    const added = await load(card, !!state?.loaded);
    if (added)
      setAnnounce(
        state?.loaded
          ? `${added.length}개 더 불러왔어요`
          : `지난 시도 ${added.length}개를 불러왔어요`,
      );
    focusAfter(card, added);
  }
  function opened(item: HistoryItem) {
    const { id } = item;
    lastRef.current = id;
    // A finished one's "← 지난 기록" goes back here (re-critique F5).
    if (isFinished(item)) markOpenedFromHistory(id);
    writeSaved({
      grade,
      open: openIds,
      loaded: Object.fromEntries(
        Object.entries(earlierRef.current).map(([key, value]) => [
          key,
          value.items.length,
        ]),
      ),
      last: id,
      stoppedOpen,
    });
  }
  function chooseGrade(value: GradeFilter) {
    lastRef.current = null;
    setGrade(value);
  }

  const publishers = cards
    ? [...new Set(cards.map((card) => card.unit.publisher))]
    : [];
  return (
    <div className="history-view" ref={rootRef}>
      <HistoryHead publishers={cards?.length ? publishers : undefined} />
      {!cards && !failed && (
        <StatusScreen
          mood="waiting"
          title="지난 기록을 불러오고 있어요."
          live
          compact
        />
      )}
      {failed && (
        <div className="hv-error" role="alert">
          <StatusScreen
            mood="thinking"
            title="지난 기록을 불러오지 못했어요"
            description={failHint}
            compact
            actions={
              <Button
                label="다시 시도"
                variant="primary"
                size="lg"
                ref={errorRetryRef}
                onClick={() => {
                  retried.current = true;
                  void fetchCards();
                }}
              />
            }
          />
        </div>
      )}
      {cards?.length === 0 && (
        <StatusScreen
          mood="waving"
          title="아직 진단 기록이 없어요"
          description="단원을 하나 골라 첫 진단을 해 보세요. 끝나면 결과가 여기에 쌓여요."
          actions={
            <Button
              label="단원 고르기"
              icon={<ArrowIcon />}
              href="/"
              variant="primary"
              size="lg"
            />
          }
        />
      )}
      {cards && cards.length > 0 && (
        <HistoryCards
          cards={cards}
          grade={grade}
          onGrade={chooseGrade}
          openIds={openIds}
          earlier={earlier}
          onToggle={(card) => void toggle(card)}
          onMore={(card) => void more(card)}
          onRetry={(card) => void retry(card)}
          onOpen={opened}
          noResultOpen={stoppedOpen}
          onNoResultToggle={() => setStoppedOpen((value) => !value)}
        />
      )}
      <p className="visually-hidden" role="status" aria-live="polite">
        {announce}
      </p>
    </div>
  );
}
