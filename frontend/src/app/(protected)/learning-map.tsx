"use client";
import { Badge } from "@astryxdesign/core/Badge";
import { BottomSheet } from "@astryxdesign/core/BottomSheet";
import { Button } from "@astryxdesign/core/Button";
import {
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
  type ReactNode,
  type RefObject,
} from "react";
import type { Quota, Unit } from "@/lib/diagnosis-api";
import { layoutPath } from "@/lib/path-layout";
import { quotaName } from "@/lib/stage-names";
import { isPhoneNow, useIsPhone } from "@/lib/use-is-phone";
import {
  gradeProgress,
  progressLabels,
  unitProgress,
  grades,
  type DiagnosedStage,
  type Progress,
  type UnitMatch,
} from "@/lib/unit-progress";
import "./learning-map.css";

export type StartState = { unitId: number; restart: boolean } | null;
/** What a unit's buttons do; owned by `unit-selection.tsx`. */
export type UnitActions = {
  starting: StartState;
  /** The unit whose last start failed (its error sits above its button). */
  startError: number | null;
  start: (unit: Unit) => void;
  /** "처음부터 다시 풀기": asks first, then starts with `restart: true`. */
  restart: (unit: Unit) => void;
  /** Called when a unit is opened, so a stale start error can go (F14). */
  onSelect?: (unit: Unit) => void;
  /** Today's 개념 체크 are used up (F-14): starting only saves work. */
  quotaOut?: boolean;
  conflictNode: (unit: Unit) => ReactNode;
};
export type MapProps = UnitActions & {
  units: Unit[];
  grade: string;
  /** No diagnosis at all yet: the desktop panel explains how to pick (F8). */
  firstVisit?: boolean;
  /** Daily 개념 체크 limit for the first-visit guide; null when unlimited. */
  quotaLimit?: number | null;
  /** Search results (across grades) in place of the path (F3). */
  search?: UnitMatch[];
};

const badges: Partial<
  Record<Progress, "success" | "warning" | "error" | "info" | "neutral">
> = {
  deep: "success",
  basic: "warning",
  not_yet: "error",
  in_progress: "info",
  done_unknown: "neutral",
};
function Icon({ children, size = 20 }: { children: ReactNode; size?: number }) {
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
    >
      {children}
    </svg>
  );
}
/** The mark inside a path dot; half-filled "기본 이해" is drawn by CSS. */
export function DotMark({
  state,
  number,
}: {
  state: Progress;
  number?: number;
}) {
  if (state === "deep" || state === "done_unknown")
    return (
      <Icon>
        <path d="m5 12.5 4.5 4.5L19 7.5" />
      </Icon>
    );
  if (state === "not_yet")
    return (
      <Icon size={18}>
        <path d="M19.5 12a7.5 7.5 0 1 1-2.2-5.3" />
        <path d="M19.5 4v4h-4" />
      </Icon>
    );
  if (state === "in_progress")
    return (
      <Icon size={18}>
        <path d="M4 20h4L18.5 9.5l-4-4L4 16z" />
        <path d="m13 7 4 4" />
      </Icon>
    );
  if (state === "basic") return null;
  return <>{number}</>;
}
export function ArrowIcon() {
  return (
    <Icon>
      <path d="M5 12h14" />
      <path d="m13 6 6 6-6 6" />
    </Icon>
  );
}
function ResultIcon() {
  return (
    <Icon>
      <path d="M4 20V10" />
      <path d="M10 20V4" />
      <path d="M16 20v-7" />
      <path d="M3 20h18" />
    </Icon>
  );
}
function AlertIcon() {
  return (
    <Icon>
      <circle cx="12" cy="12" r="9" />
      <path d="M12 7v6" />
      <path d="M12 16.5v.01" />
    </Icon>
  );
}

const stageKeys: { stage: DiagnosedStage; label: string }[] = [
  { stage: "deep", label: progressLabels.deep },
  { stage: "basic", label: progressLabels.basic },
  { stage: "not_yet", label: progressLabels.not_yet },
  { stage: "done_unknown", label: progressLabels.done_unknown },
];
/**
 * Today's 개념 체크 (F-14): a small badge, warning colour at 1 or less, and
 * what one check is (F9). Hidden for exempt accounts.
 */
