import type { ReactNode, Ref } from "react";
import { positionLabel } from "@/lib/report-format";
import { PauseIcon } from "./solve-icons";
import { StepBar, type Chip } from "./step-bar";

export type HeaderProps = {
  stage: number;
  /** The question's number in its stage ("기본 문제 3번", plan #60 F12). */
  position: number;
  /** The stage's questions, one cell each (PR #65 follow-up). */
  chips: Chip[];
  /** The index of the question shown now. */
  current: number;
  /** Grouped bar: whether the number panel is unfolded. */
  open?: boolean;
  onToggle?: () => void;
  /** A number was picked (only ones `reachable` allows are pressable). */
  onPick?: (index: number) => void;
  action?: ReactNode;
  /** The answer's save state, beside the answered count (re-critique F1). */
  status?: ReactNode;
  /** Stage 1 with no 개념 체크 left today (F24). */
  quotaZero?: boolean;
  titleRef?: Ref<HTMLHeadingElement>;
};

/**
 * The way back and the unit name (the page's h1). Phones put them on one
 * row so the first screen keeps the choices and 이전·다음 above the tab
 * bar (re-critique F1); the question heading says the stage (F6).
 */
export function SolveContext({
  unit,
  children,
}: {
  unit: string;
  /** The back link. */
  children?: ReactNode;
}) {
  return (
    <div className="sv-top">
      {children}
      <h1 className="sv-unit" tabIndex={-1}>
        {unit}
      </h1>
    </div>
  );
}

/**
 * 풀이 머리 (plan #64, mockup experiments/solve-mockups/solve.html): no
 * card; the question number leads as the h2, the report button sits on its
 * row, and the step bar (experiments/solve-steps-mockups/steps.html) has a
 * cell per question with the count and the save state under it. Not sticky
 * on phones (F17).
 */
export default function SolveHeader({
  stage,
  position,
  chips,
  current,
  open = false,
  onToggle,
  onPick,
  action,
  status,
  quotaZero = false,
  titleRef,
}: HeaderProps) {
  const total = chips.length;
  return (
    <header className="sv-head">
      <div className="sv-title-row">
        {/* " / 16" is for eyes; the count under the bar says it too. */}
        <h2 tabIndex={-1} id="sv-question-title" ref={titleRef}>
          {positionLabel(stage, position)}
          <span className="sv-of" aria-hidden="true">
            {" "}
            / {total}
          </span>
        </h2>
        {action}
      </div>
      <StepBar
        stage={stage}
        chips={chips}
        current={current}
        open={open}
        status={status}
        onToggle={onToggle}
        onPick={onPick}
      />
      {quotaZero && (
        <p className="sv-quota">
          <PauseIcon />
          <span>오늘은 풀어 두기만 돼요 · 내일 0시부터 제출할 수 있어요.</span>
        </p>
      )}
    </header>
  );
}
