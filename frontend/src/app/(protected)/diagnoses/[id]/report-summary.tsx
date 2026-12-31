import { Badge } from "@astryxdesign/core/Badge";
import { Card } from "@astryxdesign/core/Card";
import { Grid } from "@astryxdesign/core/Grid";
import { Heading } from "@astryxdesign/core/Heading";
import { HStack } from "@astryxdesign/core/HStack";
import { List, ListItem } from "@astryxdesign/core/List";
import StageProgress from "./stage-progress";
import { Section } from "@astryxdesign/core/Section";
import { Text } from "@astryxdesign/core/Text";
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

export default function ReportSummary({
  report,
  preview = false,
  previewIllustration,
}: {
  report: Report;
  preview?: boolean;
  previewIllustration?: ReactNode;
}) {
  if (preview) {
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

  const descriptions: Record<string, string> = {
    [stageNames.deep]: "이 단원의 개념을 대부분 깊이 이해하고 있어요.",
    [stageNames.basic]:
      "이 단원의 기본 개념은 이해하고 있어요. 아래에서 더 확인할 개념을 살펴보세요.",
    [stageNames.notYet]:
      "이 단원에서 다시 확인할 개념이 있어요. 아래 개념별 결과부터 살펴보세요.",
  };
  return (
    <VStack gap={6}>
      <VStack gap={3}>
        <Heading level={3}>{reportLabels.unit}</Heading>
        <StageIndicator name="단원" stage={report.unit_stage} />
        <Text type="supporting">
          {descriptions[report.unit_stage ?? ""] ??
            "이 단원은 아직 측정하지 못했어요."}
        </Text>
      </VStack>

      <VStack gap={4}>
        <Heading level={3}>{reportLabels.concepts}</Heading>
        <Grid columns={{ minWidth: 240, max: 2 }} gap={3}>
          {report.concepts.map((concept, index) => (
            <Card key={`${concept.name}-${index}`}>
              <VStack gap={3}>
                <Heading level={4}>{concept.name}</Heading>
                <StageIndicator
                  name={concept.name}
                  stage={concept.stage}
                  notMeasured={concept.not_measured}
                />
                {concept.deep_not_attempted && (
                  <Text type="supporting">심화 문제는 풀지 않았어요</Text>
                )}
                {concept.deep_not_measured && (
                  <Text type="supporting">심화 문제는 아직 준비 중이에요</Text>
                )}
                {concept.misconceptions.length > 0 && (
                  <List
                    density="compact"
                    header={
                      <Heading level={5}>{reportLabels.misconceptions}</Heading>
                    }
                  >
                    {concept.misconceptions.map((text, itemIndex) => (
                      <ListItem
                        key={`${concept.name}-${itemIndex}`}
                        label={<MathText text={text} />}
                        align="first-line"
                      />
                    ))}
                  </List>
                )}
              </VStack>
            </Card>
          ))}
        </Grid>
      </VStack>

      {report.text.next_steps && (
        <Section variant="muted">
          <VStack gap={2}>
            <Heading level={3}>{reportLabels.nextSteps}</Heading>
            <Text as="p">
              <MathText text={report.text.next_steps} />
            </Text>
          </VStack>
        </Section>
      )}
      {report.text.not_understood && (
        <VStack gap={2}>
          <Heading level={3}>이해하지 못한 부분</Heading>
          <Text as="p">
            <MathText text={report.text.not_understood} />
          </Text>
        </VStack>
      )}
      {report.text.misconception_explanations && (
        <VStack gap={2}>
          <Heading level={3}>헷갈렸을 수 있는 부분</Heading>
          <Text as="p">
            <MathText text={report.text.misconception_explanations} />
          </Text>
        </VStack>
      )}
    </VStack>
  );
}
