"use client";
import { Button } from "@astryxdesign/core/Button";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { MathText } from "@/components/math-text";
import { ProblemText } from "@/components/problem-text";
import { Figure } from "@/components/figure";
import {
  ApiError,
  authRedirect,
  getDiagnosis,
  getReport,
  type Diagnosis,
  type Item,
  type Report,
} from "@/lib/diagnosis-api";
import { ChoiceNumber } from "@/components/choice-number";
import {
  ReportButton,
  ReportDialog,
  useReportDialog,
} from "@/components/report-button";
import { positionLabel } from "@/lib/report-format";
import { reportHeadLine } from "@/lib/history-format";
import {
  endedNote,
  resultOf,
  resultOrder,
  resultTag,
  spokenQuestion,
  verdictText,
  type ReportFailure,
  type ReportFrom,
} from "@/lib/report-text";
import ResultMap from "./result-map";
import {
  ConceptList,
  ReportClosing,
  ReportFailureBox,
  ReportHead,
  ReportSide,
  ReportWaiting,
} from "./report-parts";
import { ResultMark } from "./solve-icons";
import "./report.css";

/** F12: the server's code says which failure it is. */
export function failureOf(error: unknown): ReportFailure {
  if (!(error instanceof ApiError) || error.status !== 409) return "failed";
  const code =
    error.detail && typeof error.detail === "object" && "code" in error.detail
      ? error.detail.code
      : null;
  return code === "no_report" ? "no_report" : "answers_changed";
}

/** "중1 · 1단원 · 11월 13일에 시작 · 완료" (F16: one line under the h1). */
export function reportInfo(diagnosis: Diagnosis) {
  const line = reportHeadLine(diagnosis);
  const grade = diagnosis.unit.grade;
  return line.startsWith(grade)
    ? `${grade} · ${diagnosis.unit.number}단원${line.slice(grade.length)}`
    : line;
}

export default function ReportView({
  diagnosis,
  focusItem = null,
  from = "history",
}: {
  diagnosis: Diagnosis;
  /** `?item=`: open at it, scroll to it and focus it (plan #60). */
  focusItem?: number | null;
  /** Where the student came from: the way back and the closing (F1). */
  from?: ReportFrom;
}) {
  const router = useRouter();
  const [items, setItems] = useState(diagnosis.items);
  const [report, setReport] = useState<Report | null>(null);
  const [failure, setFailure] = useState<ReportFailure | null>(null);
  const [busy, setBusy] = useState(true);
  const [spoken, setSpoken] = useState("");
  const reports = useReportDialog();
  const ordered = resultOrder(items);
  const asked = ordered.find((item) => item.id === focusItem);
  const [currentId, setCurrentId] = useState<number | null>(
    asked?.id ?? ordered[0]?.id ?? null,
  );
  const current =
    ordered.find((item) => item.id === currentId) ?? ordered[0] ?? null;
  const resultsRef = useRef<HTMLElement>(null);
  const headingRef = useRef<HTMLHeadingElement>(null);
  const failRef = useRef<HTMLDivElement>(null);
  /** After a pick: where focus goes once the question is shown. */
  const pending = useRef<"heading" | "nav" | null>(null);
  const load = useCallback(async () => {
    setBusy(true);
    setFailure(null);
    try {
      const result = await getReport(diagnosis.id);
      if (diagnosis.status === "aborted")
        setItems((await getDiagnosis(diagnosis.id)).items);
      setReport(result);
      // F23: the arrival is read out, the verdict first.
      setSpoken(
        `리포트를 다 썼어요. ${verdictText(diagnosis.unit.name, result.unit_stage)}`,
      );
    } catch (e) {
      if (!authRedirect(e, router.push)) setFailure(failureOf(e));
    } finally {
      setBusy(false);
    }
  }, [diagnosis.id, diagnosis.status, diagnosis.unit.name, router]);
  useEffect(() => {
    const timer = window.setTimeout(() => void load(), 0);
    return () => window.clearTimeout(timer);
  }, [load]);
  useEffect(() => {
    if (failure) failRef.current?.focus({ preventScroll: true });
  }, [failure]);
  // `?item=`: once the page stops moving, the asked question comes into
  // view and its title takes focus (plan #60).
  const focusedAsked = useRef(false);
  useEffect(() => {
    if (busy || !asked || focusedAsked.current) return;
    focusedAsked.current = true;
    const heading = headingRef.current;
    if (!heading) return;
    heading.style.scrollMarginTop = "6rem";
    heading.scrollIntoView?.({ block: "start" });
    heading.focus({ preventScroll: true });
  }, [busy, asked]);
  useEffect(() => {
    const where = pending.current;
    pending.current = null;
    const heading = headingRef.current;
    if (!where || !heading) return;
    if (where === "heading") {
      resultsRef.current?.scrollIntoView?.({ block: "start" });
      heading.focus({ preventScroll: true });
      return;
    }
    // 이전·다음: focus stays on the button, unless it went away (the first
    // question has no 이전, the last no 다음, F19).
    const active = document.activeElement;
    if (!active || active === document.body)
      heading.focus({ preventScroll: true });
    if (heading.getBoundingClientRect().top < 0)
      heading.scrollIntoView?.({ block: "start" });
  }, [currentId]);
  function pick(id: number, where: "heading" | "nav" = "heading") {
    const item = ordered.find((value) => value.id === id);
    if (!item) return;
    pending.current = where;
    setSpoken(spokenQuestion(item));
    if (id === currentId) {
      // The same question: still bring it into view.
      resultsRef.current?.scrollIntoView?.({ block: "start" });
      headingRef.current?.focus({ preventScroll: true });
      pending.current = null;
      return;
    }
    setCurrentId(id);
  }
  function showResults() {
    resultsRef.current?.scrollIntoView?.({ block: "start" });
    headingRef.current?.focus({ preventScroll: true });
  }
  const openReport = current
    ? reports.reportOf(current.id, current.open_report)
    : null;
  return (
    <>
      <ReportScreen
        diagnosis={diagnosis}
        items={items}
        report={report}
        busy={busy}
        failure={failure}
        current={current}
        spoken={spoken}
        from={from}
        reported={!!openReport}
        onPick={pick}
        onResults={showResults}
        onRetry={() =>
          failure === "no_report" ? window.location.reload() : void load()
        }
        onReport={() =>
          current &&
          reports.openFor({
            itemId: current.id,
            stage: current.stage,
            position: current.position,
            openReport,
          })
        }
        refs={{ results: resultsRef, heading: headingRef, fail: failRef }}
      />
      <ReportDialog place="result" {...reports.dialog} />
    </>
  );
}

