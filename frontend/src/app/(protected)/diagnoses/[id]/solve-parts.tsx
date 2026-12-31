"use client";
import { Button } from "@astryxdesign/core/Button";
import { Dialog, DialogHeader } from "@astryxdesign/core/Dialog";
import { Layout, LayoutContent, LayoutFooter } from "@astryxdesign/core/Layout";
import NextLink from "next/link";
import { useId, type ReactNode, type Ref } from "react";
import { ChoiceNumber } from "@/components/choice-number";
import { Figure } from "@/components/figure";
import Mascot from "@/components/mascot";
import { ProblemText } from "@/components/problem-text";
import StatusScreen from "@/components/status-screen";
import {
  quotaMessage,
  type AnswerInput,
  type Item,
  type Quota,
} from "@/lib/diagnosis-api";
import { positionLabel, stageTitle } from "@/lib/report-format";
import { answeredText } from "./solve-header";
import {
  AlertIcon,
  AlertMarkIcon,
  ArrowIcon,
  BackIcon,
  CheckIcon,
  DownIcon,
  LockIcon,
  RetryIcon,
  TickIcon,
} from "./solve-icons";
import "./solve.css";

/**
 * Parts of the 풀이 화면 (F-06, plan #64, mockup experiments/solve-mockups/
 * solve.html). `diagnosis-view.tsx` owns the state, saving and submitting;
 * e2e renders these parts as they are.
 */

export type SaveState = "idle" | "saving" | "saved" | "error";
/** Why an answer did not save: no connection or the server. */
export type SaveFailure = "offline" | "server";
export type ChipState = "answered" | "empty" | "error";

/** "← 단원 선택으로" and friends: a 44px row with a drawn arrow (F27). */
export function BackLink({
  href,
  label,
  onClick,
}: {
  href: string;
  label: string;
  onClick?: (event: React.MouseEvent<HTMLAnchorElement>) => void;
}) {
  return (
    <NextLink className="sv-back" href={href} onClick={onClick}>
      <BackIcon />
      {label}
    </NextLink>
  );
}

/** The answer state words at the sheet's foot (a polite live region). */
export function SaveStatus({ state }: { state?: SaveState }) {
  return (
    <span
      className="sv-sheet-foot"
      role="status"
      aria-live="polite"
      aria-label="답안 저장 상태"
    >
      {state === "saved" && (
        <span className="sv-save" data-state="saved">
          <CheckIcon />
          저장됨
        </span>
      )}
      {state === "saving" && (
        <span className="sv-save" data-state="saving">
          저장 중…
        </span>
      )}
      {state === "error" && (
        <span className="sv-save" data-state="error">
          <AlertIcon />
          저장 안 됨
        </span>
      )}
    </span>
  );
}

/** The problem sheet: body, choices or the written answer, save state. */
export function QuestionSheet({
  item,
  answer,
  disabled = false,
  saveState,
  onChoose,
  onWrite,
}: {
  item: Item;
  answer: AnswerInput;
  disabled?: boolean;
  saveState?: SaveState;
  onChoose?: (choice: number) => void;
  onWrite?: (text: string) => void;
}) {
  const multiple = item.question_type === "multiple_choice";
  return (
    <div className="problem-sheet sv-sheet">
      <div className="question">
        <ProblemText text={item.body} />
        {item.figure && <Figure figure={item.figure} />}
      </div>
      {multiple && (
        <div className="choice-area">
          <fieldset
            className={
              item.choices.some((choice) => choice.figure)
                ? "choice-grid"
                : "stack"
            }
            disabled={disabled}
          >
            <legend className="visually-hidden">답을 골라요</legend>
            {item.choices.map((choice) => (
              <label key={choice.no} className="choice">
                <input
                  type="radio"
                  name={`item-${item.id}`}
                  checked={
                    "selected_choice" in answer &&
                    answer.selected_choice === choice.no
                  }
                  onChange={() => onChoose?.(choice.no)}
                />
                <ChoiceNumber number={choice.no} />
                <div className="choice-content">
                  <ProblemText text={choice.text} />
                  {choice.figure && <Figure figure={choice.figure} />}
                </div>
              </label>
            ))}
          </fieldset>
        </div>
      )}
      {multiple && <SaveStatus state={saveState} />}
      {!multiple && "written_text" in answer && (
        <div className="sv-answer">
          <label htmlFor="answer">풀이와 답</label>
          <textarea
            id="answer"
            maxLength={1000}
            value={answer.written_text}
            disabled={disabled}
            aria-describedby="answer-count"
            onChange={(event) => onWrite?.(event.target.value)}
          />
          <div className="sv-answer-foot">
            {/* Outside the live region, so typing is not read out. */}
            <span id="answer-count">{answer.written_text.length} / 1000자</span>
            <SaveStatus state={saveState} />
          </div>
        </div>
      )}
    </div>
  );
}

