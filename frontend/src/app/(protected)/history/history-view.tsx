import { Button } from "@astryxdesign/core/Button";
import {
  ToggleButton,
  ToggleButtonGroup,
} from "@astryxdesign/core/ToggleButton";
import Link from "next/link";
import {
  Fragment,
  useState,
  type KeyboardEvent,
  type ReactNode,
  type Ref,
} from "react";
import type { HistoryItem, HistoryUnitSummary } from "@/lib/diagnosis-api";
import {
  endNote,
  formatClock,
  formatDay,
  formatDayRange,
  formatWhen,
  isFinished,
  isInProgress,
  isNoResult,
  noReportNote,
  noResultText,
  rowState,
  rowTime,
  stageState,
  stageWord,
  statusWords,
  unitTitle,
} from "@/lib/history-format";
import { grades, type Grade } from "@/lib/unit-progress";
import { DotMark, ResumeBand } from "../learning-map";
import "./history.css";

/**
 * The history page's markup (plan #58, mockup A). `history.tsx` owns
 * loading, paging, focus and the remembered view; e2e renders this as is.
 * The only state here is the grade chips' keyboard focus (re-critique F12).
 */

function Icon({ children, size }: { children: ReactNode; size: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
    >
      {children}
    </svg>
  );
}
const Chevron = () => (
  <span className="hv-chev">
    <Icon size={18}>
      <path d="m9 6 6 6-6 6" />
    </Icon>
  </span>
);
const DownChevron = () => (
  <span className="hv-chev">
    <Icon size={18}>
      <path d="m6 9 6 6 6-6" />
    </Icon>
  </span>
);
const NoneDot = () => (
  <span className="hv-none-dot" aria-hidden="true">
    <Icon size={16}>
      <path d="M7 12h10" />
    </Icon>
  </span>
);

export type GradeFilter = Grade | "all";

/**
 * One try as a link: point, (title), "status · date", and a note when it
 * ended early or has no report yet. The status sits inside the link so it
 * is part of its name. A try in progress has no arrow: the "풀던 단원"
 * band above is the one place that asks to go on (re-critique F7).
 */
export function HistoryRow({
  item,
  withTitle = true,
  onOpen,
}: {
  item: HistoryItem;
  /** The head row: unit title and the full date. Earlier rows sit under a
   * date heading, so they show the unit nowhere and the time only. */
  withTitle?: boolean;
  onOpen?: (item: HistoryItem) => void;
}) {
  const note =
    endNote(item) ??
    (isFinished(item) && item.unit_stage === null ? noReportNote : null);
  const state = rowState(item);
  const time = rowTime(item);
  return (
    <Link
      className="hv-row search-node"
      data-state={state}
      data-diagnosis-id={item.id}
      href={`/diagnoses/${encodeURIComponent(item.id)}`}
      onClick={() => onOpen?.(item)}
    >
      <span className="path-dot" aria-hidden="true">
        <DotMark state={state} />
      </span>
      <span className="hv-text">
        {withTitle && <span className="hv-title">{unitTitle(item.unit)}</span>}
        {/* Re-critique F10: "·" goes with the date, so a narrow line never
            ends on it; when the date wraps, the "·" sits in the clipped
            gutter left of the line (history.css), so no line starts with
            it either. */}
        <span className="hv-meta">
          <span className="hv-meta-line">
            <span className="hv-stage">{statusWords(item)}</span>{" "}
            <span className="nw">
              {/* The space is inside the fixed-width mark, so a wrapped
                  date lines up with the status above it. */}
              <span className="sep">· </span>
              <time dateTime={time.at}>
                {withTitle ? formatWhen(time.at) : formatClock(time.at)}{" "}
                {time.verb}
              </time>
            </span>
          </span>
        </span>
        {note && <span className="hv-note">{note}</span>}
      </span>
      {/* Every row that opens something shows the same arrow (user
          2026-12-31: a missing arrow read as "can't press"). */}
      <Chevron />
    </Link>
  );
}

/** The folded tries that never reached a result, as one line (plan #58). */
function NoResultLine({ card }: { card: HistoryUnitSummary }) {
  if (!card.no_result_count) return null;
  return (
    <div className="hv-row hv-row-none">
      <NoneDot />
      <span className="hv-text">
        <span className="hv-title">
          결과 없는 시도 {card.no_result_count}개
        </span>
        <span className="hv-note">{noResultText}</span>
        {card.no_result_first_at && card.no_result_last_at && (
          <span className="hv-note">
            {formatDayRange(card.no_result_first_at, card.no_result_last_at)}
          </span>
        )}
      </span>
    </div>
  );
}