/**
 * The report screen as drawn (static renders in e2e/report-scenes.tsx use
 * it too); ReportView holds the state.
 */
export function ReportScreen({
  diagnosis,
  items,
  report,
  busy,
  failure,
  current,
  spoken = "",
  from,
  reported = false,
  onPick = () => {},
  onResults = () => {},
  onRetry = () => {},
  onReport = () => {},
  refs,
}: {
  diagnosis: Diagnosis;
  items: Item[];
  report: Report | null;
  busy: boolean;
  failure: ReportFailure | null;
  current: Item | null;
  spoken?: string;
  from: ReportFrom;
  reported?: boolean;
  onPick?: (id: number, where?: "heading" | "nav") => void;
  onResults?: () => void;
  onRetry?: () => void;
  onReport?: () => void;
  refs?: {
    results: React.Ref<HTMLElement>;
    heading: React.Ref<HTMLHeadingElement>;
    fail: React.Ref<HTMLDivElement>;
  };
}) {
  const ordered = resultOrder(items);
  const info = reportInfo(diagnosis);
  const note = endedNote(diagnosis);
  const at = current ? ordered.findIndex((item) => item.id === current.id) : -1;
  const bad = ordered.filter((item) => resultOf(item) === "bad").length;
  const allRight = ordered.every((item) => resultOf(item) === "ok");
  return (
    <div className="rp">
      <div className="rp-top">
        <ReportHead
          report={report}
          unit={diagnosis.unit.name}
          info={info}
          note={note}
        />
        {busy && <ReportWaiting onResults={onResults} />}
        {failure && (
          <ReportFailureBox
            failure={failure}
            boxRef={refs?.fail}
            action={onRetry}
          />
        )}
      </div>
      <p className="visually-hidden" role="status" aria-live="polite">
        {spoken}
      </p>
      {report && (
        <div className="rp-body">
          <ConceptList report={report} items={items} onPick={onPick} />
          <ReportSide report={report} onResults={onResults} />
        </div>
      )}
      {current && (
        <section
          className="rp-results"
          id="rp-results"
          aria-labelledby="rp-results-h"
          ref={refs?.results}
        >
          <div className="rp-results-head">
            <h2 className="rp-h" id="rp-results-h">
              문제별 결과
            </h2>
            <p className="rp-missed">
              {bad > 0 ? (
                <>
                  틀린 문제 <strong>{bad}개</strong>
                </>
              ) : allRight ? (
                "모두 맞았어요"
              ) : (
                "틀린 문제는 없어요"
              )}
            </p>
          </div>
          <ResultMap items={ordered} current={current.id} onPick={onPick} />
          <article className="rp-q" aria-labelledby="rp-q-title">
            <div className="rp-q-head">
              <div className="rp-q-title">
                <h3 id="rp-q-title" tabIndex={-1} ref={refs?.heading}>
                  {positionLabel(current.stage, current.position)}
                </h3>
                <span className="rp-tag" data-r={resultOf(current)}>
                  <ResultMark kind={resultOf(current)} />
                  {resultTag[resultOf(current)]}
                </span>
              </div>
              <ReportButton reported={reported} onClick={onReport} />
            </div>
            <div className="rp-q-body" key={current.id}>
              <Sheet item={current} />
              <Explain item={current} />
            </div>
            <div className="rp-q-nav">
              {at > 0 && (
                <Button
                  label="이전 문제"
                  size="lg"
                  onClick={() => onPick(ordered[at - 1].id, "nav")}
                />
              )}
              {at < ordered.length - 1 && (
                <Button
                  label="다음 문제"
                  size="lg"
                  onClick={() => onPick(ordered[at + 1].id, "nav")}
                />
              )}
            </div>
          </article>
        </section>
      )}
      {report && <ReportClosing stage={report.unit_stage} from={from} />}
    </div>
  );
}

