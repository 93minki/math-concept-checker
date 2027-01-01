import { Button } from "@astryxdesign/core/Button";
import { useLayoutEffect, useRef } from "react";
import Mascot, { type MascotMood } from "@/components/mascot";
import { MathText } from "@/components/math-text";
import type { Item, Report } from "@/lib/diagnosis-api";
import { shownMisconceptions } from "@/lib/report-tone";
import {
  closingPlan,
  closingSecond,
  conceptItems,
  failureText,
  isUnmeasured,
  nextSteps,
  orderedConcepts,
  resultOf,
  resultWords,
  reviewLabel,
  scopeSentence,
  shortPosition,
  shownSections,
  stageKey,
  verdictText,
  type ClosingKey,
  type Concept,
  type ReportFailure,
  type ReportFrom,
  type StageKey,
} from "@/lib/report-text";
import { stageNames } from "@/lib/stage-names";
import { AlertIcon, DownIcon, ResultMark } from "./solve-icons";

/**
 * 리포트 화면의 부품 (plan #66, mockup experiments/report-mockups/
 * report.html). report-view.tsx puts them together.
 */

const stageName: Record<StageKey, string> = {
  deep: stageNames.deep,
  basic: stageNames.basic,
  notyet: stageNames.notYet,
};
/** F7: the verdict's mascot (깊이 = 반가움, 기본 = 가리키기, 아직 = 생각). */
const headMood: Record<StageKey, MascotMood> = {
  deep: "waving",
  basic: "pointing",
  notyet: "thinking",
};
const endMood: Record<ClosingKey, MascotMood> = {
  deep: "pointing",
  basic: "waving",
  notyet: "waving",
  none: "pointing",
};

/** Three cells, filled by stage; the empty ones are a 3:1 outline (F14). */
export function StageCells({
  stage,
  mini = false,
  label,
}: {
  stage: StageKey | null;
  mini?: boolean;
  /** Read out instead of the cells (the unit's bar); none: hidden. */
  label?: string;
}) {
  return (
    <span
      className={mini ? "rp-mini" : "rp-bar"}
      data-stage={stage ?? "none"}
      {...(label
        ? { role: "img", "aria-label": label }
        : { "aria-hidden": true })}
    >
      <i />
      <i />
      <i />
    </span>
  );
}

/** F13: how to read the stages, folded. */
export function StageHow() {
  return (
    <details className="rp-how">
      <summary>
        단계 보는 법
        <DownIcon />
      </summary>
      <dl>
        <dt>
          <StageCells stage="deep" mini />
          {stageNames.deep}
        </dt>
        <dd>기본 문제와 심화 문제를 모두 해냈어요.</dd>
        <dt>
          <StageCells stage="basic" mini />
          {stageNames.basic}
        </dt>
        {/* Re-critique F16: 기본 이해 is also 심화 not solved. */}
        <dd>
          기본 문제는 해냈어요. 심화 문제에서 다시 볼 부분이 있거나, 심화 문제를
          풀지 않았어요.
        </dd>
        <dt>
          <StageCells stage="notyet" mini />
          {stageNames.notYet}
        </dt>
        <dd>기본 문제에서 다시 볼 부분이 있어요.</dd>
        <dt>이번엔 문제가 없었어요</dt>
        <dd>
          이 개념은 아직 준비된 문제가 없어 이번 진단에서 재지 않았어요. 단원
          단계에도 넣지 않았어요.
        </dd>
      </dl>
      <p className="rp-note">
        개념 단계는 그 개념 문제들의 결과를 모아서 정하고, 단원 단계는 측정한
        개념들을 모아서 정해요.
      </p>
    </details>
  );
}

/**
 * The info line's end as one group (re-critique F18): "12월 13일 오전
 * 10:00에 시작 · 완료" moves to a phone's next line as a whole, and its
 * last words ("시작 · 완료") never break, so "완료" is never alone.
 */