/** The answer of question N did not save (F5). */
export function SaveAlert({
  position,
  failure,
  busy = false,
  onRetry,
}: {
  position: number;
  failure: SaveFailure;
  busy?: boolean;
  onRetry?: () => void;
}) {
  return (
    <div className="sv-alert" role="alert">
      <AlertIcon />
      <p className="sv-alert-title">{position}번 답을 저장하지 못했어요.</p>
      <div className="sv-alert-body">
        <p>
          {failure === "offline"
            ? "인터넷 연결을 확인하고 다시 시도해 주세요."
            : "잠시 뒤 다시 시도해 주세요."}{" "}
          저장되기 전까지 번호 목록에 ‘저장 안 됨’이 남아요.
        </p>
        <Button
          label="다시 시도"
          variant="secondary"
          icon={<RetryIcon />}
          isDisabled={busy}
          onClick={onRetry}
        />
      </div>
    </div>
  );
}

/** Saving got 409 "Stage is not accepting answers" (F5). */
export function ClosedAlert({
  alertRef,
  busy = false,
  onReload,
}: {
  alertRef?: Ref<HTMLDivElement>;
  busy?: boolean;
  onReload?: () => void;
}) {
  return (
    <div
      className="sv-alert sv-alert-info"
      role="status"
      tabIndex={-1}
      ref={alertRef}
    >
      <LockIcon />
      <p className="sv-alert-title">이미 제출했거나 끝난 진단이에요.</p>
      <div className="sv-alert-body">
        <p>
          이 진단은 더 이상 답을 받지 않아요. 진단을 다시 불러와 지금 상태를
          확인해 주세요.
        </p>
        <Button
          label="진단 다시 불러오기"
          variant="primary"
          icon={<RetryIcon />}
          isLoading={busy}
          onClick={onReload}
        />
      </div>
    </div>
  );
}

/** An error placed right above the button it is about (F1, F4). */
export function InlineError({
  text,
  errorRef,
  id,
  autoFocus = false,
}: {
  text: string;
  errorRef?: Ref<HTMLParagraphElement>;
  id?: string;
  autoFocus?: boolean;
}) {
  return (
    <p
      className="sv-inline-err"
      role="alert"
      tabIndex={-1}
      id={id}
      ref={errorRef}
      {...(autoFocus ? { "data-autofocus": "" } : {})}
    >
      <AlertIcon />
      <span>{text}</span>
    </p>
  );
}

export const hintText = (item: Item, isLast: boolean) =>
  isLast
    ? item.question_type === "written"
      ? "답을 쓰면 제출할 수 있어요"
      : "답을 고르면 제출할 수 있어요"
    : item.question_type === "written"
      ? "답을 쓰면 다음 문제로 넘어갈 수 있어요"
      : "답을 고르면 다음 문제로 넘어갈 수 있어요";

/** 이전 · 다음(제출하기), the hint and stage 2's way out. */
export function SolveActions({
  isFirst,
  isLast,
  canGo,
  busy = false,
  hint,
  above,
  submitRef,
  onPrev,
  onNext,
  onStop,
}: {
  isFirst: boolean;
  isLast: boolean;
  /** "다음" needs this answer; "제출하기" needs every answer. */
  canGo: boolean;
  busy?: boolean;
  hint?: string | null;
  /** An error about the submit button, right above it (F4). */
  above?: ReactNode;
  submitRef?: Ref<HTMLButtonElement>;
  onPrev?: () => void;
  onNext?: () => void;
  /** Stage 2: "여기까지 하고 리포트 보기". */
  onStop?: () => void;
}) {
  return (
    <>
      {above}
      <div className="sv-actions">
        <Button
          label="이전"
          variant="secondary"
          size="lg"
          isDisabled={isFirst || busy}
          onClick={onPrev}
        />
        <Button
          label={isLast ? "제출하기" : "다음"}
          variant="primary"
          size="lg"
          ref={isLast ? submitRef : undefined}
          isDisabled={!canGo || busy}
          onClick={onNext}
        />
      </div>
      {hint && <p className="sv-hint">{hint}</p>}
      {onStop && (
        <Button
          label="여기까지 하고 리포트 보기"
          variant="secondary"
          size="lg"
          isDisabled={busy}
          onClick={onStop}
        />
      )}
    </>
  );
}