export function QuotaBadge({
  quota,
  quotaError = false,
}: {
  quota?: Quota | null;
  quotaError?: boolean;
}) {
  if (quotaError)
    return (
      <p className="quota-error">
        남은 {quotaName} 수를 불러오지 못했어요. 새로고침해 주세요.
      </p>
    );
  if (!quota || quota.unlimited || quota.remaining === null) return null;
  const remaining = quota.remaining;
  return (
    <span className="quota">
      <span
        className="quota-badge"
        data-low={remaining <= 1 ? "true" : undefined}
      >
        오늘 남은 {quotaName} {remaining}/{quota.limit}
      </span>
      {remaining <= 1 && (
        <span className="quota-hint">
          {remaining === 0
            ? "오늘은 풀어 두기만 돼요 · 내일 0시부터 제출할 수 있어요"
            : "1단계를 제출할 때 1번 써요"}
        </span>
      )}
    </span>
  );
}

/**
 * Progress for one grade (plan #56 decision 1): diagnosed units counted once,
 * a bar split by stage colour, the count per stage (empty stages dimmed,
 * F10), and the quota badge. On phones it stays short (F6).
 */
export function Summary({
  units,
  grade,
  quota,
  quotaError = false,
}: {
  units: Unit[];
  grade: string;
  quota?: Quota | null;
  quotaError?: boolean;
}) {
  const { total, diagnosed, counts, cells } = gradeProgress(units, grade);
  const shownKeys = stageKeys.filter(
    ({ stage }) => stage !== "done_unknown" || counts.done_unknown > 0,
  );
  return (
    <section className="home-summary" aria-label={`${grade} 진도`}>
      <div className="summary-head">
        <p className="summary-title">
          <strong>{grade}</strong> · {total}단원 중 {diagnosed}개 진단
        </p>
        <QuotaBadge quota={quota} quotaError={quotaError} />
      </div>
      <div
        className="stage-bar"
        role="img"
        aria-label={`${shownKeys
          .map(({ stage, label }) => `${label} ${counts[stage]}단원`)
          .join(", ")}, 진단 안 한 단원 ${total - diagnosed}개`}
        style={{
          gridTemplateColumns: `repeat(${Math.max(total, 1)}, minmax(0, 1fr))`,
        }}
      >
        {Array.from({ length: total }, (_, index) => (
          <i key={index} data-stage={cells[index]} />
        ))}
      </div>
      {diagnosed > 0 && (
        <ul className="stage-key" aria-hidden="true">
          {shownKeys.map(({ stage, label }) => (
            <li
              key={stage}
              data-zero={counts[stage] === 0 ? "true" : undefined}
            >
              <i data-stage={stage} />
              {label} {counts[stage]}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

/**
 * "풀던 단원" + 이어서 풀기: always on phones (decision 5); on desktop only
 * when the unit is in another grade than the one shown (F16), or always
 * (`always`, the history page, plan #58 F9).
 */
export function ResumeBand({
  unit,
  grade,
  always = false,
}: {
  unit: Pick<Unit, "grade" | "number" | "name" | "in_progress_diagnosis_id">;
  grade?: string;
  always?: boolean;
}) {
  return (
    <section
      className="resume-band"
      aria-label="이어서 풀기"
      data-other-grade={always || unit.grade !== grade ? "true" : undefined}
    >
      <p>
        <span className="resume-key">풀던 단원:</span>{" "}
        <strong>
          {unit.grade} {unit.number}. {unit.name}
        </strong>
      </p>
      <Button
        label="이어서 풀기"
        icon={<ArrowIcon />}
        variant="primary"
        size="lg"
        href={`/diagnoses/${unit.in_progress_diagnosis_id}`}
      />
    </section>
  );
}

const shownConcepts = 5;
/** Concept names as plain text (F25), five first and the rest on request. */
function ConceptList({ concepts }: { concepts: string[] }) {
  const [open, setOpen] = useState(false);
  const listId = useId();
  if (!concepts.length) return null;
  const rest = concepts.length - shownConcepts;
  const shown = open ? concepts : concepts.slice(0, shownConcepts);
  return (
    <section className="concept-section" aria-label="주요 개념">
      <h4>주요 개념</h4>
      <ul id={listId}>
        {shown.map((concept, index) => (
          <li key={`${index}-${concept}`}>{concept}</li>
        ))}
      </ul>
      {rest > 0 && (
        <button
          type="button"
          className="concept-more"
          aria-expanded={open}
          aria-controls={listId}
          onClick={() => setOpen(!open)}
        >
          {open ? "접기" : `${rest}개 더 보기`}
          <Icon size={18}>
            <path d={open ? "m6 15 6-6 6 6" : "m6 9 6 6 6-6"} />
          </Icon>
        </button>
      )}
    </section>
  );
}

function StateBadge({ state }: { state: Progress }) {
  const variant = badges[state];
  return (
    <p className="learning-state">
      {variant ? (
        <Badge label={progressLabels[state]} variant={variant} />
      ) : (
        <span className="learning-state-plain">{progressLabels[state]}</span>
      )}
    </p>
  );
}

/**
 * One unit's details: name and stage, then the actions right under them
 * (F3), then the concepts. Used by the desktop panel and the phone sheet.
 */
export function Details({
  unit,
  actions,
  headingRef,
}: {
  unit: Unit;
  actions: UnitActions;
  headingRef?: RefObject<HTMLHeadingElement | null>;
}) {
  const state = unitProgress(unit);
  const resume = unit.in_progress_diagnosis_id;
  const result = unit.latest_result;
  const busy = actions.starting !== null;
  const pressed =
    actions.starting?.unitId === unit.id && !actions.starting.restart;
  const restarting =
    actions.starting?.unitId === unit.id && actions.starting.restart;
  const failed = actions.startError === unit.id;
  const errorRef = useRef<HTMLParagraphElement>(null);
  useEffect(() => {
    if (failed) errorRef.current?.focus({ preventScroll: false });
  }, [failed]);
  const unavailable = unit.status === "unavailable" && !result;
  const label = resume
    ? "이어서 풀기"
    : unavailable
      ? "준비 중"
      : pressed
        ? "시작하는 중…"
        : result
          ? "다시 진단하기"
          : "진단 시작하기";
  // A student whose last result was low sees that result first, as heavy as
  // the main button (F10); the main button keeps its name.
  const resultFirst = !!result && (state === "basic" || state === "not_yet");
  const lastStage = resume && result ? (result.unit_stage ?? "완료") : null;
  const main = (
    <Button
      key="main"
      label={label}
      icon={<ArrowIcon />}
      variant="primary"
      size="lg"
      width="100%"
      isLoading={pressed}
      isDisabled={!resume && (busy || unavailable)}
      {...(resume
        ? { href: `/diagnoses/${resume}` }
        : { onClick: () => actions.start(unit) })}
    />
  );
  const resultButton = result && (
    <Button
      key="result"
      label="결과 보기"
      icon={<ResultIcon />}
      variant={resultFirst ? "primary" : "secondary"}
      size="lg"
      width="100%"
      href={`/diagnoses/${result.diagnosis_id}`}
    />
  );
  return (
    <>
      <div className="learning-info">
        <h3 tabIndex={-1} ref={headingRef}>
          {unit.number}. {unit.name}
        </h3>
        <p>{unit.publisher} 기준</p>
        {unit.status === "partial" && <p>이 단원은 일부 내용만 진단해요</p>}
        <StateBadge state={state} />
        {lastStage && <p className="last-result">지난 결과: {lastStage}</p>}
        {unavailable && (
          <p className="unavailable-note" role="status">
            아직 문제를 준비하고 있어요
          </p>
        )}
      </div>
      {failed && (
        <p className="start-error" role="alert" tabIndex={-1} ref={errorRef}>
          <AlertIcon />
          <span>진단을 시작하지 못했어요. 다시 시도해 주세요.</span>
        </p>
      )}
      {actions.quotaOut && !resume && !unavailable && (
        <p className="quota-out-note">
          오늘은 풀어 두기만 돼요 · 내일 0시부터 제출할 수 있어요
        </p>
      )}
      <div className="learning-actions">
        {resultFirst ? [resultButton, main] : [main, resultButton]}
      </div>
      {resume && (
        <button
          type="button"
          className="restart-link"
          disabled={busy}
          aria-busy={restarting || undefined}
          onClick={() => actions.restart(unit)}
        >
          {restarting ? "시작하는 중…" : "처음부터 다시 풀기"}
        </button>
      )}
      {actions.conflictNode(unit)}
      <ConceptList concepts={unit.concepts} />
    </>
  );
}

/** The small stage point used by the path and the search rows. */
function StatePoint({ unit }: { unit: Unit }) {
  return (
    <span className="path-dot" aria-hidden="true">
      <DotMark state={unitProgress(unit)} number={unit.number} />
    </span>
  );
}

/**
 * Search results (F3): each row is one button with the path's stage point;
 * it opens the same details as the path. No start buttons in the list.
 */
function SearchList({
  matches,
  selectedId,
  onSelect,
  nodeRefs,
}: {
  matches: UnitMatch[];
  selectedId: number | null;
  onSelect: (unit: Unit, node: HTMLButtonElement) => void;
  nodeRefs: RefObject<Map<number, HTMLButtonElement>>;
}) {
  return (
    <section className="search-results" aria-label="검색 결과">
      {grades.map((grade) => {
        const group = matches.filter(({ unit }) => unit.grade === grade);
        if (!group.length) return null;
        return (
          <section key={grade} className="search-group" aria-label={grade}>
            <h3>{grade}</h3>
            <ul>
              {group.map(({ unit, concept }) => {
                const state = unitProgress(unit);
                return (
                  <li key={unit.id}>
                    <button
                      ref={(node) => {
                        if (node) nodeRefs.current.set(unit.id, node);
                        else nodeRefs.current.delete(unit.id);
                      }}
                      type="button"
                      className="search-node"
                      data-state={state}
                      aria-current={selectedId === unit.id ? "true" : undefined}
                      aria-disabled={state === "unavailable" || undefined}
                      onClick={(event) => onSelect(unit, event.currentTarget)}
                    >
                      <StatePoint unit={unit} />
                      <span className="search-text">
                        <span className="search-name">
                          {unit.number}. {unit.name}
                        </span>
                        <span className="search-meta">
                          {progressLabels[state]}
                          {concept && ` · 개념 “${concept}”에서 찾았어요`}
                        </span>
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
          </section>
        );
      })}
    </section>
  );
}

/**
 * The path (plan #56 decision 6, "A1+A2 주안"): every unit is one real button
 * (dot + name + stage word); one soft band runs through the dots and deepens
 * around the selected unit. `layoutPath` measures and places it.
 */
function PathPlot({
  units,
  grade,
  selectedId,
  onSelect,
  nodeRefs,
  phone,
}: {
  units: Unit[];
  grade: string;
  selectedId: number | null;
  onSelect: (unit: Unit, node: HTMLButtonElement) => void;
  nodeRefs: RefObject<Map<number, HTMLButtonElement>>;
  phone: boolean;
}) {
  const plotRef = useRef<HTMLDivElement>(null);
  const id = useId().replace(/[^a-zA-Z0-9_-]/g, "");
  useLayoutEffect(() => {
    const plot = plotRef.current;
    if (!plot) return;
    let width = 0;
    const run = () => {
      width = plot.clientWidth;
      layoutPath(plot);
    };
    run();
    let active = true;
    void document.fonts?.ready.then(() => {
      if (active) run();
    });
    if (typeof ResizeObserver === "undefined")
      return () => {
        active = false;
      };
    // The plot's own height is set by the layout, so only width changes
    // (rotation, sidebar breakpoint) lay it out again.
    const observer = new ResizeObserver(() => {
      if (plot.clientWidth !== width) run();
    });
    observer.observe(plot);
    return () => {
      active = false;
      observer.disconnect();
    };
  }, [units]);
  useLayoutEffect(() => {
    if (plotRef.current) layoutPath(plotRef.current);
  }, [selectedId]);
  return (
    <section className="path-card" aria-labelledby={`${id}-title`}>
      {/* The grade is in the tabs and the summary; the heading stays for
          screen readers only (F6, F19). */}
      <h2 className="path-title visually-hidden" id={`${id}-title`}>
        {grade} 단원
      </h2>
      {/* The path is a picture, not an order (F12). */}
      <p className="path-hint">아무 단원부터 해도 돼요</p>
      <div className="path-plot" ref={plotRef}>
        <svg aria-hidden="true" focusable="false">
          <defs>
            <linearGradient
              id={`${id}-fade-g`}
              className="path-fade-g"
              gradientUnits="userSpaceOnUse"
              x1="0"
              x2="0"
            >
              <stop offset="0" stopColor="#fff" stopOpacity="0" />
              <stop className="path-f1" offset="0.06" stopColor="#fff" />
              <stop className="path-f2" offset="0.94" stopColor="#fff" />
              <stop offset="1" stopColor="#fff" stopOpacity="0" />
            </linearGradient>
            <mask id={`${id}-fade`} maskUnits="userSpaceOnUse">
              <rect className="path-fade-r" fill={`url(#${id}-fade-g)`} />
            </mask>
            <radialGradient id={`${id}-glow-g`}>
              <stop offset="0" stopColor="#fff" />
              <stop offset="0.45" stopColor="#fff" stopOpacity="0.85" />
              <stop offset="1" stopColor="#fff" stopOpacity="0" />
            </radialGradient>
            <mask id={`${id}-glow`} maskUnits="userSpaceOnUse">
              <circle className="path-glow" r="0" fill={`url(#${id}-glow-g)`} />
            </mask>
          </defs>
          <g mask={`url(#${id}-fade)`}>
            <path className="path-band" d="" />
            <path className="path-hi" d="" mask={`url(#${id}-glow)`} />
          </g>
        </svg>
        <ol className="path-list">
          {units.map((unit) => {
            const state = unitProgress(unit);
            return (
              <li
                key={unit.id}
                className="learning-row path-row"
                data-state={state}
              >
                <button
                  ref={(node) => {
                    if (node) nodeRefs.current.set(unit.id, node);
                    else nodeRefs.current.delete(unit.id);
                  }}
                  type="button"
                  className="path-node"
                  data-state={state}
                  aria-label={`${unit.number}. ${unit.name}, ${progressLabels[state]}`}
                  aria-current={selectedId === unit.id ? "true" : undefined}
                  aria-controls={phone ? undefined : "unit-details"}
                  // Focusable and readable; opening it says it is not
                  // ready yet (F18).
                  aria-disabled={state === "unavailable" || undefined}
                  onClick={(event) => onSelect(unit, event.currentTarget)}
                >
                  <StatePoint unit={unit} />
                  <span className="path-text" aria-hidden="true">
                    <span className="path-name">
                      {unit.number}. {unit.name}
                    </span>
                    <span className="path-state">
                      {/* A small copy of the point beside the words, so a
                          far dot and its name still read together (F20). */}
                      <i className="path-mini" data-state={state} />
                      {progressLabels[state]}
                    </span>
                  </span>
                </button>
              </li>
            );
          })}
        </ol>
      </div>
    </section>
  );
}

/**
 * Phone details (F14): Astryx BottomSheet, a real modal: scrim, focus kept
 * inside, Escape, a tap outside or the close button closes it, and focus
 * returns to the unit that opened it.
 */
export function UnitSheet({
  unit,
  onClose,
  returnRef,
  children,
}: {
  unit: Unit | null;
  onClose: () => void;
  returnRef?: RefObject<HTMLElement | null>;
  children: ReactNode;
}) {
  return (
    <BottomSheet
      isOpen={!!unit}
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
      finalFocusRef={returnRef}
      label={unit ? `${unit.number}. ${unit.name}` : "단원 내용"}
      height="hug"
    >
      {unit && (
        <section
          id="unit-details"
          aria-label="단원 내용"
          className="unit-sheet"
        >
          <button
            type="button"
            className="sheet-close"
            aria-label="닫기"
            onClick={onClose}
          >
            <Icon size={22}>
              <path d="M6 6l12 12M18 6 6 18" />
            </Icon>
          </button>
          {children}
        </section>
      )}
    </BottomSheet>
  );
}

/** The desktop panel before a unit is chosen (F8 on a first visit). */
function Placeholder({
  firstVisit,
  quotaLimit,
  searching,
}: {
  firstVisit: boolean;
  quotaLimit: number | null;
  searching: boolean;
}) {
  if (!firstVisit || searching)
    return (
      <p className="path-placeholder">
        {searching
          ? "결과를 누르면 내용이 여기에 보여요"
          : "단원을 누르면 내용이 여기에 보여요"}
      </p>
    );
  return (
    <section className="path-guide" aria-label="단원 고르는 법">
      <h3>어떤 단원부터 할까요?</h3>
      <ul>
        <li>학교에서 지금 배우는 단원이나 헷갈리는 단원을 골라요.</li>
        <li>
          1단계 기본 문제를 풀고, 통과한 개념만 2단계 심화 문제로 한 번 더
          확인해요.
        </li>
        {quotaLimit !== null && (
          <li>
            {quotaName}(1단계 채점)는 하루 {quotaLimit}번까지 받을 수 있어요.
          </li>
        )}
      </ul>
    </section>
  );
}

export default function LearningMap(props: MapProps) {
  const phone = useIsPhone();
  // Desktop opens on the unit being solved when its grade is shown (decision
  // 5); phones start with the sheet closed. The map mounts in the browser
  // after the units load.
  const [selectedId, setSelectedId] = useState<number | null>(() =>
    isPhoneNow() || props.search
      ? null
      : (props.units.find((unit) => unit.in_progress_diagnosis_id)?.id ?? null),
  );
  const nodeRefs = useRef(new Map<number, HTMLButtonElement>());
  const headingRef = useRef<HTMLHeadingElement>(null);
  const returnRef = useRef<HTMLElement | null>(null);
  const [focusPanel, setFocusPanel] = useState(0);
  const selected = props.units.find((unit) => unit.id === selectedId);
  useEffect(() => {
    // After a click, move focus to the panel title (F19) or the sheet title.
    // A frame later, so the sheet's own open focus does not override it.
    if (!focusPanel) return;
    const frame = requestAnimationFrame(() =>
      headingRef.current?.focus({ preventScroll: true }),
    );
    return () => cancelAnimationFrame(frame);
  }, [focusPanel]);
  function select(unit: Unit, node: HTMLButtonElement) {
    returnRef.current = node;
    if (unit.id !== selectedId) props.onSelect?.(unit);
    setSelectedId(unit.id);
    setFocusPanel((count) => count + 1);
  }
  function close() {
    const id = selectedId;
    setSelectedId(null);
    if (id !== null) nodeRefs.current.get(id)?.focus();
  }
  const details = selected && (
    <Details unit={selected} actions={props} headingRef={headingRef} />
  );
  return (
    <div
      className="path-layout"
      onKeyDown={(event) => {
        // Desktop panel: Escape closes it and returns to the unit. The phone
        // sheet handles its own Escape.
        if (phone || event.key !== "Escape" || event.defaultPrevented) return;
        if (selected) {
          event.stopPropagation();
          close();
        }
      }}
    >
      {props.search ? (
        <SearchList
          matches={props.search}
          selectedId={selectedId}
          onSelect={select}
          nodeRefs={nodeRefs}
        />
      ) : (
        <PathPlot
          units={props.units}
          grade={props.grade}
          selectedId={selectedId}
          onSelect={select}
          nodeRefs={nodeRefs}
          phone={phone}
        />
      )}
      {phone ? (
        <UnitSheet
          unit={selected ?? null}
          onClose={() => setSelectedId(null)}
          returnRef={returnRef}
        >
          {details}
        </UnitSheet>
      ) : (
        <section
          id="unit-details"
          aria-label="단원 내용"
          className={`path-panel${selected ? " is-open" : ""}`}
        >
          {details || (
            <Placeholder
              firstVisit={!!props.firstVisit}
              quotaLimit={props.quotaLimit ?? null}
              searching={!!props.search}
            />
          )}
        </section>
      )}
    </div>
  );
}