function InfoTail({ parts }: { parts: string[] }) {
  const words = parts.join(" · ").split(" ");
  const at = words.indexOf("·");
  // "…에 시작 · 완료": the word before the first "·" to the word after it.
  const from = at > 0 ? at - 1 : words.length;
  const to = at > 0 ? at + 2 : words.length;
  const before = words.slice(0, from).join(" ");
  const kept = words.slice(from, to).join(" ");
  const after = words.slice(to).join(" ");
  return (
    <span className="rp-when">
      {before}
      {before && kept ? " " : ""}
      {kept && <span className="rp-nowrap">{kept}</span>}
      {after && ` ${after}`}
    </span>
  );
}

/** "이해도 리포트" and the one line under it; the h1 takes focus (F6). */
export function ReportName({ info }: { info: string }) {
  const parts = info.split(" · ");
  return (
    <div className="rp-name">
      <h1 tabIndex={-1}>이해도 리포트</h1>
      <p>
        {parts.length > 2 ? (
          <>
            {parts.slice(0, 2).join(" · ")} ·{" "}
            <InfoTail parts={parts.slice(2)} />
          </>
        ) : (
          info
        )}
      </p>
    </div>
  );
}

/**
 * The verdict head (F2, F3, F7, F13, F16). While the report is written or
 * failed, only the name: the h1 stays the same element, so the focus it
 * took on arrival (F6) is kept when the verdict comes.
 */
export function ReportHead({
  report,
  unit,
  info,
  note,
}: {
  report: Report | null;
  unit: string;
  info: string;
  /** The diagnosis ended early (기간 만료, 직접 끝냄). */
  note: string | null;
}) {
  const stage = report ? stageKey(report.unit_stage) : null;
  const scope = report ? scopeSentence(report.concepts) : null;
  return (
    <header
      className="rp-head"
      aria-labelledby={report ? "rp-verdict" : undefined}
    >
      <ReportName info={info} />
      {report && scope && (
        <>
          <h2 className="rp-verdict" id="rp-verdict">
            {verdictText(unit, report.unit_stage)}
          </h2>
          {stage && (
            <div className="rp-stage">
              <StageCells
                stage={stage}
                label={`단원 이해 단계: ${stageName[stage]}`}
              />
              <strong aria-hidden="true">{stageName[stage]}</strong>
            </div>
          )}
          <p className="rp-scope">
            {scope.lead}
            {scope.focus && (
              <>
                <br />
                <b>{scope.focus.label}</b> {scope.focus.names}
              </>
            )}
            {scope.unmeasured && (
              <>
                <br />
                {scope.unmeasured}
              </>
            )}
          </p>
          {note && <p className="rp-note">{note}</p>}
          <StageHow />
          <Mascot mood={stage ? headMood[stage] : "thinking"} size={148} />
        </>
      )}
    </header>
  );
}

function ConceptRow({
  concept,
  items,
  onPick,
}: {
  concept: Concept;
  items: Item[];
  onPick: (id: number) => void;
}) {
  const stage = stageKey(concept.stage);
  const unmeasured = isUnmeasured(concept);
  const linked = conceptItems(concept, items);
  const note = concept.deep_not_attempted
    ? "심화 문제는 풀지 않았어요"
    : concept.deep_not_measured
      ? "심화 문제는 아직 준비 중이에요"
      : null;
  return (
    <li className="rp-concept" data-stage={unmeasured ? "none" : stage}>
      <h3>{concept.name}</h3>
      {unmeasured || !stage ? (
        <span className="rp-cstage">이번엔 문제가 없었어요</span>
      ) : (
        <span className="rp-cstage">
          <StageCells stage={stage} mini />
          {stageName[stage]}
        </span>
      )}
      {!unmeasured && note && <p className="rp-cnote">{note}</p>}
      {linked.length > 0 && (
        <div className="rp-evid">
          <span>관련 문제</span>
          {linked.map((item) => {
            const result = resultOf(item);
            return (
              <a
                key={item.id}
                href="#rp-results"
                data-r={result}
                aria-label={`${shortPosition(item)}, ${resultWords[result]}, 그 문제로`}
                onClick={(event) => {
                  event.preventDefault();
                  onPick(item.id);
                }}
              >
                {shortPosition(item)}
                {/* Re-critique F20: not answered says so in words. */}
                {result === "none" ? (
                  <span className="rp-evid-none">안 풂</span>
                ) : (
                  <ResultMark kind={result} />
                )}
              </a>
            );
          })}
        </div>
      )}
      {concept.misconceptions.length > 0 && (
        <div className="rp-mis">
          <b>이렇게 생각했을 수 있어요</b>
          {shownMisconceptions(concept.misconceptions).map((text, index) => (
            <p key={index}>
              <MathText text={text} />
            </p>
          ))}
        </div>
      )}
    </li>
  );
}

