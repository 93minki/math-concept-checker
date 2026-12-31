"use client";
import { Badge } from "@astryxdesign/core/Badge";
import { Button } from "@astryxdesign/core/Button";
import { Card } from "@astryxdesign/core/Card";
import { Heading } from "@astryxdesign/core/Heading";
import { HStack } from "@astryxdesign/core/HStack";
import { List, ListItem } from "@astryxdesign/core/List";
import { Text } from "@astryxdesign/core/Text";
import { VStack } from "@astryxdesign/core/VStack";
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
  type Report,
} from "@/lib/diagnosis-api";
import Notice from "./notice";
import StatusScreen from "@/components/status-screen";
import { ChoiceNumber } from "@/components/choice-number";
import ReportSummary from "./report-summary";
import {
  ReportButton,
  ReportDialog,
  useReportDialog,
  type ReportTarget,
} from "@/components/report-button";
import { positionLabel, stageTitle } from "@/lib/report-format";

export default function ReportView({
  diagnosis,
  focusItem = null,
}: {
  diagnosis: Diagnosis;
  /** `?item=`: open its group at it, scroll to it and focus it (plan #60). */
  focusItem?: number | null;
}) {
  const router = useRouter();
  const [items, setItems] = useState(diagnosis.items);
  const [report, setReport] = useState<Report | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(true);
  // F16: one report dialog for the whole page.
  const reports = useReportDialog();
  const load = useCallback(async () => {
    setBusy(true);
    setError("");
    try {
      const result = await getReport(diagnosis.id);
      if (diagnosis.status === "aborted")
        setItems((await getDiagnosis(diagnosis.id)).items);
      setReport(result);
    } catch (e) {
      if (!authRedirect(e, router.push))
        setError(
          e instanceof ApiError && e.status === 409
            ? "답이 바뀌었어요. 다시 시도해 주세요."
            : "리포트를 불러오지 못했어요. 다시 시도해 주세요.",
        );
    } finally {
      setBusy(false);
    }
  }, [diagnosis.id, diagnosis.status, router]);
  useEffect(() => {
    const timer = window.setTimeout(() => void load(), 0);
    return () => window.clearTimeout(timer);
  }, [load]);
  return (
    <VStack as="section" gap={8}>
      <Heading level={2}>이해도 리포트</Heading>
      {busy && (
        <StatusScreen
          mood="thinking"
          title="리포트를 쓰고 있어요"
          description="풀이를 살펴보고 있어요. 잠시만 기다려 주세요."
          live
          compact
        />
      )}
      {error && (
        <Notice role="alert">
          <VStack gap={2}>
            <Text as="p">{error}</Text>
            <Button
              label="다시 시도"
              variant="primary"
              onClick={() => void load()}
            />
          </VStack>
        </Notice>
      )}
      {report && <ReportSummary report={report} />}
      <Heading level={2}>문제별 결과</Heading>
      {[1, 2].map((stage) => {
        const group = items.filter((item) => item.stage === stage);
        return (
          group.length > 0 && (
            <ResultGroup
              key={stage}
              items={group}
              stage={stage}
              focusItem={focusItem}
              ready={!busy}
              reportOf={reports.reportOf}
              onReport={reports.openFor}
            />
          )
        );
      })}
      <ReportDialog place="result" {...reports.dialog} />
    </VStack>
  );
}

function ResultGroup({
  items,
  stage,
  focusItem,
  ready,
  reportOf,
  onReport,
}: {
  items: Diagnosis["items"];
  stage: number;
  focusItem: number | null;
  /** The report above has loaded, so the page no longer moves. */
  ready: boolean;
  reportOf: ReturnType<typeof useReportDialog>["reportOf"];
  onReport: (target: ReportTarget) => void;
}) {
  const asked = items.findIndex((value) => value.id === focusItem);
  const [index, setIndex] = useState(asked >= 0 ? asked : 0);
  const item = items[Math.min(index, items.length - 1)];
  const title = stageTitle(stage);
  const cardRef = useRef<HTMLDivElement>(null);
  const focused = useRef(false);
  useEffect(() => {
    if (!ready || asked < 0 || focused.current) return;
    focused.current = true;
    const heading = cardRef.current?.querySelector<HTMLElement>("h4");
    if (!heading) return;
    heading.setAttribute("tabindex", "-1");
    // Room above it for the phone header and this group's title and
    // "1 / 9" row, so the heading is not flush against the top edge.
    heading.style.scrollMarginTop = "6rem";
    heading.scrollIntoView?.({ block: "start" });
    heading.focus({ preventScroll: true });
  }, [ready, asked]);
  const openReport = reportOf(item.id, item.open_report);
  return (
    <VStack as="section" gap={4}>
      <HStack gap={2} hAlign="between" vAlign="center" wrap="wrap">
        <Heading level={3}>{title}</Heading>
        <HStack gap={2} vAlign="center">
          <Text aria-live="polite" aria-atomic="true">
            {index + 1} / {items.length}
          </Text>
          <Button
            label="이전 문제"
            isDisabled={index === 0}
            onClick={() => setIndex(index - 1)}
          />
          <Button
            label="다음 문제"
            isDisabled={index >= items.length - 1}
            onClick={() => setIndex(index + 1)}
          />
        </HStack>
      </HStack>
      <Card key={item.id} ref={cardRef}>
        <VStack gap={4}>
          <HStack gap={2} vAlign="center" wrap="wrap">
            <Heading level={4}>
              {positionLabel(item.stage, item.position)}
            </Heading>
            {item.result ? (
              <Badge
                label={item.result.passed ? "맞았어요" : "틀렸어요"}
                variant={item.result.passed ? "success" : "error"}
              />
            ) : (
              <Badge label="풀지 않은 문제" variant="neutral" />
            )}
          </HStack>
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
                      {correct && selected ? (
                        <span className="visually-hidden">내 답 · 정답</span>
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
          {/* F11: under the problem, away from the grading badge. */}
          <div className="report-sheet-foot">
            <ReportButton
              reported={!!openReport}
              onClick={() =>
                onReport({
                  itemId: item.id,
                  stage: item.stage,
                  position: item.position,
                  openReport,
                })
              }
            />
          </div>
          {item.question_type !== "multiple_choice" && (
            <VStack gap={2}>
              <Text type="label">내 답</Text>
              <Text as="p">
                <MathText
                  text={item.answer?.written_text || "답하지 않았어요"}
                />
              </Text>
            </VStack>
          )}
          {item.result && (
            <>
              <VStack gap={2}>
                <Text type="label">해설</Text>
                <Text as="p">
                  <MathText text={item.result.explanation} />
                </Text>
              </VStack>
              {item.result.model_answer && (
                <VStack gap={2}>
                  <Text type="label">모범 답안</Text>
                  <Text as="p">
                    <MathText text={item.result.model_answer} />
                  </Text>
                </VStack>
              )}
              {item.result.elements && item.result.elements.length > 0 && (
                <List
                  hasDividers
                  header={<Heading level={4}>채점 요소</Heading>}
                >
                  {item.result.elements.map((element, index) => (
                    <ListItem
                      key={index}
                      label={<MathText text={element.description} />}
                      description={<MathText text={element.reason} />}
                      endContent={
                        <Badge
                          label={element.met ? "충족" : "미충족"}
                          variant={element.met ? "success" : "error"}
                        />
                      }
                      align="first-line"
                    />
                  ))}
                </List>
              )}
            </>
          )}
        </VStack>
      </Card>
    </VStack>
  );
}