/**
 * The unit's last results in words, oldest first (re-critique F4):
 * "단계 변화 아직 이해 못 함 → 기본 이해(지금)". "(지금)" marks the head's
 * own result; the points are the learning map's, decoration only.
 */
export function StageChange({ card }: { card: HistoryUnitSummary }) {
  // Only real stages tell a change ("완료" without a report is not one), and
  // a run of the same stage is one step (user 2026-12-31: "아직 이해 못 함 →
  // 아직 이해 못 함 → 아직 이해 못 함" said nothing).
  const known = card.stage_trail.filter(
    (stage): stage is string => stageState(stage) !== "done_unknown",
  );
  if (known.length < 2) return null;
  const withHead = isFinished(card.latest);
  const stages = known.filter((stage, index) => stage !== known[index - 1]);
  if (stages.length === 1)
    return (
      <span className="hv-change">
        {/* With a finished head the count includes it, so "이번까지" keeps
            "지난 시도 2개" and "3번" from reading as a contradiction. */}
        <span className="hv-change-key">
          {withHead ? "이번까지" : "최근"} {known.length}번 모두
        </span>{" "}
        <span
          className="hv-step search-node"
          data-state={stageState(stages[0])}
        >
          <span className="path-dot" aria-hidden="true">
            <DotMark state={stageState(stages[0])} />
          </span>
          {stageWord(stages[0])}
        </span>
      </span>
    );
  return (
    <span className="hv-change">
      <span className="hv-change-key">단계 변화</span>{" "}
      {stages.map((stage, index) => (
        <Fragment key={index}>
          {/* The arrow goes with the step after it, so no line ends on
              "→". */}
          {index > 0 && " "}
          <span className="hv-step-wrap">
            {index > 0 && <span className="hv-arrow">→ </span>}
            <span
              className="hv-step search-node"
              data-state={stageState(stage)}
            >
              <span className="path-dot" aria-hidden="true">
                <DotMark state={stageState(stage)} />
              </span>
              {stageWord(stage)}
              {withHead && index === stages.length - 1 && "(지금)"}
            </span>
          </span>
        </Fragment>
      ))}
    </span>
  );
}

/** How many tries "지난 시도 N개" folds: every try but the head. */
export function earlierCount(card: HistoryUnitSummary) {
  return isNoResult(card.latest)
    ? 0
    : card.attempt_count - 1 + card.no_result_count;
}
/** Earlier tries with a result (or in progress) that the list can load. */
export function earlierResults(card: HistoryUnitSummary) {
  return isNoResult(card.latest) ? 0 : card.attempt_count - 1;
}

export type EarlierState = {
  items: HistoryItem[];
  next: string | null;
  loading: boolean;
  error: boolean;
  /** What to do after a failure (re-critique F11). */
  hint?: string;
  /** The first page arrived (or there was nothing to load). */
  loaded: boolean;
};

/** Rows under one date heading each, in list order (re-critique F8). */
export function byDay(items: HistoryItem[]) {
  const days: { day: string; items: HistoryItem[] }[] = [];
  for (const item of items) {
    const day = formatDay(rowTime(item).at);
    const last = days.at(-1);
    if (last?.day === day) last.items.push(item);
    else days.push({ day, items: [item] });
  }
  return days;
}

