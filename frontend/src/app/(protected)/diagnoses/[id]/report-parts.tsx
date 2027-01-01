import { Button } from "@astryxdesign/core/Button";
import Mascot, { type MascotMood } from "@/components/mascot";
import { MathText } from "@/components/math-text";
import type { Item, Report } from "@/lib/diagnosis-api";
import { shownMisconception } from "@/lib/report-tone";
import {
  closingLines,
  closingSecond,
  conceptItems,
  failureWords,
  isUnmeasured,
  nextSteps,
  orderedConcepts,
  resultOf,
  resultWords,
  scopeSentence,
  shortPosition,
  shownSections,
  stageKey,
  verdictText,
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
const endMood: Record<StageKey, MascotMood> = {
  deep: "pointing",
  basic: "waving",
  notyet: "waving",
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
        <dd>기본 문제는 해냈고, 심화 문제에서 더 다질 부분이 있어요.</dd>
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

/** "이해도 리포트" and the one line under it; the h1 takes focus (F6). */
export function ReportName({ info }: { info: string }) {
  return (
    <div className="rp-name">
      <h1 tabIndex={-1}>이해도 리포트</h1>
      <p>{info}</p>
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
                <ResultMark kind={result} />
              </a>
            );
          })}
        </div>
      )}
      {concept.misconceptions.length > 0 && (
        <div className="rp-mis">
          <b>이렇게 생각했을 수 있어요</b>
          {concept.misconceptions.map((text, index) => (
            <p key={index}>
              <MathText text={shownMisconception(text)} />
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
}: {
  report: Report;
  items: Item[];
  onPick: (id: number) => void;
}) {
  return (
    <section className="rp-sec" aria-labelledby="rp-c-h">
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

/** The AI text (F8, F9) and the first way on (F1). */
export function ReportSide({
  report,
  onResults,
}: {
  report: Report;
  onResults: () => void;
}) {
  const shown = shownSections(report);
  const steps = nextSteps(report.text.next_steps);
  return (
    <div className="rp-side">
      {shown.notUnderstood && (
        <section className="rp-sec">
          <h2 className="rp-h">이해하지 못한 부분</h2>
          <p>
            <MathText text={report.text.not_understood} />
          </p>
        </section>
      )}
      {shown.misconceptions && (
        <section className="rp-sec">
          <h2 className="rp-h">헷갈렸을 수 있는 부분</h2>
          <p>
            <MathText text={report.text.misconception_explanations} />
          </p>
        </section>
      )}
      {shown.nextSteps && (
        <section className="rp-next" aria-labelledby="rp-next-h">
          <h2 className="rp-h" id="rp-next-h">
            다음 학습 방향
          </h2>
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
            <p>
              <MathText text={report.text.next_steps} />
            </p>
          )}
        </section>
      )}
      <div className="rp-actions">
        <Button label="다음 단원 고르기" variant="primary" size="lg" href="/" />
        <Button label="문제별 결과 보기" size="lg" onClick={onResults} />
      </div>
    </div>
  );
}

/** The page's end (F1): the mascot, one line, the next thing to do. */
export function ReportClosing({
  stage,
  from,
}: {
  stage: string | null;
  from: ReportFrom;
}) {
  const key = stageKey(stage) ?? "notyet";
  const second = closingSecond[from];
  return (
    <section className="rp-end" aria-label="리포트 끝">
      <Mascot mood={endMood[key]} size={104} />
      <div className="rp-end-text">
        <p>{closingLines[key]}</p>
        <div className="rp-actions">
          <Button
            label="다음 단원 고르기"
            variant="primary"
            size="lg"
            href="/"
          />
          <Button label={second.label} size="lg" href={second.href} />
        </div>
      </div>
    </section>
  );
}

/** F15: writing, the same height as a failure (F22). */
export function ReportWaiting({ onResults }: { onResults: () => void }) {
  return (
    <div className="rp-wait" role="status">
      <Mascot mood="thinking" size={96} />
      <div>
        <h2>리포트를 쓰고 있어요</h2>
        <p>풀이를 살펴보고 있어요. 잠시만 기다려 주세요.</p>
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
}: {
  failure: ReportFailure;
  action: () => void;
  boxRef?: React.Ref<HTMLDivElement>;
}) {
  const words = failureWords[failure];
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
