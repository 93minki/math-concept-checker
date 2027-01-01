import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import {
  ApiError,
  type Diagnosis,
  type Item,
  type Report,
} from "@/lib/diagnosis-api";
import ReportView, { failureOf, waitDelay } from "./report-view";
import ResultMap from "./result-map";
import { StepModeOverride } from "./step-bar";

const mocks = vi.hoisted(() => ({
  getDiagnosis: vi.fn(),
  getReport: vi.fn(),
  push: vi.fn(),
}));
vi.mock("next/navigation", () => {
  const router = { push: mocks.push, replace: vi.fn(), back: vi.fn() };
  return { useRouter: () => router };
});
vi.mock("@/lib/diagnosis-api", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/diagnosis-api")>()),
  ...mocks,
}));
vi.mock("@/lib/supabase/client", () => ({
  createClient: () => ({
    auth: {
      getSession: async () => ({ data: { session: { access_token: "t" } } }),
      onAuthStateChange: () => ({
        data: { subscription: { unsubscribe: () => {} } },
      }),
    },
  }),
}));
vi.mock("@/lib/env", () => ({
  publicEnv: {
    NEXT_PUBLIC_SUPABASE_URL: "https://abcdefghijklmnopqrst.supabase.co",
    NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: "sb_publishable_REPLACE_ME",
    NEXT_PUBLIC_API_BASE_URL: "http://localhost:8000",
  },
}));

beforeEach(() => vi.resetAllMocks());
afterEach(cleanup);

const choice = (no: number, text: string) => ({ no, text, figure: null });
const mc = (
  id: number,
  stage: number,
  position: number,
  selected: number | null,
  correct = 3,
): Item => ({
  id,
  stage,
  position,
  question_type: "multiple_choice",
  body: `문제 ${id}`,
  figure: null,
  choices: [choice(1, "$1$"), choice(2, "$9$"), choice(3, "$13$")],
  answer:
    selected === null
      ? null
      : { selected_choice: selected, written_text: null, updated_at: "now" },
  result:
    selected === null
      ? null
      : {
          passed: selected === correct,
          explanation: `해설 ${id}`,
          correct_choice: correct,
        },
});
const items: Item[] = [
  mc(1, 1, 1, 2),
  mc(2, 1, 2, 3),
  mc(3, 2, 1, 3),
  mc(4, 2, 2, null),
];
const diagnosis: Diagnosis = {
  id: "d",
  status: "completed",
  abort_reason: null,
  started_at: "2026-11-13T01:00:00Z",
  stage1_submitted_at: "2026-11-13T01:10:00Z",
  unit: {
    id: 1,
    grade: "중1",
    number: 1,
    name: "소인수분해",
    publisher: "동아출판",
    status: "full",
  },
  items,
};
const concept = (
  name: string,
  stage: string | null,
  item_ids: number[],
  misconceptions: string[] = [],
): Report["concepts"][number] => ({
  name,
  stage,
  not_measured: stage === null,
  deep_not_attempted: false,
  deep_not_measured: false,
  misconceptions,
  item_ids,
});
const report: Report = {
  unit_stage: "아직 이해 못 함",
  concepts: [
    concept("준비 안 된 개념", null, []),
    concept(
      "소수와 합성수",
      "아직 이해 못 함",
      [1],
      ["1이 아닌 홀수는 모두 소수라고 생각한다."],
    ),
    concept("거듭제곱", "깊이 이해", [2, 3, 4]),
  ],
  text: {
    not_understood: "소수와 합성수가 아직 어려워요.",
    misconception_explanations: "홀수를 소수로 볼 수 있어요.",
    next_steps:
      "먼저 $9$를 $3$으로 나누어 보세요. 다음으로 소인수분해를 해 보세요.",
  },
};

async function show(
  extra: Partial<Parameters<typeof ReportView>[0]> = {},
  result: Report = report,
) {
  mocks.getReport.mockResolvedValue(result);
  const view = render(<ReportView diagnosis={diagnosis} {...extra} />);
  await screen.findByRole("heading", { level: 2, name: /소인수분해,/ });
  return view;
}