/** One question in the list, as the list says it. */
export type Chip = { id: number; position: number; state: ChipState };

const chipWords: Record<ChipState, string> = {
  answered: "답함",
  empty: "답 안 함",
  error: "저장 안 됨",
};

function QuotaLine({
  stage,
  quota,
  quotaError,
}: {
  stage: number;
  quota: Quota | null;
  quotaError: boolean;
}) {
  if (stage === 2)
    return (
      <p className="sv-nav-foot">심화 문제는 개념 체크 횟수를 쓰지 않아요.</p>
    );
  if (quotaError)
    return (
      <p className="sv-nav-foot">
        남은 개념 체크 수를 불러오지 못했어요. 새로고침해 주세요.
      </p>
    );
  if (!quota || quota.unlimited) return null;
  const left = quota.remaining ?? 0;
  return (
    <p className="sv-nav-foot">
      오늘 남은 개념 체크 <strong>{left}번</strong> ·{" "}
      {left === 0
        ? "내일 0시부터 제출할 수 있어요."
        : "1단계를 제출할 때 1번 써요."}
    </p>
  );
}

/**
 * 문제 번호 (F11): a card beside the sheet on wide screens, one row button
 * that folds open below it on phones. Answered / current / not saved are
 * told by shape and words too, not by color alone.
 */
export function QuestionNav({
  stage,
  chips,
  currentId,
  open,
  quota,
  quotaError = false,
  onToggle,
  onPick,
}: {
  stage: number;
  chips: Chip[];
  /** The question shown now; null on the stage-1 passed card. */
  currentId: number | null;
  /** Phones: whether the list is unfolded. */
  open: boolean;
  quota: Quota | null;
  quotaError?: boolean;
  onToggle?: () => void;
  onPick?: (index: number) => void;
}) {
  const id = useId();
  const kind = stageTitle(stage);
  const answered = chips.filter((chip) => chip.state === "answered").length;
  const errors = chips.filter((chip) => chip.state === "error").length;
  const count =
    answeredText(chips.length, answered) +
    (errors ? ` · 저장 안 됨 ${errors}` : "");
  return (
    <aside className="sv-nav" aria-labelledby={`${id}-title`}>
      <div className="sv-nav-head">
        <h2 id={`${id}-title`}>{kind} 번호</h2>
        <span className="sv-nav-count">{count}</span>
      </div>
      <button
        type="button"
        className="sv-disclose"
        aria-expanded={open}
        aria-controls={`${id}-body`}
        onClick={onToggle}
      >
        {kind} 번호 <span className="sv-nav-count">{count}</span>
        <DownIcon />
      </button>
      <div
        className="sv-nav-body"
        id={`${id}-body`}
        {...(open ? {} : { "data-folded": "" })}
      >
        <ul className="sv-chips">
          {chips.map((chip, index) => {
            const current = chip.id === currentId;
            return (
              <li key={chip.id}>
                <button
                  type="button"
                  className="sv-chip"
                  data-state={chip.state}
                  aria-current={current ? "step" : undefined}
                  aria-label={`${positionLabel(stage, chip.position)}, ${current ? "지금 문제, " : ""}${chipWords[chip.state]}`}
                  onClick={() => onPick?.(index)}
                >
                  {chip.position}
                  {chip.state !== "empty" && (
                    <span className="sv-mark">
                      {chip.state === "error" ? (
                        <AlertMarkIcon />
                      ) : (
                        <TickIcon />
                      )}
                    </span>
                  )}
                </button>
              </li>
            );
          })}
        </ul>
        <ul className="sv-legend" aria-hidden="true">
          <li>
            <span className="sv-key" data-k="current" />
            지금
          </li>
          <li>
            <span className="sv-key" data-k="answered">
              <TickIcon />
            </span>
            답함
          </li>
          <li>
            <span className="sv-key" />답 안 함
          </li>
          {errors > 0 && (
            <li>
              <span className="sv-key" data-k="error">
                <AlertMarkIcon />
              </span>
              저장 안 됨
            </li>
          )}
        </ul>
        <QuotaLine stage={stage} quota={quota} quotaError={quotaError} />
      </div>
    </aside>
  );
}

