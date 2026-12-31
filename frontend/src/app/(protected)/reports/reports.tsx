"use client";
import { Button } from "@astryxdesign/core/Button";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState, type Ref } from "react";
import StatusScreen from "@/components/status-screen";
import { authRedirect } from "@/lib/diagnosis-api";
import { retryHint } from "@/lib/history-format";
import { readSeenAt, writeSeenAt } from "@/lib/report-format";
import { getMyReports, type StudentReport } from "@/lib/reports-api";
import { ArrowIcon } from "../learning-map";
import { ReportsHead, ReportsList } from "./reports-view";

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
  const retried = useRef(false);
  const retryRef = useRef<HTMLButtonElement>(null);
  const stored = useRef(false);

  const load = useCallback(async () => {
    setFailed(false);
    setReports(null);
    try {
      const rows = await getMyReports();
      setReports(rows);
      // "새 결과" compares with the last visit on this device; this visit
      // is stored once the list is shown (plan #60).
      if (!stored.current) {
        stored.current = true;
        setSeenAt(readSeenAt());
        writeSeenAt(new Date().toISOString());
      }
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

  return (
    <div className="history-view rv">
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
        <ReportsList reports={reports} seenAt={seenAt} />
      )}
    </div>
  );
}