test("판정이 제목 크기 한 줄이고 숫자 점수는 없다 (F2, F3)", async () => {
  await show();
  expect(
    screen.getByRole("heading", { level: 1, name: "이해도 리포트" }),
  ).toBeTruthy();
  expect(screen.getByText("중1 · 1단원", { exact: false })).toBeTruthy();
  expect(
    screen.getByRole("heading", {
      level: 2,
      name: "소인수분해, 아직 이해하지 못했어요",
    }),
  ).toBeTruthy();
  expect(
    screen.getByRole("img", { name: "단원 이해 단계: 아직 이해 못 함" }),
  ).toBeTruthy();
  const scope = document.querySelector(".rp-scope")!;
  expect(scope.textContent).toContain(
    "측정한 2개 개념 중 거듭제곱은 깊이 이해했어요.",
  );
  expect(scope.textContent).toContain("다시 볼 개념: 소수와 합성수");
  expect(scope.textContent).toContain("1개 개념은 이번에 문제가 없었어요.");
  expect(document.body.textContent).not.toMatch(/\d+\s*(점|%)/);
  // Re-critique F23: a report that was already there is not announced.
  expect(document.body.textContent).not.toContain("리포트를 다 썼어요");
  expect(document.querySelector(".rp-wait")).toBeNull();
});

test("기다리게 한 리포트만 도착을 읽는다 (재크리틱 F1, F23)", async () => {
  let arrive: (value: Report) => void = () => {};
  mocks.getReport.mockReturnValue(
    new Promise<Report>((resolve) => {
      arrive = resolve;
    }),
  );
  render(<ReportView diagnosis={diagnosis} />);
  // Before the short delay: only the name, no box and no results yet.
  expect(document.querySelector(".rp-wait")).toBeNull();
  expect(screen.queryByRole("heading", { name: "문제별 결과" })).toBeNull();
  const wait = await screen.findByRole(
    "heading",
    { name: "리포트를 쓰고 있어요" },
    { timeout: waitDelay + 1000 },
  );
  expect(wait).toBeTruthy();
  expect(document.querySelector(".rp-hold")).toBeTruthy();
  expect(screen.getByRole("heading", { name: "문제별 결과" })).toBeTruthy();
  arrive(report);
  await screen.findByRole("heading", { level: 2, name: /소인수분해,/ });
  expect(document.querySelector(".rp-hold")).toBeNull();
  expect(
    screen
      .getAllByRole("status")
      .some((node) =>
        node.textContent?.startsWith("리포트를 다 썼어요. 소인수분해, 아직"),
      ),
  ).toBe(true);
});

test("정보 줄 끝의 날짜와 상태는 한 묶음이다 (재크리틱 F18)", async () => {
  await show();
  const line = document.querySelector(".rp-name p")!;
  expect(line.textContent).toMatch(/^중1 · 1단원 · .+에 시작 · 완료$/);
  expect(line.querySelector(".rp-when .rp-nowrap")?.textContent).toBe(
    "시작 · 완료",
  );
});

test("개념 순서와 말투: 측정 못 한 개념은 맨 아래, 오개념은 …했을 수 있어요 (F10)", async () => {
  await show();
  const names = [...document.querySelectorAll(".rp-concept h3")].map(
    (node) => node.textContent,
  );
  expect(names).toEqual(["소수와 합성수", "거듭제곱", "준비 안 된 개념"]);
  expect(
    document.querySelector(".rp-concept:last-child .rp-cstage")?.textContent,
  ).toBe("이번엔 문제가 없었어요");
  expect(
    screen.getByText("1이 아닌 홀수는 모두 소수라고 생각했을 수 있어요."),
  ).toBeTruthy();
});

test("다음 학습 방향만 펼쳐 두고 AI 설명은 접는다, 빈 절은 숨긴다 (F8, F9, 재크리틱 F5)", async () => {
  await show();
  const headings = [...document.querySelectorAll(".rp-side h2")].map(
    (node) => node.textContent,
  );
  expect(headings).toEqual(["다음 학습 방향"]);
  expect(document.querySelectorAll(".rp-next li")).toHaveLength(2);
  // The misconceptions are in their concept; the AI's paragraphs folded.
  const more = document.querySelector<HTMLDetailsElement>("details.rp-more")!;
  expect(more.open).toBe(false);
  expect(
    [...more.querySelectorAll("h3")].map((node) => node.textContent),
  ).toEqual(["이해하지 못한 부분", "헷갈렸을 수 있는 부분"]);
  expect(document.querySelectorAll(".rp-mis")).toHaveLength(1);
  cleanup();
  await show(
    {},
    {
      ...report,
      unit_stage: "깊이 이해",
      concepts: [concept("거듭제곱", "깊이 이해", [2])],
      text: {
        not_understood: "이번 진단에서 아직 이해하지 못한 부분은 없어요.",
        misconception_explanations: "이번 진단에서 나타난 오개념은 없어요.",
        next_steps: "다른 문제도 풀어 보세요.",
      },
    },
  );
  expect(
    [...document.querySelectorAll(".rp-side h2")].map((n) => n.textContent),
  ).toEqual(["다음 학습 방향"]);
  expect(document.querySelector(".rp-next ol")).toBeNull();
  expect(document.querySelector("details.rp-more")).toBeNull();
});

