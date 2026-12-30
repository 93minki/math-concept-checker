import { Button } from "@astryxdesign/core/Button";
import { Card } from "@astryxdesign/core/Card";
import { VStack } from "@astryxdesign/core/VStack";
import { StageBadge } from "@/app/(protected)/diagnoses/[id]/report-summary";
import { ChoiceNumber } from "@/components/choice-number";
import Mascot from "@/components/mascot";
import { MathText } from "@/components/math-text";
import { ProblemText } from "@/components/problem-text";
import Hero from "./hero";
import ReportPreview from "./report-preview";
import {
  comparisonConclusion,
  comparisonLabels,
  concepts,
  exampleProblem,
  guideTitles,
  signupLabel,
  steps,
} from "./landing-content";

function ConceptChip({ number }: { number: number }) {
  return (
    <span className="concept-chip" aria-hidden="true">
      {number}
    </span>
  );
}

function ProblemExample() {
  return (
    <section className="landing-section" aria-labelledby="problem-guide">
      <h2 className="landing-guide" id="problem-guide">
        <span>{guideTitles.problem}</span>
      </h2>
      <VStack className="problem-example">
        <figure className="problem-guide">
          <Mascot mood="thinking" size={240} />
          <figcaption className="problem-thought">
            <span className="visually-hidden">개념이: </span>
            {exampleProblem.thought}
          </figcaption>
        </figure>
        <VStack className="problem-block" gap={2}>
          <article
            className="problem-sheet landing-problem"
            aria-label="예시 문제"
          >
            <p className="problem-assessment">{exampleProblem.assessment}</p>
            <div className="question">
              <ProblemText text={exampleProblem.question} />
              <p className="problem-equation">
                <MathText text={exampleProblem.equation} />
              </p>
            </div>
            <ol className="choice-grid choice-area">
              {exampleProblem.choices.map((choice, index) => {
                const number = index + 1;
                const wrong = number === exampleProblem.selected;
                const correct = number === exampleProblem.answer;
                return (
                  <li
                    className={`choice report-choice${correct ? " report-choice-correct" : wrong ? " report-choice-wrong" : ""}`}
                    key={choice}
                  >
                    <ChoiceNumber number={number} />
                    <ProblemText text={choice} />
                    {correct ? (
                      <span className="report-choice-label">정답 ✓</span>
                    ) : wrong ? (
                      <span className="report-choice-label">고른 답 ✗</span>
                    ) : null}
                  </li>
                );
              })}
            </ol>
          </article>
          <p className="problem-answer">
            <MathText text={exampleProblem.explanation} />
          </p>
        </VStack>
      </VStack>
    </section>
  );
}

const missedConcept = concepts.length;

function Comparison() {
  return (
    <section className="landing-section" aria-labelledby="comparison-guide">
      <h2 className="landing-guide" id="comparison-guide">
        <span>{guideTitles.comparison}</span>
      </h2>
      <Card className="comparison-card" padding={5}>
        <h3 className="landing-card-title">같은 시험, 개념으로 보면</h3>
        <VStack className="comparison-grid">
          <p className="comparison-label comparison-label-score">
            {comparisonLabels.score}
          </p>
          <VStack className="comparison-score" gap={2}>
            <strong className="score-number">70점</strong>
            <ol className="score-grid" aria-label="문항별 채점 결과">
              {concepts.flatMap(({ questions, name }, conceptIndex) =>
                questions.map((number) => {
                  const correct = number < 8;
                  return (
                    <li
                      className={
                        correct ? "score-cell" : "score-cell score-missed"
                      }
                      key={number}
                    >
                      <strong>{number}번</strong>
                      <span
                        aria-hidden="true"
                        className={correct ? "score-right" : "score-wrong"}
                      >
                        {correct ? "✓" : "✗"}
                      </span>
                      <span className="visually-hidden">
                        {correct ? "✓ 맞음" : "✗ 틀림"} · {name}
                      </span>
                      <ConceptChip number={conceptIndex + 1} />
                    </li>
                  );
                }),
              )}
            </ol>
            <p className="score-link" aria-hidden="true">
              → <ConceptChip number={missedConcept} />{" "}
              {concepts[missedConcept - 1].name}
            </p>
          </VStack>
          <p className="comparison-label comparison-label-concept">
            {comparisonLabels.concept}
          </p>
          <ul
            className="comparison-concepts"
            aria-label="개념별 문항과 이해 단계"
          >
            {concepts.map(({ name, questions, stage }, index) => (
              <li key={name}>
                <ConceptChip number={index + 1} />
                <VStack gap={0}>
                  <strong>{name}</strong>
                  <small>{questions.join("·")}번</small>
                </VStack>
                <StageBadge stage={stage} />
              </li>
            ))}
          </ul>
        </VStack>
        <VStack className="comparison-close" gap={0}>
          <p>{comparisonConclusion}</p>
          <Mascot mood="pointing" size={156} />
        </VStack>
      </Card>
    </section>
  );
}

export default function Landing() {
  return (
    <main className="landing">
      <Hero />
      <ProblemExample />
      <Comparison />
      <ReportPreview />
      <ol className="landing-flow" aria-label="진단 흐름">
        {steps.map((step, index) => (
          <li key={step}>
            {index > 0 && <span aria-hidden="true">→</span>}
            {step}
          </li>
        ))}
      </ol>
      <section className="landing-cta" aria-labelledby="cta-heading">
        <VStack className="cta-copy" gap={3}>
          <h2 id="cta-heading">내가 아는 개념부터 확인해요</h2>
          <Button
            label={signupLabel}
            variant="primary"
            size="lg"
            href="/signup"
          />
        </VStack>
        <Mascot mood="pointing" size={200} />
      </section>
    </main>
  );
}
