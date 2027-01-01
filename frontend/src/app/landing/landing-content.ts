import type { Report } from "@/lib/diagnosis-api";

export const heroTitle = "점수 말고, 개념을 확인해요";
export const heroDescription =
  "단원을 고르고 문제를 풀면 개념마다 어디까지 이해했는지 알려 줘요. 중학교 1~3학년 수학 23개 단원을 진단할 수 있어요.";
export const signupLabel = "가입하고 진단 시작";
export const guideTitles = {
  problem: "문제를 함께 볼까요?",
  comparison: "어떤 개념에서 막혔을까요?",
  report: "다음에 공부할 개념을 찾아봐요.",
};
export const steps = [
  "단원 고르기",
  "1단계 문제",
  "맞힌 개념만 2단계 심화",
  "리포트",
];

const distinction = "방정식과 항등식의 구별";

export const exampleProblem = {
  assessment: `중1 · ${distinction}`,
  question: "다음 등식에 대한 설명으로 옳은 것은?",
  equation: "$2(x+3)=2x+6$",
  choices: [
    "문자 $x$가 있으므로 방정식이다.",
    "$x$에 어떤 수를 넣어도 등식이 성립하므로 항등식이다.",
    "$x$에 $0$을 넣을 때만 등식이 성립하므로 방정식이다.",
  ],
  selected: 1,
  answer: 2,
  explanation: "정답은 ②예요. $x$에 어떤 수를 넣어도 성립하니까 항등식이에요.",
  thought: "이렇게 생각했을 수 있어요: 문자가 들어 있으면 모두 방정식이라고요.",
} as const;

export const concepts = [
  {
    name: "등식의 뜻",
    stage: "깊이 이해",
    questions: [1, 2],
  },
  {
    name: "방정식과 해의 뜻",
    stage: "기본 이해",
    questions: [3, 4, 5],
  },
  {
    name: "등식의 성질",
    stage: "기본 이해",
    questions: [6, 7],
  },
  {
    name: distinction,
    stage: "아직 이해 못 함",
    questions: [8, 9, 10],
  },
] as const;

export const comparisonLabels = {
  score: "점수로 보면",
  concept: "개념으로 보면",
};

export const comparisonConclusion = `8·9·10번은 모두 '${distinction}'이에요.`;

export const sampleReport: Report = {
  unit_stage: "기본 이해",
  concepts: concepts.map(({ name, stage }) => ({
    name,
    stage,
    not_measured: false,
    deep_not_attempted: false,
    deep_not_measured: false,
    misconceptions:
      name === distinction
        ? ["문자가 들어 있으면 모두 방정식이라고 생각했을 수 있어요."]
        : [],
    item_ids: [],
  })),
  text: {
    not_understood: "",
    misconception_explanations: "",
    next_steps: "$x$에 여러 수를 넣어 두 식이 항상 같은지 확인해 보세요.",
  },
};