test("관련 문제 링크는 그 문제를 열고 제목에 포커스한다 (F4)", async () => {
  await show();
  const link = screen.getByRole("link", { name: "심화 1번, 맞음, 그 문제로" });
  fireEvent.click(link);
  const title = screen.getByRole("heading", {
    level: 3,
    name: "심화 문제 1번",
  });
  await waitFor(() => expect(document.activeElement).toBe(title));
  expect(
    screen
      .getAllByRole("status")
      .some((node) => node.textContent === "심화 문제 1번, 맞았어요"),
  ).toBe(true);
});

test("맞힌 보기는 ✓ 내 답 · 정답, 틀린 보기는 ✗ 내 답 (F5)", async () => {
  await show();
  // 기본 1번: picked 2, right 3.
  expect(document.querySelector(".report-choice-wrong")?.textContent).toContain(
    "✗ 내 답",
  );
  fireEvent.click(screen.getByRole("button", { name: "다음 문제" }));
  expect(
    document.querySelector(".report-choice-correct .report-choice-label")
      ?.textContent,
  ).toBe("✓ 내 답 · 정답");
});

test("첫 문제에는 이전이 없고 넘기면 위치와 결과를 읽는다 (F19)", async () => {
  await show();
  expect(screen.queryByRole("button", { name: "이전 문제" })).toBeNull();
  expect(screen.getByText("틀렸어요")).toBeTruthy();
  fireEvent.click(screen.getByRole("button", { name: "다음 문제" }));
  expect(
    screen.getByRole("heading", { level: 3, name: "기본 문제 2번" }),
  ).toBeTruthy();
  expect(
    screen
      .getAllByRole("status")
      .some((node) => node.textContent === "기본 문제 2번, 맞았어요"),
  ).toBe(true);
  fireEvent.click(screen.getByRole("button", { name: "이전 문제" }));
  expect(
    screen
      .getAllByRole("status")
      .some((node) => node.textContent === "기본 문제 1번, 틀렸어요"),
  ).toBe(true);
});

test.each(["direct", "grouped"] as const)(
  "칸 지도는 맞음·틀림·안 풂을 이름으로 말한다 (%s)",
  (mode) => {
    const onPick = vi.fn();
    render(
      <StepModeOverride.Provider value={mode}>
        <ResultMap items={items} current={1} onPick={onPick} />
      </StepModeOverride.Provider>,
    );
    if (mode === "grouped") {
      const cells = document.querySelector(".st-steps")!;
      expect(cells.getAttribute("aria-hidden")).toBe("true");
      fireEvent.click(
        screen.getByRole("button", { name: "문제 번호로 고르기" }),
      );
    }
    // Re-critique F27: the wrong question being shown keeps its cross.
    const now = document.querySelector(".st-steps li[data-current]")!;
    expect(now.querySelector(".st-num")?.textContent).toBe("1");
    expect(now.querySelector('.st-flag[data-k="bad"]')).toBeTruthy();
    const names = screen
      .getAllByRole("button", { name: /문제 \d번, / })
      .map((node) => node.getAttribute("aria-label"));
    expect(names).toEqual([
      "기본 문제 1번, 틀림, 지금 보는 문제",
      "기본 문제 2번, 맞음",
      "심화 문제 1번, 맞음",
      "심화 문제 2번, 풀지 않음",
    ]);
    fireEvent.click(
      screen.getByRole("button", { name: "심화 문제 2번, 풀지 않음" }),
    );
    expect(onPick).toHaveBeenCalledWith(4);
  },
);

