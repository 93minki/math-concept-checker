"use client";
import { Button } from "@astryxdesign/core/Button";
import { Dialog, DialogHeader } from "@astryxdesign/core/Dialog";
import { Layout, LayoutContent, LayoutFooter } from "@astryxdesign/core/Layout";
import NextLink from "next/link";
import {
  useEffect,
  useId,
  useRef,
  useState,
  type ReactNode,
  type Ref,
} from "react";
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

/**
 * The answer state words beside the answered count in the head (a polite
 * live region, re-critique F1: no empty row in the sheet; F17: no name, so
 * only the words are read).
 */
export function SaveStatus({ state }: { state?: SaveState }) {
  return (
    <span className="sv-status" role="status" aria-live="polite">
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

/** The problem sheet: body, choices or the written answer. */
export function QuestionSheet({
  item,
  answer,
  disabled = false,
  onChoose,
  onWrite,
}: {
  item: Item;
  answer: AnswerInput;
  disabled?: boolean;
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
            {/* Not a live region, so typing is not read out. */}
            <span id="answer-count">{answer.written_text.length} / 1000자</span>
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
          이 진단은 더 이상 답을 받지 않아요. 저장되지 않은 답은 되돌렸어요.
          진단을 다시 불러와 지금 상태를 확인해 주세요.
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

/**
 * 개념이's one line at the half-way point (re-critique F18): no answer, no
 * hint, shown once, in the line the hint uses so nothing moves.
 */
export function HalfwayCheer() {
  return (
    <span className="sv-cheer">
      <Mascot mood="waving" size={32} />
      절반 왔어요. 남은 문제도 천천히 풀어 봐요.
    </span>
  );
}

/** 이전 · 다음(제출하기), the hint line and stage 2's way out. */
export function SolveActions({
  isFirst,
  isLast,
  canGo,
  busy = false,
  hint,
  cheer = false,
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
  /** The half-way line, in the hint's place (re-critique F18). */
  cheer?: boolean;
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
      {/* One line kept for the hint or the half-way line, so neither
          moves what is below when it comes or goes. */}
      <p className="sv-hint">{hint ? hint : cheer ? <HalfwayCheer /> : null}</p>
      {/* Re-critique F14: a step below 이전·다음, so phones do not stack
          three large buttons. */}
      {onStop && (
        <Button
          className="sv-stop"
          label="여기까지 하고 리포트 보기"
          variant="ghost"
          size="md"
          isDisabled={busy}
          onClick={onStop}
        />
      )}
    </>
  );
}

/** One question in the list, as the list says it. */
export type Chip = {
  id: number;
  position: number;
  state: ChipState;
  /** Changed in another window; marked until the student opens it (F7). */
  changed?: boolean;
};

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
  // Re-critique F12: at 0 the head already says when it comes back.
  return (
    <p className="sv-nav-foot">
      오늘 남은 개념 체크 <strong>{left}번</strong>
      {left > 0 && " · 기본 문제를 제출할 때 1번 써요."}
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
  const changed = chips.some((chip) => chip.changed);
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
        {/* Re-critique F13: short, so the count stays on one line at 320px;
            the question heading says the stage. */}
        문제 번호 <span className="sv-nav-count">{count}</span>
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
                  {...(chip.changed ? { "data-changed": "" } : {})}
                  aria-current={current ? "step" : undefined}
                  aria-label={`${positionLabel(stage, chip.position)}, ${current ? "지금 문제, " : ""}${chipWords[chip.state]}${chip.changed ? ", 다른 창에서 바뀜" : ""}`}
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
          {changed && (
            <li>
              <span className="sv-key" data-k="changed" />
              다른 창에서 바뀜
            </li>
          )}
        </ul>
        <QuotaLine stage={stage} quota={quota} quotaError={quotaError} />
      </div>
    </aside>
  );
}

/**
 * Stage 1 graded with questions to go deeper (F10, re-critique F2): said
 * as it is — one or more concepts passed, and each deep question asks one
 * of them further (`router.py` `_submit`, `service.py` `pick_hard`). The
 * response does not tell how many concepts passed, so only the deep
 * question count is given. A calm 개념이 pointing on, not a cheer.
 */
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
      <Mascot mood="pointing" size={160} />
      <div className="sv-pass-text">
        <h2 tabIndex={-1} ref={titleRef} id="sv-question-title">
          기본 문제 채점이 끝났어요
        </h2>
        <p>
          기본 문제에서 통과한 개념을 더 깊게 묻는 심화 문제 {count}개가
          기다려요.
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
  // No 개념 체크 left has its own dialog (SubmitDialog, re-critique F5).
  const quiet = quotaError
    ? "남은 개념 체크 수를 불러오지 못했어요."
    : !quota || quota.unlimited
      ? null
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
  const noQuota =
    stage === 1 && !!quota && !quota.unlimited && quota.remaining === 0;
  // Re-critique F5: no 개념 체크 left is not a submit that is switched
  // off; it says so and closes with one button (also after a 429).
  const text = noQuota
    ? {
        title: "오늘은 제출할 수 없어요",
        lead: quotaMessage(quota.limit ?? 3),
        quiet: "답은 저장돼 있어요. 내일 이 화면에서 제출하면 돼요.",
      }
    : submitText(stage, count, quota, quotaError);
  const shownError = noQuota ? "" : error;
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
              {text.quiet && <p className="sv-quiet">{text.quiet}</p>}
            </div>
          </LayoutContent>
        }
        footer={
          <LayoutFooter>
            <div className="sv-dialog-foot">
              {shownError && (
                <InlineError
                  text={shownError}
                  errorRef={errorRef}
                  id="sv-submit-error"
                  autoFocus
                />
              )}
              <div className="sv-dialog-buttons">
                {noQuota ? (
                  <Button
                    label="확인"
                    variant="primary"
                    ref={cancelRef}
                    data-autofocus=""
                    onClick={onCancel}
                  />
                ) : (
                  <>
                    <Button
                      label="계속 풀기"
                      variant="secondary"
                      ref={cancelRef}
                      {...(shownError ? {} : { "data-autofocus": "" })}
                      onClick={onCancel}
                    />
                    <Button
                      label={shownError ? "다시 제출하기" : "제출할게요"}
                      variant="primary"
                      aria-describedby={
                        shownError ? "sv-submit-error" : undefined
                      }
                      onClick={onSubmit}
                    />
                  </>
                )}
              </div>
            </div>
          </LayoutFooter>
        }
      />
    </Dialog>
  );
}

