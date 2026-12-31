import { Button } from "@astryxdesign/core/Button";
import {
  ToggleButton,
  ToggleButtonGroup,
} from "@astryxdesign/core/ToggleButton";
import Link from "next/link";
import type { ReactNode, Ref } from "react";
import type { HistoryItem, HistoryUnitSummary } from "@/lib/diagnosis-api";
import {
  endNote,
  formatDayRange,
  formatWhen,
  isInProgress,
  isNoResult,
  noResultText,
  rowState,
  stageState,
  statusWords,
  unitTitle,
} from "@/lib/history-format";
import { grades, type Grade } from "@/lib/unit-progress";
import { DotMark, ResumeBand } from "../learning-map";
import "./history.css";

/**
 * The history page's markup (plan #58, mockup A). Pure: `history.tsx` owns
 * loading, paging, focus and the remembered view; e2e renders this as is.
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
 * ended early. The status sits inside the link so it is part of its name.
 */
export function HistoryRow({
  item,
  withTitle = true,
  onOpen,
}: {
  item: HistoryItem;
  withTitle?: boolean;
  onOpen?: (id: string) => void;
}) {
  const note = endNote(item);
  const state = rowState(item);
  return (
    <Link
      className="hv-row search-node"
      data-state={state}
      data-diagnosis-id={item.id}
      href={`/diagnoses/${encodeURIComponent(item.id)}`}
      onClick={() => onOpen?.(item.id)}
    >
      <span className="path-dot" aria-hidden="true">
        <DotMark state={state} />
      </span>
      <span className="hv-text">
        {withTitle && <span className="hv-title">{unitTitle(item.unit)}</span>}
        <span className="hv-meta">
          <span className="hv-stage">
            {statusWords(item)}
            <span className="sep"> ·</span>
          </span>{" "}
          <span className="nw">
            <time dateTime={item.started_at}>
              {formatWhen(item.started_at)}
              {isInProgress(item) && " 시작"}
            </time>
          </span>
        </span>
        {note && <span className="hv-note">{note}</span>}
      </span>
      <Chevron />
    </Link>
  );
}

/** A unit whose tries all stopped before stage 1: words, not a link (F4). */
function NoResultHead({ card }: { card: HistoryUnitSummary }) {
  const { latest } = card;
  return (
    <div className="hv-row hv-row-none">
      <NoneDot />
      <span className="hv-text">
        <span className="hv-title">{unitTitle(card.unit)}</span>
        <span className="hv-meta">
          <span className="hv-stage">
            결과 없음<span className="sep"> ·</span>
          </span>{" "}
          <span>{noResultText}</span>
        </span>
        <span className="hv-note">
          {card.no_result_count > 1 &&
          card.no_result_first_at &&
          card.no_result_last_at ? (
            `결과 없는 시도 ${card.no_result_count}개 · ${formatDayRange(card.no_result_first_at, card.no_result_last_at)}`
          ) : (
            <time dateTime={latest.started_at}>
              {formatWhen(latest.started_at)} 시작
            </time>
          )}
        </span>
      </span>
    </div>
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

/** Small points for the unit's last results, oldest first (decorative). */
function Trail({ stages }: { stages: (string | null)[] }) {
  if (stages.length < 2) return null;
  return (
    <span className="hv-trail" aria-hidden="true">
      {stages.map((stage, index) => (
        <span key={index} className="hv-trail-step">
          {index > 0 && (
            <Icon size={12}>
              <path d="M5 12h14" />
              <path d="m13 6 6 6-6 6" />
            </Icon>
          )}
          <i className="path-mini" data-state={stageState(stage)} />
        </span>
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
  /** The first page arrived (or there was nothing to load). */
  loaded: boolean;
};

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
  onOpen?: (id: string) => void;
}) {
  const count = earlierCount(card);
  const regionId = `history-earlier-${card.unit.id}`;
  const label = `지난 시도 ${count}개`;
  const items = earlier?.items ?? [];
  const firstLoad = !!earlier?.loading && !earlier.loaded;
  return (
    <li className="hv-card" data-unit-id={card.unit.id}>
      {isNoResult(card.latest) ? (
        <NoResultHead card={card} />
      ) : (
        <HistoryRow item={card.latest} onOpen={onOpen} />
      )}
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
            <span>{open ? `${label} 접기` : label}</span>
            <Trail stages={card.stage_trail} />
            <span className="hv-chev">
              <Icon size={18}>
                <path d="m6 9 6 6 6-6" />
              </Icon>
            </span>
          </button>
          <div className="hv-earlier" id={regionId} hidden={!open}>
            {items.length > 0 && (
              <ul
                aria-label={`${card.unit.grade} ${card.unit.number}. ${card.unit.name} 지난 시도`}
              >
                {items.map((item) => (
                  <li key={item.id}>
                    <HistoryRow item={item} withTitle={false} onOpen={onOpen} />
                  </li>
                ))}
              </ul>
            )}
            {firstLoad && <p className="hv-earlier-status">불러오는 중…</p>}
            {earlier?.error && (
              <div className="hv-earlier-foot">
                <p className="hv-earlier-error">
                  지난 시도를 불러오지 못했어요. 인터넷 연결을 확인하고 다시
                  시도해 주세요.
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

/** Everything below the title once the cards have loaded. */
export function HistoryCards({
  cards,
  grade,
  onGrade,
  openIds = [],
  earlier = {},
  onToggle,
  onMore,
  onRetry,
  onOpen,
}: {
  cards: HistoryUnitSummary[];
  grade: GradeFilter;
  onGrade?: (grade: GradeFilter) => void;
  openIds?: number[];
  earlier?: Record<number, EarlierState>;
  onToggle?: (card: HistoryUnitSummary) => void;
  onMore?: (card: HistoryUnitSummary) => void;
  onRetry?: (card: HistoryUnitSummary) => void;
  onOpen?: (id: string) => void;
}) {
  const shown = filterCards(cards, grade);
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
        <ToggleButtonGroup
          label="학년"
          type="single"
          value={grade}
          onChange={(value) =>
            onGrade?.(grades.find((item) => item === value) ?? "all")
          }
          size="lg"
        >
          <ToggleButton value="all" label="전체" />
          {grades.map((item) => (
            <ToggleButton key={item} value={item} label={item} />
          ))}
        </ToggleButtonGroup>
      </div>
      <p className="hv-live" role="status" aria-live="polite">
        {shown.length
          ? `단원 ${shown.length}개`
          : `${grade === "all" ? "" : `${grade} `}기록이 아직 없어요`}
      </p>
      {shown.length > 0 && (
        <ul className="hv-cards" aria-label="단원별 기록">
          {shown.map((card) => (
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
    </>
  );
}