test("채점 근거의 $…$만 수식으로 그리고 나머지는 그대로 둔다 (F11)", async () => {
  const written: Item = {
    ...mc(1, 1, 1, null),
    question_type: "written",
    choices: [],
    answer: {
      selected_choice: null,
      written_text: "(x+3)(x+4)",
      updated_at: "now",
    },
    result: {
      passed: false,
      explanation: "해설",
      model_answer: "모범",
      elements: [
        {
          description: "인수분해",
          met: true,
          reason: "$(x+3)(x+4)$라고 썼어요.",
        },
        {
          description: "전개",
          met: false,
          reason: "x^2+7x+12를 정리하지 않았어요.",
        },
      ],
    },
  };
  mocks.getReport.mockResolvedValue(report);
  render(<ReportView diagnosis={{ ...diagnosis, items: [written] }} />);
  await screen.findByText("미충족");
  const reasons = document.querySelectorAll(".rp-els li > p");
  expect(reasons[0].querySelector(".katex")).toBeTruthy();
  expect(reasons[1].querySelector(".katex")).toBeNull();
  expect(reasons[1].textContent).toBe("x^2+7x+12를 정리하지 않았어요.");
});

test.each([
  [
    new ApiError(503, { code: "report_failed" }),
    "리포트를 만들지 못했어요",
    "다시 시도",
  ],
  [
    new ApiError(409, { code: "answers_changed" }),
    "다른 창에서 답이 바뀌었어요",
    "다시 시도",
  ],
  [
    new ApiError(409, { code: "no_report" }),
    "이 진단은 아직 리포트를 만들 수 없어요",
    "새로 고침",
  ],
  [new TypeError("Failed to fetch"), "리포트를 만들지 못했어요", "다시 시도"],
])("오류 코드별 문구 (F12): %s", async (error, title, action) => {
  mocks.getReport.mockRejectedValueOnce(error).mockResolvedValue(report);
  render(<ReportView diagnosis={diagnosis} />);
  const alert = await screen.findByRole("alert");
  expect(within(alert).getByRole("heading", { name: title })).toBeTruthy();
  await waitFor(() => expect(document.activeElement).toBe(alert));
  // The results are there while it failed (F15).
  expect(screen.getByRole("heading", { name: "문제별 결과" })).toBeTruthy();
  const button = within(alert).getByRole("button", { name: action });
  if (action === "다시 시도") {
    fireEvent.click(button);
    expect(
      await screen.findByRole("heading", { level: 2, name: /소인수분해,/ }),
    ).toBeTruthy();
  }
});

test("쓰는 중에는 문제별 결과를 먼저 볼 수 있다고 말한다 (F15, 재크리틱 F12)", async () => {
  mocks.getReport.mockReturnValue(new Promise(() => {}));
  render(<ReportView diagnosis={diagnosis} />);
  await screen.findByRole(
    "heading",
    { name: "리포트를 쓰고 있어요" },
    { timeout: waitDelay + 1000 },
  );
  const wait = document.querySelector(".rp-wait")!;
  expect(wait.getAttribute("role")).toBe("status");
  expect(wait.textContent).toContain(
    "문제별 결과는 아래에서 먼저 볼 수 있어요",
  );
  expect(wait.textContent).toContain("조금 걸릴 수 있어요");
  expect(
    screen.getByRole("heading", { level: 1, name: "이해도 리포트" }),
  ).toBeTruthy();
});

test.each([
  ["submit", "지난 기록 보기", "/history"],
  ["history", "지난 기록으로", "/history"],
  ["reports", "내 신고로", "/reports"],
] as const)("마무리 버튼 (F1): %s", async (from, label, href) => {
  await show({ from });
  const end = screen.getByRole("region", { name: "리포트 끝" });
  expect(
    within(end)
      .getByRole("link", { name: "다음 단원 고르기" })
      .getAttribute("href"),
  ).toBe("/");
  expect(
    within(end).getByRole("link", { name: label }).getAttribute("href"),
  ).toBe(href);
});

test("아직 이해 못 함이면 틀린 문제부터 다시 보기가 주 버튼이고 첫 틀린 문제를 연다 (재크리틱 F2)", async () => {
  await show();
  const end = screen.getByRole("region", { name: "리포트 끝" });
  expect(end.textContent).toContain("틀린 문제부터 하나씩 다시 봐요.");
  const buttons = within(end)
    .getAllByRole("button")
    .concat(within(end).getAllByRole("link"));
  expect(buttons.map((node) => node.textContent)).toEqual([
    "틀린 문제부터 다시 보기",
    "다음 단원 고르기",
    "지난 기록으로",
  ]);
  // Only at the page's end: the summary has no buttons (user decision
  // 2027-01-01).
  expect(document.querySelector(".rp-side .rp-actions")).toBeNull();
  expect(
    screen.getAllByRole("button", { name: "틀린 문제부터 다시 보기" }),
  ).toHaveLength(1);
  fireEvent.click(screen.getByRole("button", { name: "다음 문제" }));
  fireEvent.click(
    within(end).getByRole("button", { name: "틀린 문제부터 다시 보기" }),
  );
  const title = screen.getByRole("heading", {
    level: 3,
    name: "기본 문제 1번",
  });
  await waitFor(() => expect(document.activeElement).toBe(title));
});