/** What the grading wait says: at first, and after about 10 seconds (F4). */
export type WaitPhase = "start" | "slow";
const waitWords: Record<WaitPhase, string> = {
  start: "몇 초 걸려요. 끝나면 바로 다음 화면으로 넘어가요.",
  slow: "조금 더 걸리고 있어요…",
};
/** About when "조금 더 걸리고 있어요…" comes (re-critique F4). */
export const slowAfterMs = 10_000;

/**
 * Grading (F2): no way to close it; thinking 개념이 and one line. The line
 * goes into its live region once the dialog is open, so it is read out
 * (re-critique F24), and changes when grading takes longer (F4).
 */
export function GradingDialog({
  isOpen,
  isInline = false,
  phase,
}: {
  isOpen: boolean;
  isInline?: boolean;
  /** Static renders (e2e): the line to show without timers. */
  phase?: WaitPhase;
}) {
  const [shown, setShown] = useState<WaitPhase | null>(null);
  useEffect(() => {
    if (!isOpen) return;
    const first = window.setTimeout(() => setShown("start"), 50);
    const slow = window.setTimeout(() => setShown("slow"), slowAfterMs);
    return () => {
      window.clearTimeout(first);
      window.clearTimeout(slow);
      setShown(null);
    };
  }, [isOpen]);
  const words = phase ?? shown;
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
          {words ? waitWords[words] : ""}
        </p>
      </div>
    </Dialog>
  );
}

/** After a submit or a stop that the server took (re-critique F3, F4). */
export type AfterSend = "submitted" | "stopped" | "unknown";
const afterWords: Record<AfterSend, { title: string; description: string }> = {
  submitted: {
    title: "제출은 됐어요",
    description: "화면을 다시 불러와 주세요.",
  },
  stopped: {
    title: "진단을 끝냈어요",
    description: "리포트를 보려면 화면을 다시 불러와 주세요.",
  },
  unknown: {
    title: "제출됐는지 확인하지 못했어요",
    description:
      "채점이 오래 걸려 기다리기를 멈췄어요. 화면을 다시 불러와 제출됐는지 확인해 주세요.",
  },
};

/**
 * The request went through but the diagnosis could not be read again: it
 * is not a failed submit (re-critique F3). One way on: 다시 불러오기.
 */
export function ReloadScreen({
  kind,
  busy = false,
  error = false,
  onReload,
}: {
  kind: AfterSend;
  busy?: boolean;
  /** The last 다시 불러오기 failed too. */
  error?: boolean;
  onReload?: () => void;
}) {
  const words = afterWords[kind];
  const ref = useRef<HTMLDivElement>(null);
  // The one way on takes focus, so the keyboard is where the alert is.
  useEffect(() => {
    ref.current
      ?.querySelector<HTMLButtonElement>("button")
      ?.focus({ preventScroll: true });
  }, []);
  return (
    <div role="alert" className="sv-load-error" ref={ref}>
      <StatusScreen
        mood="thinking"
        title={words.title}
        description={
          error
            ? `${words.description} 방금은 불러오지 못했어요. 연결을 확인하고 다시 시도해 주세요.`
            : words.description
        }
        compact
        actions={
          <div className="sv-dialog-buttons">
            <Button
              label="다시 불러오기"
              variant="primary"
              size="lg"
              icon={<RetryIcon />}
              isLoading={busy}
              onClick={onReload}
            />
          </div>
        }
      />
    </div>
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
