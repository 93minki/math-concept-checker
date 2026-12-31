"use client";
import Link from "next/link";
import {
  useEffect,
  useRef,
  useState,
  type FocusEvent,
  type ReactNode,
  type Ref,
} from "react";
import { MathText } from "@/components/math-text";
import { formatWhen } from "@/lib/history-format";
import {
  byResolvedDesc,
  isFresh,
  isPending,
  isStoppedWithoutResult,
  positionLabel,
  reportHref,
  spokenMath,
  statusSentences,
} from "@/lib/report-format";
import {
  reportKinds,
  reportStatuses,
  type ReportStatus,
  type StudentReport,
} from "@/lib/reports-api";
import "../history/history.css";
import "./reports.css";

/**
 * "내 신고" (F-12, plan #60, mockup experiments/reports-mockups/list.html):
 * the reports waiting to be handled and the handled ones, each group with
 * what its statuses mean said once (re-critique F5), one card each. The
 * card is one link to the question in its diagnosis (stretched link); only
 * "더 보기" sits above it. `reports.tsx` owns loading, the "새 결과" visit
 * time and coming back; e2e renders this as is.
 */

function Icon({ children, size = 18 }: { children: ReactNode; size?: number }) {
  return (
    <svg
      aria-hidden="true"
      focusable="false"
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      {children}
    </svg>
  );
}

/**
 * Each status has its own colour and its own shape (user 2026-12-31: the
 * statuses must be told apart), never the understanding stages' green,
 * orange and red: 접수 = grey dashed ring with a clock, 처리 중 = blue ring
 * with a pencil, 수정함 = filled purple with a check, 문제 없음 = a quiet
 * grey ring with a check (re-critique F8: lighter than 수정함). The word is
 * always there too.
 */
export function StatusMark({ status }: { status: ReportStatus }) {
  if (status === "received")
    return (
      <Icon>
        <circle cx="12" cy="12" r="7.5" />
        <path d="M12 8v4l2.5 2" />
      </Icon>
    );
  if (status === "in_review")
    return (
      <Icon>
        <path d="M4 20h4L18.5 9.5l-4-4L4 16z" />
        <path d="m13 7 4 4" />
      </Icon>
    );
  return (
    <Icon size={status === "fixed" ? 20 : 18}>
      <path d="m5 12.5 4.5 4.5L19 7.5" />
    </Icon>
  );
}

const Chevron = () => (
  <span className="rv-chev" aria-hidden="true">
    <Icon>
      <path d="m9 6 6 6-6 6" />
    </Icon>
  </span>
);

export const reportsSubtitle =
  "신고는 접수 → 처리 중 → 결과(수정함 또는 문제 없음) 순서로 처리돼요. 결과가 나오면 여기에 보여요.";

export function ReportsHead({
  headingRef,
}: {
  headingRef?: Ref<HTMLHeadingElement>;
}) {
  return (
    <div className="hv-head">
      <h1 tabIndex={-1} ref={headingRef}>
        내 신고
      </h1>
      <p>{reportsSubtitle}</p>
    </div>
  );
}

/** Long words fold to two lines with "더 보기" (F10). */
const isLong = (text: string) => text.length > 60 || text.includes("\n");
/** Handled reports shown before "처리된 신고 N개 더 보기" (F6, 근거 없음). */
export const doneFirst = 5;

const unitLabel = (report: StudentReport) =>
  report.unit
    ? `${report.unit.grade} · ${report.unit.number}. ${report.unit.name}`
    : null;
const placeLabel = (report: StudentReport) =>
  report.stage !== null && report.position !== null
    ? positionLabel(report.stage, report.position)
    : null;

function Where({ report }: { report: StudentReport }) {
  const unit = unitLabel(report);
  const place = placeLabel(report);
  if (!unit && !place)
    return <span className="rv-where">진단 기록이 없는 문제</span>;
  return (
    <span className="rv-where">
      {unit}
      {unit && place && " · "}
      {place && <span className="nw">{place}</span>}
    </span>
  );
}

/** "문제 없음" on a finished diagnosis: what the student can do (F9). */
export const noIssueNext = "문제와 해설 다시 보기";
export const stoppedNote = "중단된 진단이라 문제를 다시 볼 수 없어요";
const nextAction = (report: StudentReport) =>
  report.status === "no_issue" && report.diagnosis?.finished
    ? noIssueNext
    : null;

/**
 * The link's name (re-critique F12): the status word first (it is the
 * first visible word too), then where, then the problem's opening with its
 * formulas as plain text (the KaTeX output left them out).
 */
export function cardName(report: StudentReport, fresh: boolean) {
  const where = [unitLabel(report), placeLabel(report)].filter(Boolean);
  return [
    reportStatuses[report.status],
    fresh ? "새 결과" : null,
    where.length ? where.join(", ") : "진단 기록이 없는 문제",
    report.body_excerpt ? `문제: ${spokenMath(report.body_excerpt)}` : null,
    nextAction(report),
  ]
    .filter(Boolean)
    .join(", ");
}