/** 개념별 이해 (F4, F6, F13, F20): one card, one row per concept. */
export function ConceptList({
  report,
  items,
  onPick,
  onResults,
}: {
  report: Report;
  items: Item[];
  onPick: (id: number) => void;
  onResults: () => void;
}) {
  return (
    <section className="rp-sec rp-concept-sec" aria-labelledby="rp-c-h">
      {/* Re-critique F9: past the concepts' question links in one Tab. */}
      <a
        className="rp-skip"
        href="#rp-results"
        onClick={(event) => {
          event.preventDefault();
          onResults();
        }}
      >
        문제별 결과로 건너뛰기
      </a>
      <h2 className="rp-h" id="rp-c-h">
        개념별 이해
      </h2>
      <ul className="rp-concepts">
        {orderedConcepts(report.concepts).map((concept, index) => (
          <ConceptRow
            key={`${concept.name}-${index}`}
            concept={concept}
            items={items}
            onPick={onPick}
          />
        ))}
      </ul>
    </section>
  );
}

/**
 * The main buttons (F1, re-critique F2): to review the first wrong
 * question when the stage says to look again, else the next unit.
 */
function EndActions({
  first,
  onReview,
  onResults,
  back,
}: {
  first: "review" | "next";
  onReview: () => void;
  /** The summary's end: "문제별 결과 보기" second. */
  onResults?: () => void;
  /** The page's end: the way back last. */
  back?: { href: string; label: string };
}) {
  return (
    <div className="rp-actions">
      {first === "review" ? (
        <>
          <Button
            label={reviewLabel}
            variant="primary"
            size="lg"
            onClick={onReview}
          />
          <Button label="다음 단원 고르기" size="lg" href="/" />
        </>
      ) : (
        <>
          <Button
            label="다음 단원 고르기"
            variant="primary"
            size="lg"
            href="/"
          />
          {onResults && (
            <Button label="문제별 결과 보기" size="lg" onClick={onResults} />
          )}
        </>
      )}
      {back && <Button label={back.label} size="lg" href={back.href} />}
    </div>
  );
}

/**
 * The AI text (F8, F9) and the first way on (F1). Re-critique F5: the
 * misconceptions are shown in their concepts only, so the AI's paragraphs
 * about what was missed and what was confused are folded into one
 * "자세한 설명" (still there, F-08), and only the next steps stay open.
 */
