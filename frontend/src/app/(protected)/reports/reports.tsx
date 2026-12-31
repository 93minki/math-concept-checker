"use client";
import { Button } from "@astryxdesign/core/Button";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState, type Ref } from "react";
import StatusScreen from "@/components/status-screen";
import { authRedirect } from "@/lib/diagnosis-api";
import { retryHint } from "@/lib/history-format";
import { markOpenedFromReports } from "@/lib/history-return";
import { readSeenAt, writeSeenAt } from "@/lib/report-format";
import { getMyReports, type StudentReport } from "@/lib/reports-api";
import { ArrowIcon } from "../learning-map";
import { ReportsHead, ReportsList, type ListState } from "./reports-view";

/**
 * What the page remembers in this tab (re-critique F3, like 지난 기록):
 * the open "더 보기", the handled reports shown, the card opened last and
 * where the page was, and the visit time "새 결과" compared with, so the
 * list comes back as it was.
 */
type Saved = ListState & {
  last: string | null;
  scrollY: number;
  seenAt: string | null;
};
export const reportsStorageKey = "reports-view";
/** How long the card a question was opened from stays tinted. */
export const returnedMs = 2000;
export const returnedReducedMs = 3000;

function readSaved(): Saved | null {
  try {
    const raw = sessionStorage.getItem(reportsStorageKey);
    if (!raw) return null;
    const value = JSON.parse(raw) as Partial<Saved>;
    return {
      open: Array.isArray(value.open)
        ? value.open.filter((id) => typeof id === "string")
        : [],
      doneShown: typeof value.doneShown === "number" ? value.doneShown : 0,
      last: typeof value.last === "string" ? value.last : null,
      scrollY: typeof value.scrollY === "number" ? value.scrollY : 0,
      seenAt:
        typeof value.seenAt === "string" &&
        !Number.isNaN(Date.parse(value.seenAt))
          ? value.seenAt
          : null,
    };
  } catch {
    return null;
  }
}
function writeSaved(value: Saved) {
  try {
    sessionStorage.setItem(reportsStorageKey, JSON.stringify(value));
  } catch {
    // Storage can be blocked; the page works without it.
  }
}

function RetryIcon() {
  return (
    <svg
      aria-hidden="true"
      focusable="false"
      width="20"
      height="20"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d="M19.5 12a7.5 7.5 0 1 1-2.2-5.3" />
      <path d="M19.5 4v4h-4" />
    </svg>
  );
}

export function ReportsEmpty() {
  return (
    <StatusScreen
      mood="waving"
      title="아직 신고한 문제가 없어요"
      description="문제를 풀다가 글·보기·정답·그림이 이상하면 문제 옆 ‘오류 신고’로 알려 주세요."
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
  );
}

export function ReportsFailed({
  hint,
  onRetry,
  retryRef,
}: {
  hint: string;
  onRetry?: () => void;
  retryRef?: Ref<HTMLButtonElement>;
}) {
  return (
    <div className="rv-error" role="alert">
      <StatusScreen
        mood="thinking"
        title="신고 목록을 불러오지 못했어요"
        description={hint}
        compact
        actions={
          <Button
            label="다시 시도"
            icon={<RetryIcon />}
            variant="primary"
            size="lg"
            ref={retryRef}
            onClick={onRetry}
          />
        }
      />
    </div>
  );
}