/** Stage 1 passed (F10): 개념이 cheering and the way into stage 2. */
export function PassCard({
  count,
  titleRef,
  onStart,
}: {
  count: number;
  titleRef?: Ref<HTMLHeadingElement>;
  onStart?: () => void;
}) {
  return (
    <div className="sv-pass">
      <Mascot mood="waving" size={160} />
      <div className="sv-pass-text">
        <h2 tabIndex={-1} ref={titleRef} id="sv-question-title">
          기본 문제 통과!
        </h2>
        <p>
          기본 문제를 잘 풀었어요. 통과한 개념을 더 깊게 묻는 심화 문제 {count}
          개가 기다려요.
        </p>
        <p className="sv-pass-sub">
          다 풀거나 중간에 ‘여기까지 하고 리포트 보기’를 누르면 리포트를
          만들어요.
        </p>
        <Button
          label="심화 시작"
          variant="primary"
          size="lg"
          icon={<ArrowIcon />}
          onClick={onStart}
        />
      </div>
    </div>
  );
}

/** Why the diagnosis could not be read (F15). */
export type LoadFailure = "missing" | "offline" | "server";

/** The diagnosis did not load: 개념이, what to do, and a way on (F15). */
export function LoadFailureScreen({
  failure,
  onRetry,
}: {
  failure: LoadFailure;
  onRetry?: () => void;
}) {
  const missing = failure === "missing";
  return (
    <div role="alert" className="sv-load-error">
      <StatusScreen
        mood="thinking"
        title={missing ? "진단을 찾을 수 없어요" : "진단을 불러오지 못했어요"}
        description={
          missing
            ? "주소가 바뀌었거나 다른 계정의 진단이에요. 단원 선택에서 다시 골라 주세요."
            : failure === "offline"
              ? "인터넷 연결을 확인하고 다시 시도해 주세요."
              : "잠시 뒤 다시 시도해 주세요."
        }
        compact
        actions={
          <div className="sv-dialog-buttons">
            {!missing && (
              <Button
                label="다시 시도"
                variant="primary"
                size="lg"
                icon={<RetryIcon />}
                onClick={onRetry}
              />
            )}
            <Button
              label="단원 선택으로"
              href="/"
              variant={missing ? "primary" : "secondary"}
              size="lg"
            />
          </div>
        }
      />
    </div>
  );
}

/** The confirm text for one stage (F14, F19). */
export function submitText(
  stage: number,
  count: number,
  quota: Quota | null,
  quotaError: boolean,
) {
  if (stage === 2)
    return {
      title: "심화 문제를 제출할까요?",
      lead: `${count}문제에 모두 답했어요. 제출하면 리포트를 만들어요.`,
      quiet:
        "제출한 뒤에는 답을 고칠 수 없어요. 심화 문제는 개념 체크 횟수를 쓰지 않아요.",
    };
  const quiet = quotaError
    ? "남은 개념 체크 수를 불러오지 못했어요."
    : !quota || quota.unlimited
      ? null
      : quota.remaining === 0
        ? quotaMessage(quota.limit ?? 3)
        : `제출하면 오늘 남은 개념 체크가 1번 줄어요. 지금 ${quota.remaining}번 남았어요.`;
  return {
    title: "기본 문제를 제출할까요?",
    lead: `${count}문제에 모두 답했어요. 제출하면 답을 고칠 수 없어요.`,
    quiet,
  };
}

