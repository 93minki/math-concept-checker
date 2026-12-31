"use client";
import Link from "next/link";
import { useState, type ReactNode, type Ref } from "react";
import { MathText } from "@/components/math-text";
import { formatWhen } from "@/lib/history-format";
import {
  isFresh,
  isPending,
  positionLabel,
  reportHref,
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
 * a summary, then the reports waiting to be handled and the handled ones,
 * one card each. The card is one link to the question in its diagnosis
 * (stretched link); only "더 보기" sits above it. `page.tsx` owns loading
 * and the "새 결과" visit time; e2e renders this as is.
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
 * with a pencil, 수정함 = filled purple with a check, 문제 없음 = dark
 * slate ring with a check. The word is always there too.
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

function Where({ report }: { report: StudentReport }) {
  const unit = report.unit
    ? `${report.unit.grade} · ${report.unit.number}. ${report.unit.name}`
    : null;
  const place =
    report.stage !== null && report.position !== null
      ? positionLabel(report.stage, report.position)
      : null;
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

export function ReportCard({
  report,
  fresh,
  expanded,
  onToggle,
}: {
  report: StudentReport;
  fresh: boolean;
  expanded: boolean;
  onToggle?: () => void;
}) {
  const href = reportHref(report);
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
        <span className="rv-sentence">{statusSentences[report.status]}</span>
        <Where report={report} />
        {report.body_excerpt && (
          <span className="rv-body">
            <span className="visually-hidden">문제: </span>
            <span className="rv-clamp">
              <MathText text={report.body_excerpt} />
            </span>
          </span>
        )}
      </span>
    </>
  );
  return (
    <li className="rv-card" data-status={report.status}>
      {href ? (
        <Link className="rv-link" href={href}>
          {head}
        </Link>
      ) : (
        <div className="rv-link">{head}</div>
      )}
      {href && <Chevron />}
      <div className="rv-foot">
        <p className="rv-foot-title">내가 쓴 신고</p>
        <div className="rv-desc">
          <p id={descId} data-clamped={long && !expanded ? "true" : undefined}>
            <span className="rv-kind">{reportKinds[report.kind]}</span>
            {report.description && (
              <>
                <span className="sep"> · </span>
                <span className="visually-hidden">내 설명: </span>
                {report.description}
              </>
            )}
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
    </li>
  );
}

export function ReportsList({
  reports,
  seenAt,
  now,
}: {
  reports: StudentReport[];
  /** The previous visit on this device (null: the last 7 days count). */
  seenAt: string | null;
  now?: Date;
}) {
  const [open, setOpen] = useState<string[]>([]);
  const waiting = reports.filter(isPending);
  const done = reports.filter((report) => !isPending(report));
  const fresh = new Set(
    done
      .filter((report) => isFresh(report, seenAt, now))
      .map((report) => report.id),
  );
  const card = (report: StudentReport) => (
    <ReportCard
      key={report.id}
      report={report}
      fresh={fresh.has(report.id)}
      expanded={open.includes(report.id)}
      onToggle={() =>
        setOpen((current) =>
          current.includes(report.id)
            ? current.filter((id) => id !== report.id)
            : [...current, report.id],
        )
      }
    />
  );
  return (
    <>
      <p className="rv-summary">
        <span className="nw">
          처리 기다리는 신고 <strong>{waiting.length}개</strong>
        </span>
        <span className="sep">·</span>
        <span className="nw">
          처리된 신고 <strong>{done.length}개</strong>
        </span>
        {fresh.size > 0 && (
          <>
            <span className="sep">·</span>
            <span className="nw">
              새 결과 <strong>{fresh.size}개</strong>
            </span>
          </>
        )}
      </p>
      {waiting.length > 0 && (
        <section aria-labelledby="reports-waiting" className="rv-group">
          <h2 id="reports-waiting">처리 기다리는 신고</h2>
          <ul className="rv-cards">{waiting.map(card)}</ul>
        </section>
      )}
      {done.length > 0 && (
        <section aria-labelledby="reports-done" className="rv-group">
          <h2 id="reports-done">처리된 신고</h2>
          <ul className="rv-cards">{done.map(card)}</ul>
        </section>
      )}
    </>
  );
}
