"use client";
import Link from "next/link";
import {
  useEffect,
  useId,
  useRef,
  useState,
  type FormEvent,
  type ReactNode,
} from "react";
import { Button } from "@astryxdesign/core/Button";
import { Dialog, DialogHeader } from "@astryxdesign/core/Dialog";
import { Layout, LayoutContent, LayoutFooter } from "@astryxdesign/core/Layout";
import { ApiError } from "@/lib/diagnosis-api";
import { formatWhen } from "@/lib/history-format";
import { positionLabel } from "@/lib/report-format";
import { ReportKindOptions } from "./report-kind-options";
import {
  reportQuestion,
  reportStatuses,
  type OpenReport,
  type ReportKind,
} from "@/lib/reports-api";

/**
 * The question error report (F-12, plan #60, mockup
 * experiments/reports-mockups/dialog.html): a small entry button and one
 * dialog per page. A question already reported (an open report) says so
 * before anything is typed (F8); after sending the dialog stays open with
 * a link to "내 신고" (F9).
 */

const maxLength = 500;

function Icon({ children, size = 16 }: { children: ReactNode; size?: number }) {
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
export function FlagIcon({ size = 20 }: { size?: number }) {
  return (
    <Icon size={size}>
      <path d="M5 21V4m0 1c6-4 9 4 15 0v10c-6 4-9-4-15 0" />
    </Icon>
  );
}
/** The flag with a check under it: this question is already reported. */
function ReportedIcon() {
  return (
    <Icon>
      <path d="M5 21V4m0 1c6-4 9 4 15 0v4" />
      <path d="m13 17 2.5 2.5L21 14" />
    </Icon>
  );
}
const ArrowIcon = () => (
  <Icon>
    <path d="M5 12h14" />
    <path d="m13 6 6 6-6 6" />
  </Icon>
);

/**
 * The entry button (F11): Astryx ghost, 44px high, 14px label. With an
 * open report it reads "신고함" (words and icon, not only colour); its
 * name still starts the same way for the dialog it opens.
 */
export function ReportButton({
  reported,
  onClick,
}: {
  reported: boolean;
  onClick: () => void;
}) {
  return (
    <Button
      className="report-entry"
      label={reported ? "신고함" : "오류 신고"}
      aria-label={reported ? "신고함, 오류 신고 보기" : undefined}
      aria-haspopup="dialog"
      data-reported={reported || undefined}
      variant="ghost"
      size="md"
      icon={reported ? <ReportedIcon /> : <FlagIcon size={16} />}
      onClick={onClick}
    />
  );
}

export type ReportTarget = {
  itemId: number;
  stage: number;
  position: number;
  openReport: OpenReport | null;
};
export type ReportPlace = "solve" | "result";

function Intro({ place }: { place: ReportPlace }) {
  return (
    <p className="report-intro">
      <strong>문제 자체의 오류</strong>를 알려 주세요. 글·보기·정답·그림이
      틀렸거나 배우지 않은 내용이 나온 경우예요.
      {place === "result" && " 채점 결과에 대한 질문은 받지 않아요."}
    </p>
  );
}

function MyReportsLink() {
  // Same tab (plan #60): answers are saved as they are given.
  return (
    <Link className="report-link" href="/reports">
      내 신고 보기
      <ArrowIcon />
    </Link>
  );
}

/**
 * The one report dialog of a page (F16). `target` is the question it is
 * about; `onReported` lets the page mark the button "신고함" afterwards.
 */
export function ReportDialog({
  target,
  place,
  isOpen,
  onClose,
  onReported,
}: {
  target: ReportTarget | null;
  place: ReportPlace;
  isOpen: boolean;
  onClose: () => void;
  onReported: (itemId: number, report: OpenReport) => void;
}) {
  const id = useId();
  const [kind, setKind] = useState<ReportKind | "">("");
  const [description, setDescription] = useState("");
  const [failed, setFailed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [view, setView] = useState<"form" | "already" | "done">("form");
  const [already, setAlready] = useState<OpenReport | null>(null);
  const opened = useRef<number | null>(null);
  // Each opening starts fresh: the form, or the notice when the question
  // already has an open report.
  useEffect(() => {
    if (!isOpen || !target) {
      opened.current = null;
      return;
    }
    if (opened.current === target.itemId) return;
    opened.current = target.itemId;
    setKind("");
    setDescription("");
    setFailed(false);
    setAlready(target.openReport);
    setView(target.openReport ? "already" : "form");
  }, [isOpen, target]);
  function close() {
    if (busy) return;
    onClose();
  }
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!target || !kind || busy) return;
    setBusy(true);
    setFailed(false);
    try {
      const sent = await reportQuestion(target.itemId, kind, description);
      onReported(target.itemId, {
        status: sent?.status ?? "received",
        created_at: sent?.created_at ?? new Date().toISOString(),
      });
      setView("done");
    } catch (e) {
      if (e instanceof ApiError && e.status === 409) {
        // Reported meanwhile (another tab): the same neutral notice.
        setAlready(null);
        setView("already");
      } else setFailed(true);
    } finally {
      setBusy(false);
    }
  }
  const formId = `report-form-${id}`;
  const descriptionId = `report-description-${id}`;
  const privacyId = `report-privacy-${id}`;
  const counterId = `report-counter-${id}`;
  const whyId = `report-why-${id}`;
  return (
    <Dialog
      isOpen={isOpen && !!target}
      onOpenChange={(value) => {
        if (!value) close();
      }}
      purpose="form"
      width={520}
      maxHeight="85dvh"
      className="report-dialog"
    >
      <Layout
        header={
          <DialogHeader
            title="문제 오류 신고"
            subtitle={
              target ? positionLabel(target.stage, target.position) : undefined
            }
          />
        }
        content={
          <LayoutContent>
            {view === "form" && (
              <form
                id={formId}
                onSubmit={submit}
                className="report-form"
                noValidate
              >
                <Intro place={place} />
                <ReportKindOptions
                  itemId={target?.itemId ?? 0}
                  kind={kind}
                  onChange={setKind}
                />
                <div className="report-field">
                  <label htmlFor={descriptionId}>
                    설명 <small>(선택)</small>
                  </label>
                  {/* F19: the privacy note sits above the box, so a full
                      500 characters never pushes it out of view. */}
                  <div className="report-hint-row">
                    <p className="report-hint" id={privacyId}>
                      <Icon>
                        <rect x="5" y="11" width="14" height="9" rx="2" />
                        <path d="M8 11V8a4 4 0 0 1 8 0v3" />
                      </Icon>
                      이름·연락처 같은 개인정보는 쓰지 마세요
                    </p>
                    <p className="report-counter" id={counterId}>
                      {maxLength - description.length}자 남음
                    </p>
                  </div>
                  <textarea
                    id={descriptionId}
                    maxLength={maxLength}
                    value={description}
                    aria-describedby={`${privacyId} ${counterId}`}
                    onChange={(e) => setDescription(e.target.value)}
                  />
                </div>
                {failed && (
                  <p role="alert" className="report-error">
                    신고하지 못했어요. 잠시 뒤 다시 보내 주세요.
                  </p>
                )}
              </form>
            )}
            {view === "already" && (
              <div className="report-body">
                <div className="report-note" role="status">
                  <Icon size={22}>
                    <circle cx="12" cy="12" r="9" />
                    <path d="M12 11v5" />
                    <path d="M12 7.5v.5" />
                  </Icon>
                  <h3>이미 신고한 문제예요</h3>
                  <p>처리 상태는 내 신고에서 볼 수 있어요.</p>
                  {already && (
                    <p className="report-note-state">
                      지금 상태:{" "}
                      <strong>{reportStatuses[already.status]}</strong>
                      {formatWhen(already.created_at) &&
                        ` · ${formatWhen(already.created_at)} 신고`}
                    </p>
                  )}
                </div>
                <MyReportsLink />
              </div>
            )}
            {view === "done" && (
              <div className="report-body">
                <div className="report-note report-done" role="status">
                  <Icon size={22}>
                    <circle cx="12" cy="12" r="9" />
                    <path d="m8 12 3 3 5-6" />
                  </Icon>
                  <h3>신고가 접수됐어요</h3>
                  <p>처리되면 ‘내 신고’에서 결과를 볼 수 있어요.</p>
                </div>
                <MyReportsLink />
              </div>
            )}
          </LayoutContent>
        }
        footer={
          <LayoutFooter>
            <div className="report-footer">
              {view === "form" && !kind && (
                <p className="report-why" id={whyId}>
                  유형을 먼저 골라 주세요
                </p>
              )}
              <div className="report-buttons">
                <Button
                  label={view === "form" ? "취소" : "닫기"}
                  variant="secondary"
                  onClick={close}
                  isDisabled={busy}
                />
                {view === "form" && (
                  <Button
                    label="보내기"
                    variant="primary"
                    type="submit"
                    form={formId}
                    aria-describedby={kind ? undefined : whyId}
                    isDisabled={!kind || busy}
                    isLoading={busy}
                  />
                )}
              </div>
            </div>
          </LayoutFooter>
        }
      />
    </Dialog>
  );
}

/**
 * A page's report state: which question the one dialog is about and the
 * open reports sent from this page (so the button reads "신고함" at once).
 */
export function useReportDialog() {
  const [target, setTarget] = useState<ReportTarget | null>(null);
  const [isOpen, setOpen] = useState(false);
  const [sent, setSent] = useState<Record<number, OpenReport>>({});
  return {
    openFor(next: ReportTarget) {
      setTarget({ ...next, openReport: sent[next.itemId] ?? next.openReport });
      setOpen(true);
    },
    reportOf: (itemId: number, fromServer: OpenReport | null | undefined) =>
      sent[itemId] ?? fromServer ?? null,
    dialog: {
      target,
      isOpen,
      onClose: () => setOpen(false),
      onReported: (itemId: number, report: OpenReport) =>
        setSent((current) => ({ ...current, [itemId]: report })),
    },
  };
}