export function UnitCard({
  card,
  open,
  earlier,
  onToggle,
  onMore,
  onRetry,
  onOpen,
}: {
  card: HistoryUnitSummary;
  open: boolean;
  earlier?: EarlierState;
  onToggle?: () => void;
  onMore?: () => void;
  onRetry?: () => void;
  onOpen?: (item: HistoryItem) => void;
}) {
  const count = earlierCount(card);
  const regionId = `history-earlier-${card.unit.id}`;
  const label = `지난 시도 ${count}개`;
  const items = earlier?.items ?? [];
  const firstLoad = !!earlier?.loading && !earlier.loaded;
  return (
    <li className="hv-card" data-unit-id={card.unit.id}>
      <HistoryRow item={card.latest} onOpen={onOpen} />
      {count > 0 && (
        <>
          <button
            type="button"
            className="hv-more"
            aria-expanded={open}
            aria-controls={regionId}
            aria-busy={firstLoad || undefined}
            onClick={onToggle}
          >
            <span className="hv-more-text">
              <span>{open ? `${label} 접기` : label}</span>
              <StageChange card={card} />
            </span>
            <DownChevron />
          </button>
          <div className="hv-earlier" id={regionId} hidden={!open}>
            {items.length > 0 && (
              <ul
                className="hv-days"
                aria-label={`${card.unit.grade} ${card.unit.number}. ${card.unit.name} 지난 시도`}
              >
                {byDay(items).map(({ day, items: rows }) => (
                  <li key={day} className="hv-day-group">
                    <p className="hv-day">{day}</p>
                    <ul aria-label={day}>
                      {rows.map((item) => (
                        <li key={item.id}>
                          <HistoryRow
                            item={item}
                            withTitle={false}
                            onOpen={onOpen}
                          />
                        </li>
                      ))}
                    </ul>
                  </li>
                ))}
              </ul>
            )}
            {firstLoad && <p className="hv-earlier-status">불러오는 중…</p>}
            {earlier?.error && (
              <div className="hv-earlier-foot">
                <p className="hv-earlier-error">
                  지난 시도를 불러오지 못했어요.{" "}
                  {earlier.hint ?? "잠시 뒤 다시 시도해 주세요."}
                </p>
                <Button
                  label="다시 시도"
                  variant="secondary"
                  size="lg"
                  onClick={onRetry}
                />
              </div>
            )}
            {earlier?.next && !earlier.error && (
              <div className="hv-earlier-foot">
                <Button
                  label="더 보기"
                  variant="secondary"
                  size="lg"
                  isLoading={earlier.loading}
                  onClick={onMore}
                />
              </div>
            )}
            <NoResultLine card={card} />
          </div>
        </>
      )}
    </li>
  );
}

/**
 * Re-critique F1: units whose every try stopped before stage 1 gather at
 * the end of the list in one disclosure; they are words, not links.
 */