test("깊이 이해면 다음 단원 고르기가 주 버튼이다 (재크리틱 F2)", async () => {
  await show(
    {},
    {
      ...report,
      unit_stage: "깊이 이해",
      concepts: [concept("거듭제곱", "깊이 이해", [2, 3])],
    },
  );
  const end = screen.getByRole("region", { name: "리포트 끝" });
  expect(
    within(end).queryByRole("button", { name: "틀린 문제부터 다시 보기" }),
  ).toBeNull();
  expect(end.textContent).toContain("다른 단원도 확인해 볼까요?");
});

test("처음 여는 문제는 첫 틀린 문제, ?item=이 있으면 그 문제 (재크리틱 F4)", async () => {
  const first = [mc(1, 1, 1, 3), mc(2, 1, 2, 2), mc(3, 2, 1, 2)];
  await show({ diagnosis: { ...diagnosis, items: first } });
  expect(document.getElementById("rp-q-title")?.textContent).toBe(
    "기본 문제 2번",
  );
  cleanup();
  await show({ diagnosis: { ...diagnosis, items: first }, focusItem: 3 });
  expect(document.getElementById("rp-q-title")?.textContent).toBe(
    "심화 문제 1번",
  );
});

test("관련 문제의 안 푼 문제는 글자로, 결과 머리는 다시 볼 문제 수 (재크리틱 F20, F21)", async () => {
  await show();
  const link = screen.getByRole("link", {
    name: "심화 2번, 풀지 않음, 그 문제로",
  });
  expect(link.textContent).toBe("심화 2번안 풂");
  expect(document.querySelector(".rp-missed")?.textContent).toBe(
    "다시 볼 문제 1개",
  );
});

test("개념 목록 앞에 문제별 결과로 건너뛰는 링크가 있다 (재크리틱 F9)", async () => {
  await show();
  const skip = screen.getByRole("link", { name: "문제별 결과로 건너뛰기" });
  const concepts = document.querySelector(".rp-concepts")!;
  expect(
    skip.compareDocumentPosition(concepts) & Node.DOCUMENT_POSITION_FOLLOWING,
  ).toBeTruthy();
  fireEvent.click(skip);
  await waitFor(() => expect(document.activeElement?.id).toBe("rp-q-title"));
});

test("코드 없는·모르는 409는 일반 실패다 (재크리틱 F11)", () => {
  expect(failureOf(new ApiError(409))).toBe("failed");
  expect(failureOf(new ApiError(409, { code: "other" }))).toBe("failed");
  expect(failureOf(new ApiError(409, { code: "answers_changed" }))).toBe(
    "answers_changed",
  );
  expect(failureOf(new ApiError(409, { code: "no_report" }))).toBe("no_report");
});

test("다시 시도도 실패하면 다른 글로 알린다 (재크리틱 F10)", async () => {
  mocks.getReport.mockRejectedValue(
    new ApiError(503, { code: "report_failed" }),
  );
  render(<ReportView diagnosis={diagnosis} />);
  const alert = await screen.findByRole("alert");
  expect(alert.textContent).toContain("리포트를 만들지 못했어요");
  fireEvent.click(within(alert).getByRole("button", { name: "다시 시도" }));
  expect(
    await screen.findByRole("heading", {
      name: "다시 시도했지만 또 만들지 못했어요",
    }),
  ).toBeTruthy();
});

test("기간이 지나 끝난 리포트는 답한 문제까지로 만들었다고 말한다", async () => {
  mocks.getDiagnosis.mockResolvedValue({
    ...diagnosis,
    status: "aborted",
    abort_reason: "expired",
  });
  await show({
    diagnosis: { ...diagnosis, status: "aborted", abort_reason: "expired" },
  });
  expect(
    screen.getByText(
      /3일이 지나 진단이 끝났어요. 답한 문제까지로 만든 리포트예요./,
    ),
  ).toBeTruthy();
});
