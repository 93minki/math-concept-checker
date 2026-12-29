import { Button } from "@astryxdesign/core/Button";
import { Card } from "@astryxdesign/core/Card";
import { VStack } from "@astryxdesign/core/VStack";
import { StageIndicator } from "@/app/(protected)/diagnoses/[id]/report-summary";
import { ChoiceNumber } from "@/components/choice-number";
import Mascot from "@/components/mascot";
import { MathText } from "@/components/math-text";
import { ProblemText } from "@/components/problem-text";
import Hero from "./hero";
import ReportPreview from "./report-preview";
import {
  comparisonConclusion,
  concepts,
  exampleProblem,
  guideTitles,
  signupLabel,
  steps,
} from "./landing-content";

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
              return (
                <li
                  className="choice report-choice"
                  data-selected={
                    number === exampleProblem.selected || undefined
                  }
                  key={choice}
                >
                  <ChoiceNumber number={number} />
                  <ProblemText text={choice} />
                  {number === exampleProblem.selected && (
                    <span className="visually-hidden">선택한 답</span>
                  )}
                </li>
              );
            })}
          </ol>
        </article>
      </VStack>
    </section>
  );
}

function Comparison() {
  return (
    <section className="landing-section" aria-labelledby="comparison-guide">
      <h2 className="landing-guide" id="comparison-guide">
        <span>{guideTitles.comparison}</span>
      </h2>
      <Card className="comparison-card" padding={5}>
        <h3 className="landing-card-title">같은 시험, 개념으로 보면</h3>
        <VStack className="comparison-grid">
          <VStack className="comparison-score" gap={2}>
            <strong className="score-number">70점</strong>
            <ol className="score-grid" aria-label="문항별 채점 결과">
              {concepts.flatMap(({ color, questions, name }) =>
                questions.map((number) => {
                  const correct = number < 8;
                  return (
                    <li
                      className={
                        correct ? "score-cell" : "score-cell score-missed"
                      }
                      data-concept-color={color}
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
                      <span className="concept-dot" aria-hidden="true" />
                    </li>
                  );
                }),
              )}
            </ol>
          </VStack>
          <ul
            className="comparison-concepts"
            aria-label="개념별 문항과 이해 단계"
          >
            {concepts.map(({ color, name, questions, stage }) => (
              <li key={name} data-concept-color={color}>
                <span className="concept-dot" aria-hidden="true" />
                <VStack gap={0}>
                  <strong>{name}</strong>
                  <small>{questions.join("·")}번</small>
                </VStack>
                <StageIndicator name={name} stage={stage} />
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
        <Mascot mood="waving" size={200} />
        <VStack className="cta-copy" gap={3}>
          <h2 id="cta-heading">내가 아는 개념부터 확인해요</h2>
          <Button
            label={signupLabel}
            variant="primary"
            size="lg"
            href="/signup"
          />
        </VStack>
      </section>
    </main>
  );
}