export function ReportSide({
  report,
  wrong,
  onReview,
  onResults,
}: {
  report: Report;
  /** How many questions were wrong (re-critique F2). */
  wrong: number;
  onReview: () => void;
  onResults: () => void;
}) {
  const shown = shownSections(report);
  const { notes, steps } = nextSteps(report.text.next_steps);
  const plan = closingPlan(report.unit_stage, wrong);
  return (
    <div className="rp-side">
      {shown.nextSteps && (
        <section className="rp-next" aria-labelledby="rp-next-h">
          <h2 className="rp-h" id="rp-next-h">
            다음 학습 방향
          </h2>
          {notes.map((note, index) => (
            <p key={index} className="rp-next-note">
              <MathText text={note} />
            </p>
          ))}
          {steps.length > 1 ? (
            <ol>
              {steps.map((step, index) => (
                <li key={index}>
                  <span>
                    <MathText text={step} />
                  </span>
                </li>
              ))}
            </ol>
          ) : (
            steps.map((step, index) => (
              <p key={index}>
                <MathText text={step} />
              </p>
            ))
          )}
        </section>
      )}
      {(shown.notUnderstood || shown.misconceptions) && (
        <details className="rp-more">
          <summary>
            자세한 설명
            <DownIcon />
          </summary>
          {shown.notUnderstood && (
            <section>
              <h3>이해하지 못한 부분</h3>
              <p>
                <MathText text={report.text.not_understood} />
              </p>
            </section>
          )}
          {shown.misconceptions && (
            <section>
              <h3>헷갈렸을 수 있는 부분</h3>
              <p>
                <MathText text={report.text.misconception_explanations} />
              </p>
            </section>
          )}
        </details>
      )}
      <EndActions
        first={plan.first}
        onReview={onReview}
        onResults={onResults}
      />
    </div>
  );
}

/** The page's end (F1, re-critique F2, F14): the mascot, one line, the next thing to do. */
export function ReportClosing({
  stage,
  wrong,
  from,
  onReview,
}: {
  stage: string | null;
  wrong: number;
  from: ReportFrom;
  onReview: () => void;
}) {
  const plan = closingPlan(stage, wrong);
  return (
    <section className="rp-end" aria-label="리포트 끝">
      <Mascot mood={endMood[plan.key]} size={104} />
      <div className="rp-end-text">
        <p>{plan.line}</p>
        <EndActions
          first={plan.first}
          onReview={onReview}
          back={closingSecond[from]}
        />
      </div>
    </section>
  );
}

/**
 * While the report is written (F1): the summary's place is kept, a quiet
 * outline down to the first screen's bottom, so the results start just
 * below it. The report then pushes them further down (off screen, no
 * shift) or, when short, lifts them only into the first screen's last
 * strip (a shift far under 0.05).
 */
export function ReportHold() {
  const ref = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const hold = ref.current;
    if (!hold) return;
    const top = hold.getBoundingClientRect().top + window.scrollY;
    hold.style.minHeight = `${Math.max(0, window.innerHeight - top)}px`;
  }, []);
  return (
    <div className="rp-hold" aria-hidden="true" ref={ref}>
      <i />
      <i />
      <i />
    </div>
  );
}

/** F15: writing, the same height as a failure (F22). */
export function ReportWaiting({ onResults }: { onResults: () => void }) {
  return (
    <div className="rp-wait" role="status">
      <Mascot mood="thinking" size={96} />
      <div>
        <h2>리포트를 쓰고 있어요</h2>
        {/* Re-critique F12: DESIGN.md has no measured report time, so no
            number of seconds is promised. */}
        <p>풀이를 살펴보고 있어요. 조금 걸릴 수 있어요.</p>
        {/* A 44px link of its own, not a word inside the sentence. */}
        <a
          href="#rp-results"
          onClick={(event) => {
            event.preventDefault();
            onResults();
          }}
        >
          문제별 결과는 아래에서 먼저 볼 수 있어요
        </a>
      </div>
    </div>
  );
}

/** F12: what failed, by the server's code, and what to do. */
export function ReportFailureBox({
  failure,
  action,
  boxRef,
  retried = false,
}: {
  failure: ReportFailure;
  action: () => void;
  boxRef?: React.Ref<HTMLDivElement>;
  /** Re-critique F10: it failed again after "다시 시도". */
  retried?: boolean;
}) {
  const words = failureText(failure, retried);
  return (
    <div className="rp-fail" role="alert" tabIndex={-1} ref={boxRef}>
      <h2>
        <AlertIcon />
        {words.title}
      </h2>
      <p>{words.body}</p>
      <div className="rp-actions">
        <Button
          label={words.action}
          variant="primary"
          size="lg"
          onClick={action}
        />
      </div>
    </div>
  );
}