/**
 * Re-critique F19: on a phone a long card's link ends above the card's
 * own bottom edge, so focus scrolled the ring under the tab bar. A card
 * that fits on screen is scrolled fully into view (scroll-padding keeps it
 * above the tab bar).
 */
function keepCardInView(event: FocusEvent<HTMLAnchorElement>) {
  const link = event.currentTarget;
  if (!link.matches(":focus-visible")) return;
  const card = link.closest<HTMLElement>(".rv-card");
  if (card && card.offsetHeight < window.innerHeight * 0.8)
    card.scrollIntoView?.({ block: "nearest" });
}

export function ReportCard({
  report,
  fresh,
  expanded,
  onToggle,
  onOpen,
}: {
  report: StudentReport;
  fresh: boolean;
  expanded: boolean;
  onToggle?: () => void;
  onOpen?: (report: StudentReport) => void;
}) {
  const href = reportHref(report);
  const stopped = isStoppedWithoutResult(report);
  const next = nextAction(report);
  const descId = `report-desc-${report.id}`;
  const long = isLong(report.description);
  const head = (
    <>
      <span className="rv-dot" aria-hidden="true">
        <StatusMark status={report.status} />
      </span>
      <span className="rv-text">
        <span className="rv-status">
          <span className="rv-tag">{reportStatuses[report.status]}</span>
          {fresh && <span className="rv-new">새 결과</span>}
        </span>
        <Where report={report} />
      </span>
      {report.body_excerpt && (
        <span className="rv-body">
          <span className="visually-hidden">문제: </span>
          <span className="rv-clamp">
            <MathText text={report.body_excerpt} />
          </span>
        </span>
      )}
      {stopped && <span className="rv-note">{stoppedNote}</span>}
      {href && next && <span className="rv-next">{next}</span>}
    </>
  );
  return (
    <li
      className="rv-card"
      data-status={report.status}
      data-report-id={report.id}
      data-fresh={fresh || undefined}
    >
      {href ? (
        <Link
          className="rv-link"
          href={href}
          aria-label={cardName(report, fresh)}
          onClick={() => onOpen?.(report)}
          onFocus={keepCardInView}
        >
          {head}
        </Link>
      ) : (
        <div className="rv-link">{head}</div>
      )}
      {href && <Chevron />}
      <div className="rv-foot">
        {/* User 2026-12-31: "내가 쓴 신고 내역", the time top right, the kind
            as a tag and my words on their own below it. */}
        <div className="rv-foot-head">
          <p className="rv-foot-title">내가 쓴 신고 내역</p>
          <p className="rv-dates">
            <span className="rv-dates-line">
              <span className="nw first">
                <time dateTime={report.created_at}>
                  {formatWhen(report.created_at)}
                </time>{" "}
                신고
              </span>
              {report.resolved_at && !isPending(report) && (
                <span className="nw">
                  <span className="sep">·</span>
                  <time dateTime={report.resolved_at}>
                    {formatWhen(report.resolved_at)}
                  </time>{" "}
                  처리
                </span>
              )}
            </span>
          </p>
        </div>
        <p className="rv-kind-line">
          <span className="visually-hidden">신고 유형: </span>
          <span className="rv-kind-tag">{reportKinds[report.kind]}</span>
        </p>
        {report.description && (
          <div className="rv-desc">
            <p
              id={descId}
              data-clamped={long && !expanded ? "true" : undefined}
            >
              <span className="visually-hidden">내 설명: </span>
              {report.description}
            </p>
            {long && (
              <button
                type="button"
                className="rv-more"
                aria-expanded={expanded}
                aria-controls={descId}
                onClick={onToggle}
              >
                {expanded ? "접기" : "더 보기"}
                <Icon size={16}>
                  <path d="m6 9 6 6 6-6" />
                </Icon>
              </button>
            )}
          </div>
        )}
      </div>
    </li>
  );
}

/** What each status in a group means, once above its cards (F5). */
function Legend({ statuses }: { statuses: ReportStatus[] }) {
  return (
    <ul className="rv-legend">
      {statuses.map((status) => (
        <li key={status} className="rv-legend-item" data-status={status}>
          <span className="rv-tag">{reportStatuses[status]}</span>
          <span className="rv-legend-text">{statusSentences[status]}</span>
        </li>
      ))}
    </ul>
  );
}
const present = (reports: StudentReport[], order: ReportStatus[]) =>
  order.filter((status) => reports.some((report) => report.status === status));