export default function Reports() {
  const router = useRouter();
  const [reports, setReports] = useState<StudentReport[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [hint, setHint] = useState("");
  /** The previous visit, read once before this one is stored. */
  const [seenAt, setSeenAt] = useState<string | null>(null);
  const [initial, setInitial] = useState<ListState | undefined>(undefined);
  const retried = useRef(false);
  const retryRef = useRef<HTMLButtonElement>(null);
  const rootRef = useRef<HTMLDivElement>(null);
  const stored = useRef(false);
  const saved = useRef<Saved>({
    open: [],
    doneShown: 0,
    last: null,
    scrollY: 0,
    seenAt: null,
  });
  /** Back from a question: where to put the page and focus (F3). */
  const restoreTo = useRef<Saved | null>(null);
  const returnedTimer = useRef<number | undefined>(undefined);

  const load = useCallback(async () => {
    setFailed(false);
    setReports(null);
    try {
      const rows = await getMyReports();
      // "새 결과" compares with the last visit on this device; this visit
      // is stored once the list is shown (plan #60). Back in this tab, the
      // list keeps the time it compared with (F3).
      if (!stored.current) {
        stored.current = true;
        const before = readSaved();
        const since = before ? before.seenAt : readSeenAt();
        saved.current = before ?? { ...saved.current, seenAt: since };
        saved.current.seenAt = since;
        setSeenAt(since);
        setInitial(
          before
            ? { open: before.open, doneShown: before.doneShown }
            : undefined,
        );
        writeSeenAt(new Date().toISOString());
        if (before?.last) restoreTo.current = before;
      }
      setReports(rows);
    } catch (error) {
      if (!authRedirect(error, router.push)) {
        setHint(retryHint());
        setFailed(true);
      }
    }
  }, [router]);
  useEffect(() => {
    const timer = window.setTimeout(() => void load(), 0);
    return () => window.clearTimeout(timer);
  }, [load]);
  useEffect(() => {
    if (failed && retried.current) retryRef.current?.focus();
  }, [failed]);
  // Back from a question (F3): the page where it was, focus on the card
  // it was opened from, tinted for a moment like 지난 기록's row.
  useEffect(() => {
    const target = restoreTo.current;
    if (!reports || !target?.last) return;
    restoreTo.current = null;
    const card = rootRef.current?.querySelector<HTMLElement>(
      `.rv-card[data-report-id="${CSS.escape(target.last)}"]`,
    );
    const link = card?.querySelector<HTMLElement>("a.rv-link");
    if (!card || !link) return;
    window.scrollTo(0, target.scrollY);
    const box = card.getBoundingClientRect();
    if (box.bottom < 0 || box.top > window.innerHeight)
      card.scrollIntoView?.({ block: "center" });
    link.focus({ preventScroll: true });
    const reduced = window.matchMedia?.(
      "(prefers-reduced-motion: reduce)",
    ).matches;
    card.setAttribute("data-returned", reduced ? "still" : "fade");
    returnedTimer.current = window.setTimeout(
      () => card.removeAttribute("data-returned"),
      reduced ? returnedReducedMs : returnedMs,
    );
  }, [reports]);
  useEffect(() => () => window.clearTimeout(returnedTimer.current), []);

  const remember = useCallback((state: ListState) => {
    saved.current = { ...saved.current, ...state };
    writeSaved(saved.current);
  }, []);
  const opened = useCallback((report: StudentReport) => {
    // Its "← 내 신고" goes back here and the menu says "내 신고" (F2).
    if (report.diagnosis) markOpenedFromReports(report.diagnosis.id);
    saved.current = {
      ...saved.current,
      last: report.id,
      scrollY: window.scrollY,
    };
    writeSaved(saved.current);
  }, []);

  return (
    <div className="history-view rv" ref={rootRef}>
      <ReportsHead />
      {!reports && !failed && (
        <StatusScreen
          mood="waiting"
          title="신고를 불러오고 있어요."
          live
          compact
        />
      )}
      {failed && (
        <ReportsFailed
          hint={hint}
          retryRef={retryRef}
          onRetry={() => {
            retried.current = true;
            void load();
          }}
        />
      )}
      {reports?.length === 0 && <ReportsEmpty />}
      {reports && reports.length > 0 && (
        <ReportsList
          reports={reports}
          seenAt={seenAt}
          initial={initial}
          onChange={remember}
          onOpen={opened}
        />
      )}
    </div>
  );
}