/** Submit confirm: [계속 풀기][제출할게요], 계속 풀기 focused (F13). */
export function SubmitDialog({
  isOpen,
  stage,
  count,
  quota,
  quotaError = false,
  error,
  errorRef,
  cancelRef,
  isInline = false,
  onCancel,
  onSubmit,
}: {
  isOpen: boolean;
  stage: number;
  count: number;
  quota: Quota | null;
  quotaError?: boolean;
  /** The last try's failure, right above the buttons (F1). */
  error?: string;
  errorRef?: Ref<HTMLParagraphElement>;
  cancelRef?: Ref<HTMLButtonElement>;
  /** Static renders (e2e): the content in the page flow. */
  isInline?: boolean;
  onCancel: () => void;
  onSubmit?: () => void;
}) {
  const text = submitText(stage, count, quota, quotaError);
  const noQuota =
    stage === 1 && !!quota && !quota.unlimited && quota.remaining === 0;
  return (
    <Dialog
      isOpen={isOpen}
      isInline={isInline}
      onOpenChange={(open) => {
        if (!open) onCancel();
      }}
      purpose="info"
      width={480}
      className="sv-dialog"
    >
      <Layout
        header={<DialogHeader title={text.title} hasDivider={false} />}
        content={
          <LayoutContent>
            <div className="sv-dialog-text">
              <p>{text.lead}</p>
              {/* A 429 says the same as the quota line: once, as the error. */}
              {text.quiet && text.quiet !== error && (
                <p className="sv-quiet">{text.quiet}</p>
              )}
            </div>
          </LayoutContent>
        }
        footer={
          <LayoutFooter>
            <div className="sv-dialog-foot">
              {error && (
                <InlineError
                  text={error}
                  errorRef={errorRef}
                  id="sv-submit-error"
                  autoFocus
                />
              )}
              <div className="sv-dialog-buttons">
                <Button
                  label="계속 풀기"
                  variant="secondary"
                  ref={cancelRef}
                  {...(error ? {} : { "data-autofocus": "" })}
                  onClick={onCancel}
                />
                <Button
                  label={error ? "다시 제출하기" : "제출할게요"}
                  variant="primary"
                  isDisabled={noQuota}
                  aria-describedby={error ? "sv-submit-error" : undefined}
                  onClick={onSubmit}
                />
              </div>
            </div>
          </LayoutFooter>
        }
      />
    </Dialog>
  );
}

/** Grading (F2): no way to close it; thinking 개념이 and one line. */
export function GradingDialog({
  isOpen,
  isInline = false,
}: {
  isOpen: boolean;
  isInline?: boolean;
}) {
  return (
    <Dialog
      isOpen={isOpen}
      isInline={isInline}
      onOpenChange={() => {}}
      purpose="required"
      width={400}
      aria-labelledby="sv-wait-title"
      aria-busy="true"
      className="sv-dialog"
    >
      <div className="sv-wait">
        <Mascot mood="thinking" size={132} />
        <h2 id="sv-wait-title" tabIndex={-1} data-autofocus="">
          채점하고 있어요
        </h2>
        <p role="status" aria-live="polite">
          몇 초 걸려요. 끝나면 바로 다음 화면으로 넘어가요.
        </p>
      </div>
    </Dialog>
  );
}

/** Stage 2's "여기까지 하고 리포트 보기" confirm (F14, F19). */
export function StopDialog({
  isOpen,
  unanswered,
  busy = false,
  error,
  isInline = false,
  onCancel,
  onStop,
}: {
  isOpen: boolean;
  unanswered: number;
  busy?: boolean;
  error?: string;
  isInline?: boolean;
  onCancel: () => void;
  onStop?: () => void;
}) {
  return (
    <Dialog
      isOpen={isOpen}
      isInline={isInline}
      onOpenChange={(open) => {
        if (!open && !busy) onCancel();
      }}
      purpose={busy ? "required" : "info"}
      width={480}
      className="sv-dialog"
    >
      <Layout
        header={
          <DialogHeader
            title="여기까지 하고 리포트를 볼까요?"
            hasDivider={false}
          />
        }
        content={
          <LayoutContent>
            <div className="sv-dialog-text">
              <p>
                {unanswered > 0
                  ? `답하지 않은 심화 문제 ${unanswered}개는 풀지 않은 것으로 처리돼요.`
                  : "심화 문제에 모두 답했어요. 답한 문제로 리포트를 만들어요."}
              </p>
              <p className="sv-quiet">
                리포트를 만들면 답은 더 고칠 수 없어요.
              </p>
            </div>
          </LayoutContent>
        }
        footer={
          <LayoutFooter>
            <div className="sv-dialog-foot">
              {error && (
                <InlineError text={error} id="sv-stop-error" autoFocus />
              )}
              <div className="sv-dialog-buttons">
                <Button
                  label="계속 풀기"
                  variant="secondary"
                  isDisabled={busy}
                  {...(error ? {} : { "data-autofocus": "" })}
                  onClick={onCancel}
                />
                <Button
                  label="리포트 보기"
                  variant="primary"
                  isLoading={busy}
                  aria-describedby={error ? "sv-stop-error" : undefined}
                  onClick={onStop}
                />
              </div>
            </div>
          </LayoutFooter>
        }
      />
    </Dialog>
  );
}
