import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import type { Page } from "@playwright/test";
import type { ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import SolveHeader, {
  SolveContext,
} from "../src/app/(protected)/diagnoses/[id]/solve-header";
import {
  BackLink,
  ClosedAlert,
  GradingDialog,
  InlineError,
  LoadFailureScreen,
  PassCard,
  QuestionSheet,
  QuotaLine,
  ReloadScreen,
  SaveAlert,
  SaveStatus,
  SolveActions,
  StopDialog,
  SubmitDialog,
  hintText,
  type Chip,
  type SaveState,
} from "../src/app/(protected)/diagnoses/[id]/solve-parts";
import {
  StepModeOverride,
  stepModeFor,
  type StepMode,
} from "../src/app/(protected)/diagnoses/[id]/step-bar";
import {
  PhoneHeader,
  PhoneTabBar,
  accountItem,
  studentItems,
} from "../src/app/(protected)/home-actions";
import { ReportButton } from "../src/components/report-button";
import type { AnswerInput, Item, Quota } from "../src/lib/diagnosis-api";

// Static renders of the 풀이 화면 (the logged-in page needs Supabase) in
// the scenes of the chosen mockup (experiments/solve-mockups/solve.html,
// plan #64), laid out as diagnosis-view.tsx lays them out. Made-up
// questions, except the two real-length ones below (re-critique F1).
export const solveStyles = [
  "node_modules/@astryxdesign/core/src/reset.css",
  "node_modules/@astryxdesign/core/dist/astryx.css",
  "src/themes/concept/concept.css",
  "node_modules/katex/dist/katex.min.css",
  "src/app/globals.css",
  "src/app/(protected)/diagnoses/[id]/solve.css",
]
  .map((path) => readFileSync(resolve(path), "utf8"))
  .join("\n");

const unit = "부등식과 연립방정식";
const choice = (no: number, text: string) => ({ no, text, figure: null });
const multiple = (id: number, position: number, stage = 1): Item => ({
  id,
  stage,
  position,
  question_type: "multiple_choice",
  body: "$x < y$일 때, 항상 옳은 것은?",
  figure: null,
  choices: [
    choice(1, "$-3x+1 < -3y+1$"),
    choice(2, "$-3x+1 > -3y+1$"),
    choice(3, "$-3x+1 = -3y+1$"),
    choice(4, "$3x-1 > 3y-1$"),
    choice(5, "$3x+1 > 3y+1$"),
  ],
  answer: null,
});
/** Fractions in the body and the choices, like the real bank (the dev run
 * on 2027-01-01 found a clipped \dfrac and a row that moved on select). */
export const fraction = (id: number, position: number): Item => ({
  id,
  stage: 1,
  position,
  question_type: "multiple_choice",
  body: "어떤 수 $x$를 $\\dfrac{1}{2}$배 한 것에 $3$을 더하면 $\\dfrac{21}{2}$이다. 이를 나타낸 식은?",
  figure: null,
  choices: [
    choice(1, "$7-a$"),
    choice(2, "$a+7$"),
    choice(3, "$7a$"),
    choice(4, "$\\dfrac{x}{2}+3=\\dfrac{21}{2}$"),
    choice(5, "$\\dfrac{a}{7}$"),
  ],
  answer: null,
});
/**
 * Two questions as long as real bank items (re-critique F1): the phone first
 * screen must keep 이전·다음 above the tab bar with these. The text is
 * invented with the same length and shape — bank text stays out of the
 * repo (DESIGN.md "문제 원문을 저장소에 넣지 않는다").
 */
export const realLength: Item[] = [
  {
    id: 41,
    stage: 1,
    position: 1,
    question_type: "multiple_choice",
    body: "어느 가게의 빵 값은 $5$천 원을 넘었다. 빵 값을 $p$천 원이라고 할 때, 이 관계를 바르게 나타낸 것은?",
    figure: null,
    choices: [
      choice(1, "$p<5$"),
      choice(2, "$p\\ge 5$"),
      choice(3, "$5<p$"),
      choice(4, "$5\\ge p$"),
      choice(5, "$p=5$"),
    ],
    answer: null,
  },
  {
    id: 42,
    stage: 1,
    position: 1,
    question_type: "multiple_choice",
    body: "첫째 주에 도서관에서 빌린 책은 $b$권입니다. 둘째 주에는 첫째 주보다 8권 더 많은 책을 빌렸습니다. 둘째 주에 도서관에서 빌린 책의 수를 식으로 나타낸 것은?",
    figure: null,
    choices: [
      choice(1, "$8-b$"),
      choice(2, "$b+8$"),
      choice(3, "$8b$"),
      choice(4, "$b-8$"),
      choice(5, "$\\dfrac{b}{8}$"),
    ],
    answer: null,
  },
];
const written = (id: number, position: number): Item => ({
  id,
  stage: 1,
  position,
  question_type: "written",
  body: "연필 2자루와 공책 3권의 값은 3900원, 연필 3자루와 공책 2권의 값은 4600원이다. 연필 한 자루와 공책 한 권의 값을 각각 구하고, 세운 식이 무엇을 나타내는지 설명하시오.",
  figure: null,
  choices: [],
  answer: null,
});
const numberLine = (point: number, closed: boolean, left: boolean) => ({
  kind: "number_line" as const,
  min: -5,
  max: 5,
  tick_step: 1,
  label_step: 1,
  points: [],
  rays: [{ from: point, direction: left ? "left" : "right", closed }] as {
    from: number;
    direction: "left" | "right";
    closed: boolean;
  }[],
  segments: [],
});
const figureChoices = (id: number, position: number): Item => ({
  ...multiple(id, position),
  body: "일차부등식 $x+4 < 2$의 해를 수직선에 나타낸 것은?",
  choices: [
    { no: 1, text: "", figure: numberLine(-2, true, false) },
    { no: 2, text: "", figure: numberLine(2, false, true) },
    { no: 3, text: "", figure: numberLine(-2, false, true) },
    { no: 4, text: "", figure: numberLine(-2, false, false) },
    { no: 5, text: "", figure: numberLine(-2, true, true) },
  ],
});

const chipsOf = (
  total: number,
  answered: number[],
  errors: number[] = [],
): Chip[] =>
  Array.from({ length: total }, (_, at) => ({
    id: at + 1,
    position: at + 1,
    state: errors.includes(at + 1)
      ? "error"
      : answered.includes(at + 1)
        ? "answered"
        : "empty",
  }));
const quota = (remaining: number): Quota => ({
  limit: 3,
  used: 3 - remaining,
  remaining,
  unlimited: false,
  resets_at: null,
});

type Solve = {
  stage?: number;
  item: Item;
  answer: AnswerInput;
  total?: number;
  answered?: number[];
  errors?: number[];
  save?: SaveState;
  open?: boolean;
  remaining?: number;
  closed?: boolean;
  pageError?: string;
  changed?: number[];
  cheer?: boolean;
  /** No daily limit (the test accounts): no quota line at all. */
  unlimited?: boolean;
};
/** One question on the page, as diagnosis-view.tsx renders it. */
export function solveScene({
  stage = 1,
  item,
  answer,
  total = 16,
  answered = [],
  errors = [],
  save,
  open = false,
  remaining = 2,
  closed = false,
  pageError,
  changed = [],
  cheer = false,
  unlimited = false,
}: Solve) {
  const last = item.position === total;
  const has = (value: AnswerInput) =>
    "selected_choice" in value
      ? value.selected_choice > 0
      : value.written_text.trim().length > 0;
  const chips = chipsOf(total, answered, errors).map((chip) => ({
    ...chip,
    changed: changed.includes(chip.position),
  }));
  const current = item.position - 1;
  return (
    <div className="sv sv-solving sv-tight">
      <SolveContext unit={unit}>
        <BackLink href="/" label="단원 선택으로" />
      </SolveContext>
      <div className="sv-cols">
        <section className="sv-main" aria-labelledby="sv-question-title">
          <SolveHeader
            stage={stage}
            position={item.position}
            chips={chips}
            current={current}
            open={open}
            quotaZero={stage === 1 && remaining === 0}
            status={<SaveStatus state={save} />}
            action={<ReportButton reported={false} onClick={() => {}} />}
          />
          <QuestionSheet item={item} answer={answer} disabled={closed} />
          {closed ? (
            <ClosedAlert />
          ) : (
            <>
              {save === "error" && (
                <SaveAlert position={item.position} failure="offline" />
              )}
              <SolveActions
                isFirst={item.position === 1}
                isLast={last}
                canGo={has(answer)}
                hint={has(answer) ? null : hintText(item, last)}
                cheer={cheer}
                above={pageError && <InlineError text={pageError} />}
                onStop={stage === 2 ? () => {} : undefined}
              />
            </>
          )}
          <QuotaLine
            stage={stage}
            quota={
              unlimited
                ? { ...quota(remaining), unlimited: true }
                : quota(remaining)
            }
            quotaError={false}
          />
        </section>
      </div>
    </div>
  );
}

/** Stage 1 passed: the card in the column the last question filled. */
export function passScene(minHeight?: number) {
  return (
    <div className="sv sv-solving sv-tight">
      <SolveContext unit={unit}>
        <BackLink href="/" label="단원 선택으로" />
      </SolveContext>
      <div className="sv-cols">
        <section
          className="sv-main sv-main-pass"
          aria-labelledby="sv-question-title"
          style={minHeight ? { minHeight } : undefined}
        >
          <PassCard count={4} />
        </section>
      </div>
    </div>
  );
}

export const choose = (no: number) => ({ selected_choice: no });
const lastWritten = written(16, 16);
const writtenText =
  "연필 한 자루를 x원, 공책 한 권을 y원이라 하면 2x+3y=3900, 3x+2y=4600이다. 첫째 식은 첫 번째 값, 둘째 식은 두 번째 값을 나타낸다. 풀면 x=1200, y=500이다.";
const everything = Array.from({ length: 16 }, (_, at) => at + 1);

/** The page scenes (mockup `?s=`), without dialogs. */
export const solveScenes: { name: string; markup: ReactNode }[] = [
  {
    name: "base",
    markup: solveScene({
      item: multiple(3, 3),
      answer: choose(2),
      answered: [1, 2, 3],
      save: "saved",
    }),
  },
  {
    name: "unanswered",
    markup: solveScene({
      item: multiple(4, 4),
      answer: choose(0),
      answered: [1, 2, 3],
    }),
  },
  {
    name: "list-open",
    markup: solveScene({
      item: multiple(3, 3),
      answer: choose(2),
      answered: [1, 2, 3],
      save: "saved",
      open: true,
    }),
  },
  {
    name: "mid",
    markup: solveScene({
      item: multiple(12, 12),
      answer: choose(0),
      answered: everything.slice(0, 11),
    }),
  },
  {
    // Went back to 2 with 1~3 answered: 4 (the first not answered) is
    // reachable, 5 and on are not (decision 2).
    name: "back",
    markup: solveScene({
      item: multiple(2, 2),
      answer: choose(1),
      answered: [1, 2, 3],
      save: "saved",
    }),
  },
  {
    name: "n20",
    markup: solveScene({
      item: multiple(8, 8),
      answer: choose(0),
      total: 20,
      answered: everything.slice(0, 7),
    }),
  },
  {
    name: "n20-open",
    markup: solveScene({
      item: multiple(8, 8),
      answer: choose(0),
      total: 20,
      answered: everything.slice(0, 7),
      open: true,
    }),
  },
  {
    name: "written",
    markup: solveScene({
      item: written(5, 5),
      answer: { written_text: writtenText },
      answered: [1, 2, 3, 4, 5],
      save: "saved",
    }),
  },
  {
    name: "figure",
    markup: solveScene({
      item: figureChoices(11, 11),
      answer: choose(3),
      answered: everything.slice(0, 11),
      save: "saved",
    }),
  },
  {
    name: "savefail",
    markup: solveScene({
      item: multiple(3, 3),
      answer: choose(2),
      answered: [1, 2],
      errors: [3],
      save: "error",
    }),
  },
  {
    name: "savefail-moved",
    markup: solveScene({
      item: multiple(4, 4),
      answer: choose(0),
      answered: [1, 2],
      errors: [3],
      open: true,
    }),
  },
  {
    name: "closed",
    markup: solveScene({
      item: multiple(3, 3),
      answer: choose(2),
      answered: [1, 2, 3],
      closed: true,
    }),
  },
  {
    name: "last",
    markup: solveScene({
      item: lastWritten,
      answer: { written_text: writtenText },
      answered: everything,
      save: "saved",
    }),
  },
  {
    name: "err-changed",
    markup: solveScene({
      item: lastWritten,
      answer: { written_text: writtenText },
      answered: everything,
      save: "saved",
      open: true,
      changed: [3, 7],
      pageError: "3번·7번 답이 바뀌었어요. 확인하고 다시 제출해 주세요.",
    }),
  },
  {
    name: "cheer",
    markup: solveScene({
      item: multiple(9, 9),
      answer: choose(1),
      answered: everything.slice(0, 9),
      save: "saved",
      cheer: true,
    }),
  },
  {
    name: "real-a",
    markup: solveScene({ item: realLength[0], answer: choose(0) }),
  },
  {
    name: "real-b",
    markup: solveScene({ item: realLength[1], answer: choose(0) }),
  },
  {
    name: "stage2",
    markup: solveScene({
      stage: 2,
      item: multiple(19, 3, 2),
      answer: choose(0),
      total: 4,
      answered: [1, 2],
    }),
  },
  {
    name: "quota0",
    markup: solveScene({
      item: multiple(3, 3),
      answer: choose(2),
      answered: [1, 2, 3],
      save: "saved",
      remaining: 0,
    }),
  },
  { name: "pass", markup: passScene() },
  {
    name: "loaderr",
    markup: (
      <div className="sv">
        <BackLink href="/" label="단원 선택으로" />
        <LoadFailureScreen failure="offline" />
      </div>
    ),
  },
  {
    name: "missing",
    markup: (
      <div className="sv">
        <BackLink href="/" label="단원 선택으로" />
        <LoadFailureScreen failure="missing" />
      </div>
    ),
  },
  {
    name: "reload-submitted",
    markup: (
      <div className="sv">
        <BackLink href="/" label="단원 선택으로" />
        <ReloadScreen kind="submitted" />
      </div>
    ),
  },
  {
    name: "reload-unknown",
    markup: (
      <div className="sv">
        <BackLink href="/" label="단원 선택으로" />
        <ReloadScreen kind="unknown" error />
      </div>
    ),
  },
];

const noop = () => {};
/** Dialog contents in the page flow (Astryx `isInline`). */
export const dialogScenes: { name: string; markup: ReactNode }[] = [
  {
    name: "confirm",
    markup: (
      <SubmitDialog
        isOpen
        isInline
        stage={1}
        count={16}
        quota={quota(2)}
        onCancel={noop}
      />
    ),
  },
  {
    name: "confirm2",
    markup: (
      <SubmitDialog
        isOpen
        isInline
        stage={2}
        count={4}
        quota={null}
        onCancel={noop}
      />
    ),
  },
  {
    name: "err-net",
    markup: (
      <SubmitDialog
        isOpen
        isInline
        stage={1}
        count={16}
        quota={quota(2)}
        error="인터넷 연결이 끊겨 제출하지 못했어요. 연결을 확인하고 다시 제출해 주세요."
        onCancel={noop}
      />
    ),
  },
  {
    name: "no-quota",
    markup: (
      <SubmitDialog
        isOpen
        isInline
        stage={1}
        count={16}
        quota={quota(0)}
        onCancel={noop}
      />
    ),
  },
  {
    name: "stop2",
    markup: <StopDialog isOpen isInline unanswered={2} onCancel={noop} />,
  },
  { name: "grading", markup: <GradingDialog isOpen isInline phase="start" /> },
  {
    name: "grading-slow",
    markup: <GradingDialog isOpen isInline phase="slow" />,
  },
];

/**
 * The step bar measures itself in the app (`ResizeObserver`); a static
 * render cannot, so it is drawn grouped, measured here with the real
 * layout, and drawn again with the mode `stepModeFor` picks.
 */
export const withStepMode = (markup: ReactNode, mode: StepMode) => (
  <StepModeOverride.Provider value={mode}>{markup}</StepModeOverride.Provider>
);
export async function stepModeOn(page: Page): Promise<StepMode | null> {
  const found = await page.evaluate(() => {
    const row = document.querySelector(".st-row");
    const list = document.querySelector(".st-steps");
    return row && list
      ? {
          width: row.getBoundingClientRect().width,
          count: list.children.length,
          viewport: window.innerWidth,
        }
      : null;
  });
  return found ? stepModeFor(found.width, found.count, found.viewport) : null;
}

/** The protected layout around a page: the tab bar after the body (F28). */
export async function showSolve(
  page: Page,
  markup: ReactNode,
  theme: "light" | "dark",
) {
  await page.emulateMedia({ colorScheme: theme });
  await page.setContent(solvePage(withStepMode(markup, "grouped")));
  const mode = await stepModeOn(page);
  if (mode === "direct")
    await page.setContent(solvePage(withStepMode(markup, "direct")));
  await page.evaluate((mode) => {
    document.documentElement.dataset.theme = mode;
  }, theme);
  await page.evaluate(() => document.fonts.ready);
}
function solvePage(markup: ReactNode) {
  const body = renderToStaticMarkup(
    <div className="protected-layout">
      <a className="skip-link" href="#main-content">
        본문으로 건너뛰기
      </a>
      <aside className="study-sidebar" />
      <PhoneHeader home="/" />
      <div className="protected-content" id="main-content">
        <main className="study-page">{markup}</main>
      </div>
      <PhoneTabBar
        items={[...studentItems, accountItem]}
        pathname="/"
        section="learn"
      />
    </div>,
  );
  return `<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover"><style>${solveStyles}</style><body style="background:var(--color-background-body)"><div data-astryx-theme="concept" style="display:contents">${body}</div></body>`;
}
