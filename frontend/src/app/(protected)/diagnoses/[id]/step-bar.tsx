"use client";
import {
  createContext,
  useContext,
  useId,
  useLayoutEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { positionLabel, stageTitle } from "@/lib/report-format";
import {
  AlertMarkIcon,
  AlertTinyIcon,
  DownIcon,
  TickIcon,
} from "./solve-icons";

/**
 * 칸 진행 막대 (PR #65 follow-up, user decisions 2027-01-01, mockup
 * experiments/solve-steps-mockups/steps.html): one cell per question in
 * the head, in place of the number card. It tells answered / current /
 * not saved / changed elsewhere by height and marks, not color alone.
 */

export type ChipState = "answered" | "empty" | "error";
/** One question on the bar, as the bar says it. */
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

/**
 * Where a number can take the student (decision 2): an answered question
 * (not saved too), the current one, and the first one not answered. Past
 * that, "답하기 전에는 다음으로 못 간다" (2026-11-11) holds.
 */
export function reachable(chips: Chip[], current: number): boolean[] {
  const firstEmpty = chips.findIndex((chip) => chip.state === "empty");
  return chips.map(
    (chip, index) =>
      index === current || chip.state !== "empty" || index === firstEmpty,
  );
}

/** Cells pressed directly, or the bar is one button that unfolds chips. */
export type StepMode = "direct" | "grouped";
/**
 * Direct when every cell is a 44px target and the screen is 600px or wider;
 * otherwise (phones, 20 questions at 760px) grouped.
 */
export const stepModeFor = (
  rowWidth: number,
  count: number,
  viewport: number,
): StepMode =>
  count > 0 && rowWidth / count >= 44 && viewport >= 600 ? "direct" : "grouped";

/**
 * Static renders (e2e, no layout to measure): the mode to draw. The page
 * never sets it; the bar measures itself.
 */
export const StepModeOverride = createContext<StepMode | undefined>(undefined);

export const answeredText = (total: number, answered: number) =>
  `${total}문제 중 ${answered}개 답함`;

export function StepBar({
  stage,
  chips,
  current,
  open,
  status,
  onToggle,
  onPick,
}: {
  stage: number;
  chips: Chip[];
  /** The index of the question shown now. */
  current: number;
  /** Grouped: whether the number panel is unfolded. */
  open: boolean;
  /** The save state, left of the count. */
  status?: ReactNode;
  onToggle?: () => void;
  onPick?: (index: number) => void;
}) {
  const id = useId();
  const forced = useContext(StepModeOverride);
  const rowRef = useRef<HTMLDivElement>(null);
  const [measured, setMeasured] = useState<StepMode>("grouped");
  const mode = forced ?? measured;
  const count = chips.length;
  useLayoutEffect(() => {
    const row = rowRef.current;
    if (!row || forced) return;
    // The row keeps one width in both modes (the list inside gives up room
    // for the toggle only when grouped), so measuring it never flips back.
    const measure = () =>
      setMeasured(
        stepModeFor(
          row.getBoundingClientRect().width,
          count,
          window.innerWidth,
        ),
      );
    measure();
    window.addEventListener("resize", measure);
    if (typeof ResizeObserver === "undefined")
      return () => window.removeEventListener("resize", measure);
    const observer = new ResizeObserver(measure);
    observer.observe(row);
    return () => {
      observer.disconnect();
      window.removeEventListener("resize", measure);
    };
  }, [count, forced]);
  const grouped = mode === "grouped";
  const kind = stageTitle(stage);
  const can = reachable(chips, current);
  const answered = chips.filter((chip) => chip.state === "answered").length;
  const errors = chips.filter((chip) => chip.state === "error").length;
  const nameOf = (chip: Chip, index: number) =>
    `${positionLabel(stage, chip.position)}, ${index === current ? "지금 문제, " : ""}${chipWords[chip.state]}${chip.changed ? ", 다른 창에서 바뀜" : ""}`;
  return (
    <nav
      className="st"
      aria-label={`${kind} 번호`}
      data-mode={mode}
      style={{ "--n": count } as React.CSSProperties}
    >
      <div className="st-bar">
        <div className="st-row" ref={rowRef}>
          {/* Grouped: the cells are a picture; the count and the panel
              say it all. */}
          <ol
            className="st-steps"
            inert={grouped}
            aria-hidden={grouped ? true : undefined}
          >
            {chips.map((chip, index) => {
              const now = index === current;
              const name = nameOf(chip, index);
              const lane = (
                <span className="st-lane" aria-hidden="true">
                  {now && <span className="st-num">{chip.position}</span>}
                  {chip.state === "error" ? (
                    <span className="st-flag" data-k="error">
                      <AlertTinyIcon />
                    </span>
                  ) : (
                    chip.changed && (
                      <span className="st-flag" data-k="changed" />
                    )
                  )}
                </span>
              );
              return (
                <li
                  key={chip.id}
                  data-state={chip.state}
                  {...(now ? { "data-current": "" } : {})}
                  {...(chip.changed ? { "data-changed": "" } : {})}
                >
                  {can[index] ? (
                    <button
                      type="button"
                      className="st-step"
                      aria-current={now ? "step" : undefined}
                      aria-label={name}
                      onClick={() => onPick?.(index)}
                    >
                      {lane}
                      <span className="st-seg" aria-hidden="true" />
                      <span className="st-tip" aria-hidden="true">
                        {chip.position}번
                      </span>
                    </button>
                  ) : (
                    <span className="st-step">
                      {lane}
                      <span className="st-seg" aria-hidden="true" />
                      <span className="visually-hidden">{name}</span>
                    </span>
                  )}
                </li>
              );
            })}
          </ol>
        </div>
        <div className="st-meta">
          {status}
          <p className="st-count">
            {count}문제 중 <strong>{answered}</strong>개 답함
            {errors > 0 && <span className="st-err">저장 안 됨 {errors}</span>}
          </p>
        </div>
        {grouped && (
          <button
            type="button"
            className="st-toggle"
            aria-expanded={open}
            aria-controls={`${id}-panel`}
            onClick={onToggle}
          >
            <span className="visually-hidden">{kind} 번호</span>
            <DownIcon />
          </button>
        )}
      </div>
      <div className="st-panel" id={`${id}-panel`} hidden={!grouped || !open}>
        <ul className="sv-chips">
          {chips.map((chip, index) => {
            const name = nameOf(chip, index);
            if (!can[index])
              return (
                <li key={chip.id}>
                  <span
                    className="sv-chip st-chip-off"
                    data-state="empty"
                    role="img"
                    aria-label={name}
                  >
                    {chip.position}
                  </span>
                </li>
              );
            return (
              <li key={chip.id}>
                <button
                  type="button"
                  className="sv-chip"
                  data-state={chip.state}
                  {...(chip.changed ? { "data-changed": "" } : {})}
                  aria-current={index === current ? "step" : undefined}
                  aria-label={name}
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
        <p className="st-panel-note">
          답한 문제와 다음에 풀 문제로 갈 수 있어요.
        </p>
      </div>
    </nav>
  );
}