export function NoResultUnits({
  cards,
  open,
  onToggle,
}: {
  cards: HistoryUnitSummary[];
  open: boolean;
  onToggle?: () => void;
}) {
  if (!cards.length) return null;
  const regionId = "history-no-result-units";
  const label = `결과 없이 멈춘 단원 ${cards.length}개`;
  return (
    <div className="hv-card hv-stopped">
      <button
        type="button"
        className="hv-more"
        aria-expanded={open}
        aria-controls={regionId}
        onClick={onToggle}
      >
        <span className="hv-more-text">
          <span>{open ? `${label} 접기` : label}</span>
          <span className="hv-change">{noResultText}</span>
        </span>
        <DownChevron />
      </button>
      <ul
        className="hv-earlier"
        id={regionId}
        hidden={!open}
        aria-label={label}
      >
        {cards.map((card) => (
          <li key={card.unit.id} className="hv-row hv-row-none">
            <NoneDot />
            <span className="hv-text">
              <span className="hv-title">{unitTitle(card.unit)}</span>
              <span className="hv-note">
                결과 없는 시도 {card.no_result_count}개
                {card.no_result_first_at && card.no_result_last_at && (
                  <>
                    {" · "}
                    {formatDayRange(
                      card.no_result_first_at,
                      card.no_result_last_at,
                    )}
                  </>
                )}
              </span>
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}

export function HistoryHead({
  publishers,
  headingRef,
}: {
  publishers?: string[];
  headingRef?: Ref<HTMLHeadingElement>;
}) {
  return (
    <div className="hv-head">
      <h1 tabIndex={-1} ref={headingRef}>
        지난 기록
      </h1>
      {!!publishers?.length && (
        <p>단원 이름은 {publishers.join("·")} 교과서 기준이에요.</p>
      )}
    </div>
  );
}

/** The newest diagnosis in progress, for the "풀던 단원" band (F9). */
export function resumeTarget(cards: HistoryUnitSummary[]) {
  return cards.find((card) => isInProgress(card.latest))?.latest ?? null;
}
export const filterCards = (cards: HistoryUnitSummary[], grade: GradeFilter) =>
  grade === "all" ? cards : cards.filter((card) => card.unit.grade === grade);

const chipValues: GradeFilter[] = ["all", ...grades];
const keySteps: Record<string, (index: number, last: number) => number> = {
  ArrowRight: (index, last) => (index === last ? 0 : index + 1),
  ArrowDown: (index, last) => (index === last ? 0 : index + 1),
  ArrowLeft: (index, last) => (index === 0 ? last : index - 1),
  ArrowUp: (index, last) => (index === 0 ? last : index - 1),
  Home: () => 0,
  End: (_, last) => last,
};

/**
 * Grade chips with one Tab stop (re-critique F12): Astryx
 * `ToggleButtonGroup` has no arrow keys, so the chips rove their own
 * tabindex. ←/→ (and ↑/↓) move focus, wrapping; Home/End jump to the
 * ends; Space/Enter choose, as on any button.
 */
export function GradeChips({
  grade,
  onGrade,
}: {
  grade: GradeFilter;
  onGrade?: (grade: GradeFilter) => void;
}) {
  const [focused, setFocused] = useState<GradeFilter | null>(null);
  const active = focused ?? grade;
  function onKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    const step = keySteps[event.key];
    if (!step) return;
    const buttons = [
      ...event.currentTarget.querySelectorAll<HTMLButtonElement>("button"),
    ];
    const from = buttons.indexOf(event.target as HTMLButtonElement);
    if (from < 0) return;
    event.preventDefault();
    const next = step(from, buttons.length - 1);
    setFocused(chipValues[next]);
    buttons[next]?.focus();
  }
  return (
    <ToggleButtonGroup
      label="학년"
      type="single"
      value={grade}
      onChange={(value) => {
        const next = chipValues.find((item) => item === value) ?? "all";
        setFocused(next);
        onGrade?.(next);
      }}
      onKeyDown={onKeyDown}
      size="lg"
    >
      {chipValues.map((value) => (
        <ToggleButton
          key={value}
          value={value}
          label={value === "all" ? "전체" : value}
          tabIndex={value === active ? 0 : -1}
        />
      ))}
    </ToggleButtonGroup>
  );
}

/** Everything below the title once the cards have loaded. */
export function HistoryCards({
  cards,
  grade,
  onGrade,
  openIds = [],
  earlier = {},
  noResultOpen = false,
  onToggle,
  onMore,
  onRetry,
  onOpen,
  onNoResultToggle,
}: {
  cards: HistoryUnitSummary[];
  grade: GradeFilter;
  onGrade?: (grade: GradeFilter) => void;
  openIds?: number[];
  earlier?: Record<number, EarlierState>;
  noResultOpen?: boolean;
  onToggle?: (card: HistoryUnitSummary) => void;
  onMore?: (card: HistoryUnitSummary) => void;
  onRetry?: (card: HistoryUnitSummary) => void;
  onOpen?: (item: HistoryItem) => void;
  onNoResultToggle?: () => void;
}) {
  const shown = filterCards(cards, grade);
  const withResult = shown.filter((card) => !isNoResult(card.latest));
  const stopped = shown.filter((card) => isNoResult(card.latest));
  const resume = resumeTarget(cards);
  return (
    <>
      {resume && (
        <ResumeBand
          always
          unit={{
            grade: resume.unit.grade,
            number: resume.unit.number,
            name: resume.unit.name,
            in_progress_diagnosis_id: resume.id,
          }}
        />
      )}
      <div className="hv-filters">
        <GradeChips grade={grade} onGrade={onGrade} />
      </div>
      <p className="hv-live" role="status" aria-live="polite">
        {shown.length
          ? `단원 ${shown.length}개`
          : `${grade === "all" ? "" : `${grade} `}기록이 아직 없어요`}
      </p>
      {withResult.length > 0 && (
        <ul className="hv-cards" aria-label="단원별 기록">
          {withResult.map((card) => (
            <UnitCard
              key={card.unit.id}
              card={card}
              open={openIds.includes(card.unit.id)}
              earlier={earlier[card.unit.id]}
              onToggle={() => onToggle?.(card)}
              onMore={() => onMore?.(card)}
              onRetry={() => onRetry?.(card)}
              onOpen={onOpen}
            />
          ))}
        </ul>
      )}
      <NoResultUnits
        cards={stopped}
        open={noResultOpen}
        onToggle={onNoResultToggle}
      />
    </>
  );
}