/** The problem sheet, fixed light colors (DESIGN.md "문제 판은 Astryx 밖"). */
function Sheet({ item }: { item: Item }) {
  return (
    <div className="problem-sheet stack">
      <div className="question">
        <ProblemText text={item.body} />
        {item.figure && <Figure figure={item.figure} />}
      </div>
      {item.question_type === "multiple_choice" && (
        <div
          className={`choice-area ${item.choices.some((choice) => choice.figure) ? "choice-grid" : "stack"}`}
        >
          {item.choices.map((choice) => {
            const selected = item.answer?.selected_choice === choice.no;
            const correct = item.result?.correct_choice === choice.no;
            const wrong =
              selected && item.result?.correct_choice != null && !correct;
            return (
              <div
                className={`choice report-choice${correct ? " report-choice-correct" : wrong ? " report-choice-wrong" : ""}`}
                key={choice.no}
              >
                <ChoiceNumber number={choice.no} />
                <div className="choice-content">
                  <ProblemText text={choice.text} />
                  {choice.figure && <Figure figure={choice.figure} />}
                </div>
                {/* F5: the chosen right answer says so in sight too. */}
                {correct && selected ? (
                  <span className="report-choice-label">✓ 내 답 · 정답</span>
                ) : correct ? (
                  <span className="report-choice-label">✓ 정답</span>
                ) : wrong ? (
                  <span className="report-choice-label">✗ 내 답</span>
                ) : null}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

/** 내 답 · 채점 요소 · 해설 · 모범 답안 beside the sheet. */
function Explain({ item }: { item: Item }) {
  const result = item.result;
  return (
    <div className="rp-explain">
      {item.question_type !== "multiple_choice" && (
        <section>
          <h4>내 답</h4>
          <p>
            <MathText text={item.answer?.written_text || "답하지 않았어요"} />
          </p>
        </section>
      )}
      {result?.elements && result.elements.length > 0 && (
        <section>
          <h4>채점 요소</h4>
          <ul className="rp-els">
            {result.elements.map((element, index) => (
              <li key={index} data-met={element.met ? 1 : 0}>
                <b>
                  <MathText text={element.description} />
                </b>
                <span>
                  <ResultMark kind={element.met ? "ok" : "bad"} />
                  {element.met ? "충족" : "미충족"}
                </span>
                {/* F11: "$…$" in the AI's reason is drawn; other text as is. */}
                <p>
                  <MathText text={element.reason} />
                </p>
              </li>
            ))}
          </ul>
        </section>
      )}
      {result ? (
        <>
          <section>
            <h4>해설</h4>
            <p>
              <MathText text={result.explanation} />
            </p>
          </section>
          {result.model_answer && (
            <section>
              <h4>모범 답안</h4>
              <p>
                <MathText text={result.model_answer} />
              </p>
            </section>
          )}
        </>
      ) : (
        <p className="rp-note">풀지 않은 문제라 채점하지 않았어요.</p>
      )}
    </div>
  );
}
