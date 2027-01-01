import { Badge } from "@astryxdesign/core/Badge";
import { Heading } from "@astryxdesign/core/Heading";
import { HStack } from "@astryxdesign/core/HStack";
import StageProgress from "./stage-progress";
import { VStack } from "@astryxdesign/core/VStack";
import { MathText } from "@/components/math-text";
import type { Report } from "@/lib/diagnosis-api";
import { stageNames } from "@/lib/stage-names";
import type { ReactNode } from "react";

type StagePresentation = {
  label: string;
  value: number;
  variant: "success" | "warning" | "error" | "neutral";
};

function stagePresentation(
  stage: string | null,
  notMeasured = false,
): StagePresentation {
  if (notMeasured || stage === null)
    return {
      label: "아직 측정하지 못했어요",
      value: 0,
      variant: "neutral",
    };
  if (stage === stageNames.deep)
    return { label: stageNames.deep, value: 3, variant: "success" };
  if (stage === stageNames.basic)
    return { label: stageNames.basic, value: 2, variant: "warning" };
  return { label: stageNames.notYet, value: 1, variant: "error" };
}

/** Section names shared by the report and the landing preview. */
export const reportLabels = {
  unit: "단원 이해",
  concepts: "개념별 이해",
  misconceptions: "이렇게 생각했을 수 있어요",
  nextSteps: "다음 학습 방향",
} as const;

export function StageBadge({
  stage,
  notMeasured,
}: {
  stage: string | null;
  notMeasured?: boolean;
}) {
  const presentation = stagePresentation(stage, notMeasured);
  return <Badge label={presentation.label} variant={presentation.variant} />;
}

export function StageIndicator({
  name,
  stage,
  notMeasured,
}: {
  name: string;
  stage: string | null;
  notMeasured?: boolean;
}) {
  const presentation = stagePresentation(stage, notMeasured);
  return (
    <VStack gap={2} className="stage-indicator">
      {/* Stage only, no numbers for students (docs/SCORING.md 5절). */}
      <HStack gap={2} vAlign="center" wrap="wrap">
        <StageBadge stage={stage} notMeasured={notMeasured} />
      </HStack>
      <StageProgress
        name={name}
        label={presentation.label}
        value={presentation.value}
        variant={presentation.variant}
      />
    </VStack>
  );
}

/**
 * The report in short, for the landing's "리포트 예시" (plan #53). The
 * report screen itself is report-view.tsx (plan #66).
 */
export default function ReportSummary({
  report,
  previewIllustration,
}: {
  report: Report;
  previewIllustration?: ReactNode;
}) {
  const misconceptions = report.concepts.flatMap(
    (concept) => concept.misconceptions,
  );
  return (
    <VStack className="sample-summary">
      <VStack gap={2} className="sample-stage">
        <Heading level={4}>{reportLabels.unit}</Heading>
        <StageIndicator name="단원" stage={report.unit_stage} />
        {previewIllustration}
      </VStack>
      <VStack gap={3} className="sample-details">
        <ul className="sample-concepts" aria-label={reportLabels.concepts}>
          {report.concepts.map((concept) => (
            <li key={concept.name}>
              <Heading level={4}>{concept.name}</Heading>
              <StageIndicator
                name={concept.name}
                stage={concept.stage}
                notMeasured={concept.not_measured}
              />
            </li>
          ))}
        </ul>
        <dl className="sample-guidance">
          {misconceptions.length > 0 && (
            <>
              <dt>{reportLabels.misconceptions}</dt>
              {misconceptions.map((text) => (
                <dd key={text}>
                  <MathText text={text} />
                </dd>
              ))}
            </>
          )}
          {report.text.next_steps && (
            <>
              <dt>{reportLabels.nextSteps}</dt>
              <dd>
                <MathText text={report.text.next_steps} />
              </dd>
            </>
          )}
        </dl>
      </VStack>
    </VStack>
  );
}
