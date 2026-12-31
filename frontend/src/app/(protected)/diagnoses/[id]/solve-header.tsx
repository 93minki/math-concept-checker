import { Card } from "@astryxdesign/core/Card";
import { Heading } from "@astryxdesign/core/Heading";
import { HStack } from "@astryxdesign/core/HStack";
import { ProgressBar } from "@astryxdesign/core/ProgressBar";
import { Text } from "@astryxdesign/core/Text";
import { VStack } from "@astryxdesign/core/VStack";
import type { ReactNode } from "react";
import { positionLabel } from "@/lib/report-format";

export type HeaderProps = {
  unit: string;
  stage: number;
  index: number;
  /** The question's number in its stage ("기본 문제 3번", plan #60 F12). */
  position?: number;
  total: number;
  status: ReactNode;
  error?: ReactNode;
  action?: ReactNode;
};

export default function SolveHeader({
  unit,
  stage,
  index,
  position = index + 1,
  total,
  status,
  error,
  action,
}: HeaderProps) {
  return (
    <VStack className="diagnosis-header" gap={2}>
      <Card>
        <VStack gap={3}>
          {/* The unit leads and gets the whole first line (user
              2026-11-13); the small report button sits on the stage row
              beside the count, never beside the title (plan #60 F11). */}
          <Heading className="diagnosis-unit-title" level={1}>
            {unit}
          </Heading>
          <HStack
            className="diagnosis-stage-row"
            gap={2}
            hAlign="between"
            vAlign="center"
            wrap="wrap"
          >
            <div className="diagnosis-stage">
              <span aria-hidden="true">{stage}단계 · </span>
              <Heading level={2} display="inline" color="inherit">
                {positionLabel(stage, position)}
              </Heading>
            </div>
            <HStack className="diagnosis-stage-end" gap={1} vAlign="center">
              <Text as="p" type="label" hasTabularNumbers textWrap="nowrap">
                {index + 1} / {total}
              </Text>
              {action}
            </HStack>
          </HStack>
          {/* The status sits in a fixed slot so it never moves the page. */}
          <div className="diagnosis-progress">
            <ProgressBar
              label={`전체 ${total}문제 중 ${index + 1}번째 문제`}
              value={index + 1}
              max={total}
              isLabelHidden
            />
            <div className="diagnosis-save-slot">{status}</div>
          </div>
        </VStack>
      </Card>
      {error}
    </VStack>
  );
}