/** A group's count by its title (F16); read as one word, "2개". */
function Count({ n }: { n: number }) {
  return (
    <>
      <span className="rv-count" aria-hidden="true">
        {n}
      </span>
      <span className="visually-hidden">{n}개</span>
    </>
  );
}

/** What "내 신고" remembers in this tab (re-critique F3). */
export type ListState = { open: string[]; doneShown: number };

const cardLink = (root: ParentNode | null | undefined, id: string) =>
  root?.querySelector<HTMLElement>(
    `.rv-card[data-report-id="${CSS.escape(id)}"] a.rv-link`,
  ) ?? null;

export function ReportsList({
  reports,
  seenAt,
  now,
  initial,
  onChange,
  onOpen,
}: {
  reports: StudentReport[];
  /** The previous visit on this device (null: the last 7 days count). */
  seenAt: string | null;
  now?: Date;
  /** The open "더 보기" and shown handled reports to start with (F3). */
  initial?: ListState;
  onChange?: (state: ListState) => void;
  onOpen?: (report: StudentReport) => void;
}) {
  const [open, setOpen] = useState<string[]>(initial?.open ?? []);
  const [doneShown, setDoneShown] = useState(
    Math.max(initial?.doneShown ?? doneFirst, doneFirst),
  );
  const [announce, setAnnounce] = useState("");
  /** The card to focus once "더 보기" has shown it (F6). */
  const focusNext = useRef<string | null>(null);
  const rootRef = useRef<HTMLDivElement>(null);
  const waiting = reports.filter(isPending);
  // F7: the latest handled first, so a new result is at the top.
  const done = reports
    .filter((report) => !isPending(report))
    .sort(byResolvedDesc);
  const fresh = new Set(
    done
      .filter((report) => isFresh(report, seenAt, now))
      .map((report) => report.id),
  );
  const shownDone = done.slice(0, doneShown);
  const hidden = done.length - shownDone.length;
  const onChangeRef = useRef(onChange);
  useEffect(() => {
    onChangeRef.current = onChange;
  });
  useEffect(() => {
    onChangeRef.current?.({ open, doneShown });
  }, [open, doneShown]);
  function focusCard(id: string) {
    const link = cardLink(rootRef.current, id);
    if (!link) return;
    link.closest(".rv-card")?.scrollIntoView?.({ block: "center" });
    link.focus({ preventScroll: true });
  }
  useEffect(() => {
    if (!focusNext.current) return;
    const id = focusNext.current;
    focusNext.current = null;
    focusCard(id);
  }, [doneShown]);

  const card = (report: StudentReport) => (
    <ReportCard
      key={report.id}
      report={report}
      fresh={fresh.has(report.id)}
      expanded={open.includes(report.id)}
      onOpen={onOpen}
      onToggle={() =>
        setOpen((current) =>
          current.includes(report.id)
            ? current.filter((id) => id !== report.id)
            : [...current, report.id],
        )
      }
    />
  );
  const firstFresh = done.find((report) => fresh.has(report.id));
  function showMore() {
    const first = done[doneShown];
    setDoneShown(done.length);
    setAnnounce(`처리된 신고 ${hidden}개를 더 보여요`);
    if (first) focusNext.current = first.id;
  }
  return (
    <div className="rv-list" ref={rootRef}>
      {/* F16: only the new results, as a way to them; the counts sit by
          each group's title. */}
      {firstFresh && (
        <p className="rv-summary">
          <button
            type="button"
            className="rv-jump"
            onClick={() => focusCard(firstFresh.id)}
          >
            새 결과 <strong>{fresh.size}개</strong> 보기
            <Icon size={16}>
              <path d="M12 5v14" />
              <path d="m6 13 6 6 6-6" />
            </Icon>
          </button>
        </p>
      )}
      {waiting.length > 0 && (
        <section aria-labelledby="reports-waiting" className="rv-group">
          <h2 id="reports-waiting">
            처리 기다리는 신고 <Count n={waiting.length} />
          </h2>
          <Legend statuses={present(waiting, ["received", "in_review"])} />
          <ul className="rv-cards">{waiting.map(card)}</ul>
        </section>
      )}
      {done.length > 0 && (
        <section aria-labelledby="reports-done" className="rv-group">
          <h2 id="reports-done">
            처리된 신고 <Count n={done.length} />
          </h2>
          <Legend statuses={present(done, ["fixed", "no_issue"])} />
          <ul className="rv-cards">{shownDone.map(card)}</ul>
          {hidden > 0 && (
            <div className="rv-done-more">
              <button type="button" className="rv-show-more" onClick={showMore}>
                처리된 신고 {hidden}개 더 보기
                <Icon size={16}>
                  <path d="m6 9 6 6 6-6" />
                </Icon>
              </button>
            </div>
          )}
        </section>
      )}
      <p className="visually-hidden" role="status" aria-live="polite">
        {announce}
      </p>
    </div>
  );
}
