import Image from "next/image";
import { Card } from "@astryxdesign/core/Card";
import { HStack } from "@astryxdesign/core/HStack";
import ReportSummary from "@/app/(protected)/diagnoses/[id]/report-summary";
import { guideTitles, sampleReport } from "./landing-content";

export default function ReportPreview() {
  return (
    <section className="landing-section" aria-labelledby="sample-guide">
      <h2 className="landing-guide" id="sample-guide">
        <span>{guideTitles.report}</span>
      </h2>
      <Card className="sample-card" padding={5}>
        <HStack
          gap={3}
          vAlign="center"
          wrap="wrap"
          className="sample-card-head"
        >
          <h3 id="sample-report" className="landing-card-title">
            리포트 예시
          </h3>
          <span className="sample-unit">중1 · 문자의 사용과 식</span>
        </HStack>
        <ReportSummary
          report={sampleReport}
          preview
          previewIllustration={
            <Image
              className="sample-illustration"
              src="/images/landing/report.webp"
              alt=""
              aria-hidden="true"
              width={1254}
              height={1254}
              sizes="(max-width: 599px) 5rem, 8rem"
            />
          }
        />
      </Card>
    </section>
  );
}
