import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import UnitSelection from "./unit-selection";
import DiagnosisView from "./diagnoses/[id]/diagnosis-view";
import { ApiError, type Diagnosis, type Unit } from "@/lib/diagnosis-api";

const mocks = vi.hoisted(() => ({
  getUnits: vi.fn(),
  getQuota: vi.fn(),
  stopStage2: vi.fn(),
  startDiagnosis: vi.fn(),
  getDiagnosis: vi.fn(),
  saveAnswer: vi.fn(),
  submitStage: vi.fn(),
  getReport: vi.fn(),
  push: vi.fn(),
}));
vi.mock("next/navigation", () => {
  const router = { push: mocks.push, replace: vi.fn() };
  return {
    useRouter: () => router,
    useSearchParams: () => new URLSearchParams(),
  };
});
const auth = vi.hoisted(() => ({
  token: "test",
  listener: null as null | ((event: string, session: unknown) => void),
}));
vi.mock("@/lib/supabase/client", () => ({
  createClient: () => ({
    auth: {
      getSession: async () => ({
        data: { session: { access_token: auth.token } },
      }),
      onAuthStateChange: (
        listener: (event: string, session: unknown) => void,
      ) => {
        auth.listener = listener;
        return { data: { subscription: { unsubscribe: () => {} } } };
      },
    },
  }),
}));
vi.mock("@/lib/diagnosis-api", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/diagnosis-api")>()),
  ...mocks,
}));
vi.mock("@/lib/env", () => ({
  publicEnv: {
    NEXT_PUBLIC_SUPABASE_URL: "https://abcdefghijklmnopqrst.supabase.co",
    NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: "sb_publishable_REPLACE_ME",
    NEXT_PUBLIC_API_BASE_URL: "http://localhost:8000",
  },
}));
const units: Unit[] = [
  {
    id: 1,
    grade: "중1",
    number: 1,
    name: "문자와 식",
    publisher: "동아출판",
    aliases: ["문자식"],
    concepts: ["문자의 뜻", "식의 값"],
    status: "partial",
    in_progress_diagnosis_id: "old",
    latest_result: null,
  },
  {
    id: 2,
    grade: "중2",
    number: 2,
    name: "도형",
    publisher: "동아출판",
    aliases: [],
    concepts: [],
    status: "unavailable",
    in_progress_diagnosis_id: null,
    latest_result: null,
  },
];
const threeGrades: Unit[] = [
  ...units,
  { ...units[1], id: 3, grade: "중3", name: "도형과 식", status: "full" },
];
test("단원을 불러올 때 상태 화면은 학년 탭 뒤에 있다", () => {
  mocks.getUnits.mockReturnValue(new Promise(() => {}));
  render(<UnitSelection />);
  const tabs = screen.getByRole("tablist", { name: "학년 선택" });
  const loading = screen.getByRole("status");
  expect(loading.textContent).toContain("단원을 불러오고 있어요");
  expect(
    tabs.compareDocumentPosition(loading) & Node.DOCUMENT_POSITION_FOLLOWING,
  ).toBeTruthy();
});
test("학년 탭과 검색 및 진행 상태", async () => {
  mocks.getUnits.mockResolvedValue(threeGrades);
  render(<UnitSelection />);
  expect(
    screen.getByRole("heading", { level: 1, name: "진단할 단원을 골라요" }),
  ).toBeTruthy();
  // Desktop opens the unit in progress right away (decision 5).
  const panel = await screen.findByRole("region", { name: "단원 내용" });
  expect(
    within(panel).getByRole("heading", { name: "1. 문자와 식" }),
  ).toBeTruthy();
  expect(within(panel).getByText("진행 중")).toBeTruthy();
  expect(within(panel).getByRole("link", { name: "이어서 풀기" })).toBeTruthy();
  expect(screen.getAllByRole("tab")).toHaveLength(3);
  // The grade tabs carry the grade alone; no "N/M" count (decision 5).
  for (const tab of screen.getAllByRole("tab"))
    expect(tab.textContent).not.toMatch(/\d+\/\d+|정복/);
  expect(document.querySelector(".grade-tab-count")).toBeNull();
  expect(screen.getByText("동아출판 기준")).toBeTruthy();
  fireEvent.click(screen.getByRole("tab", { name: "중3" }));
  fireEvent.click(
    screen.getByRole("button", { name: "2. 도형과 식, 시작 전" }),
  );
  expect(screen.getByRole("heading", { name: "2. 도형과 식" })).toBeTruthy();
  expect(screen.queryByRole("heading", { name: "1. 문자와 식" })).toBeNull();
  fireEvent.change(screen.getByLabelText("단원 검색"), {
    target: { value: "식" },
  });
  // One results card: grade subheadings and one button per row (F3), no
  // path and no start buttons; the count is a live line (F5).
  const results = screen.getByRole("region", { name: "검색 결과" });
  expect(results.querySelector(".path-node")).toBeNull();
  expect(
    [...results.querySelectorAll("h3")].map((node) => node.textContent),
  ).toEqual(["중1", "중3"]);
  const rows = within(results).getAllByRole("button");
  expect(
    rows.map((row) => row.querySelector(".search-text")?.textContent),
  ).toEqual(["1. 문자와 식진행 중", "2. 도형과 식시작 전"]);
  for (const row of rows)
    expect(row.querySelector(".path-dot")?.getAttribute("aria-hidden")).toBe(
      "true",
    );
  expect(within(results).queryByRole("link")).toBeNull();
  expect(
    within(results).queryByRole("button", { name: /진단 시작하기/ }),
  ).toBeNull();
  const count = screen.getByText("검색 결과 2개");
  expect(count.getAttribute("aria-live")).toBe("polite");
  // The tabs, which would have no selected tab, give way to grade chips (F4).
  expect(screen.queryAllByRole("tab")).toHaveLength(0);
  const chips = screen.getByRole("group", { name: "학년 거르기" });
  expect(
    ["전체", "중1", "중2", "중3"].map((name) => [
      name,
      within(chips).getByRole("button", { name }).getAttribute("aria-pressed"),
    ]),
  ).toEqual([
    ["전체", "true"],
    ["중1", "false"],
    ["중2", "false"],
    ["중3", "false"],
  ]);
  // A row opens the same details as the path.
  fireEvent.click(rows[1]);
  const opened = screen.getByRole("region", { name: "단원 내용" });
  expect(
    within(opened).getByRole("heading", { name: "2. 도형과 식" }),
  ).toBeTruthy();
  expect(
    within(opened).getByRole("button", { name: "진단 시작하기" }),
  ).toBeTruthy();
  expect(rows[1].getAttribute("aria-current")).toBe("true");
});
test("검색 중 학년 탭은 결과를 그 학년으로 거르고 지우면 돌아온다", async () => {
  mocks.getUnits.mockResolvedValue(threeGrades);
  render(<UnitSelection />);
  await screen.findByRole("region", { name: "단원 내용" });
  fireEvent.click(screen.getByRole("tab", { name: "중3" }));
  const input = screen.getByLabelText("단원 검색");
  fireEvent.change(input, { target: { value: "식" } });
  const chips = screen.getByRole("group", { name: "학년 거르기" });
  fireEvent.click(within(chips).getByRole("button", { name: "중3" }));
  expect(screen.getByText("검색 결과 1개 · 중3")).toBeTruthy();
  expect(
    within(chips)
      .getByRole("button", { name: "중3" })
      .getAttribute("aria-pressed"),
  ).toBe("true");
  const results = screen.getByRole("region", { name: "검색 결과" });
  expect(within(results).queryByText("1. 문자와 식")).toBeNull();
  fireEvent.click(within(chips).getByRole("button", { name: "중2" }));
  expect(
    screen.getByText(
      "중2에는 맞는 결과가 없어요. “전체”를 누르면 다른 학년 결과가 보여요.",
    ),
  ).toBeTruthy();
  fireEvent.click(within(chips).getByRole("button", { name: "전체" }));
  expect(screen.getByText("검색 결과 2개")).toBeTruthy();
  // The clear button empties the field; the map comes back on the last grade.
  fireEvent.click(screen.getByRole("button", { name: "단원 검색 지우기" }));
  expect((input as HTMLInputElement).value).toBe("");
  expect(screen.queryByRole("region", { name: "검색 결과" })).toBeNull();
  expect(
    screen.getByRole("tab", { name: "중3" }).getAttribute("aria-selected"),
  ).toBe("true");
});
test("검색 결과가 없으면 다음 행동을 알려 주고 지우기 버튼을 둔다", async () => {
  mocks.getUnits.mockResolvedValue(threeGrades);
  render(<UnitSelection />);
  await screen.findByRole("region", { name: "단원 내용" });
  const input = screen.getByLabelText("단원 검색");
  fireEvent.change(input, { target: { value: "미분" } });
  const message = screen.getByText(
    "‘미분’과 맞는 단원이나 개념이 없어요. 짧게(예: 방정식) 찾아보거나 학년에서 골라 보세요.",
  );
  expect(message.getAttribute("aria-live")).toBe("polite");
  fireEvent.change(input, { target: { value: "도형" } });
  fireEvent.change(input, { target: { value: "없는개념" } });
  expect(screen.getByText(/^‘없는개념’과 맞는/)).toBeTruthy();
  fireEvent.change(input, { target: { value: "가나" } });
  expect(screen.getByText(/^‘가나’와 맞는/)).toBeTruthy();
  fireEvent.click(screen.getByRole("button", { name: "검색어 지우기" }));
  expect((input as HTMLInputElement).value).toBe("");
  expect(document.activeElement).toBe(input);
  expect(screen.getByRole("tab", { name: "중1" })).toBeTruthy();
});
test("검색 중에도 남은 개념 체크 배지가 결과 머리에 보인다", async () => {
  mocks.getUnits.mockResolvedValue(threeGrades);
  render(<UnitSelection />);
  await screen.findByText("오늘 남은 개념 체크 3/3");
  fireEvent.change(screen.getByLabelText("단원 검색"), {
    target: { value: "식" },
  });
  expect(document.querySelector(".search-head")?.textContent).toContain(
    "오늘 남은 개념 체크 3/3",
  );
});
test("개념 이름으로 찾으면 찾은 개념을 결과 줄에 보인다", async () => {
  mocks.getUnits.mockResolvedValue(threeGrades);
  render(<UnitSelection />);
  await screen.findByRole("region", { name: "단원 내용" });
  fireEvent.change(screen.getByLabelText("단원 검색"), {
    target: { value: "식의 값" },
  });
  const results = screen.getByRole("region", { name: "검색 결과" });
  expect(screen.getByText("검색 결과 1개")).toBeTruthy();
  expect(
    within(results).getByRole("button", {
      name: "1. 문자와 식진행 중 · 개념 “식의 값”에서 찾았어요",
    }),
  ).toBeTruthy();
});
test("학년 탭은 단원 영역을 가리키고 패널 경고를 내지 않는다", async () => {
  const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
  mocks.getUnits.mockResolvedValue(threeGrades);
  try {
    render(<UnitSelection />);
    await screen.findByRole("button", { name: "1. 문자와 식, 진행 중" });
    for (const grade of ["중1", "중2", "중3"]) {
      const tab = screen.getByRole("tab", { name: grade });
      const panelId = tab.getAttribute("aria-controls");
      expect(panelId).toBeTruthy();
      const panel = document.getElementById(panelId ?? "");
      expect(panel).toBeTruthy();
      expect(panel?.getAttribute("role")).toBe("tabpanel");
      expect(panel?.getAttribute("aria-labelledby")).toBe(tab.id);
    }
    expect(
      warn.mock.calls.some((call) =>
        call.some(
          (part) =>
            typeof part === "string" && part.includes("controls nothing"),
        ),
      ),
    ).toBe(false);
  } finally {
    warn.mockRestore();
  }
});
const diagnosis: Diagnosis = {
  id: "d",
  status: "stage1",
  abort_reason: null,
  started_at: "",
  stage1_submitted_at: null,
  unit: units[0],
  items: [
    {
      id: 1,
      stage: 1,
      position: 1,
      question_type: "multiple_choice",
      body: "$x$",
      figure: null,
      choices: [
        { no: 1, text: "하나", figure: null },
        { no: 2, text: "둘", figure: null },
      ],
      answer: null,
    },
    {
      id: 2,
      stage: 1,
      position: 2,
      question_type: "written",
      body: "설명해요",
      figure: null,
      choices: [],
      answer: null,
    },
  ],
};
const dialogProto = HTMLDialogElement.prototype;
const showModal = dialogProto.showModal;
const closeDialog = dialogProto.close;
beforeEach(() => {
  vi.resetAllMocks();
  mocks.getUnits.mockResolvedValue(units);
  mocks.getQuota.mockResolvedValue({
    limit: 3,
    used: 0,
    remaining: 3,
    unlimited: false,
    resets_at: "2026-11-16T00:00:00+09:00",
  });
  mocks.getDiagnosis.mockResolvedValue(diagnosis);
  mocks.saveAnswer.mockResolvedValue({});
  dialogProto.showModal = function (this: HTMLDialogElement) {
    this.open = true;
  };
  dialogProto.close = function (this: HTMLDialogElement) {
    this.open = false;
  };
});
afterEach(() => {
  // The remembered grade (F15) must not leak from one test to the next.
  localStorage.clear();
  if (typeof showModal === "function") {
    dialogProto.showModal = showModal;
  }
  if (typeof closeDialog === "function") {
    dialogProto.close = closeDialog;
  } else {
    dialogProto.close = function (this: HTMLDialogElement) {
      this.open = false;
    };
  }
  cleanup();
});
test("학년과 상태를 표시하고 별칭으로 검색한다", async () => {
  render(<UnitSelection />);
  const panel = await screen.findByRole("region", { name: "단원 내용" });
  expect(within(panel).getByText("동아출판 기준")).toBeTruthy();
  expect(
    within(panel).getByText("이 단원은 일부 내용만 진단해요"),
  ).toBeTruthy();
  fireEvent.click(screen.getByRole("tab", { name: "중2" }));
  // Units not ready yet stay focusable, say so, and cannot be started (F18).
  const unavailable = screen.getByRole("button", { name: "2. 도형, 준비 중" });
  expect(unavailable).toHaveProperty("disabled", false);
  expect(unavailable.getAttribute("aria-disabled")).toBe("true");
  fireEvent.click(unavailable);
  const notReady = screen.getByRole("region", { name: "단원 내용" });
  expect(
    within(notReady).getByText("아직 문제를 준비하고 있어요"),
  ).toBeTruthy();
  expect(
    within(notReady)
      .getByRole("button", { name: "준비 중" })
      .getAttribute("aria-disabled"),
  ).toBe("true");
  expect(mocks.startDiagnosis).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole("tab", { name: "중1" }));
  fireEvent.click(
    screen.getByRole("button", { name: "1. 문자와 식, 진행 중" }),
  );
  expect(
    within(screen.getByRole("region", { name: "단원 내용" }))
      .getByRole("link", { name: "이어서 풀기" })
      .getAttribute("href"),
  ).toBe("/diagnoses/old");
  fireEvent.change(screen.getByLabelText("단원 검색"), {
    target: { value: "문자식" },
  });
  const results = screen.getByRole("region", { name: "검색 결과" });
  expect(within(results).getByText("1. 문자와 식")).toBeTruthy();
  expect(within(results).queryByText("2. 도형")).toBeNull();
});
test("처음부터 다시 풀기는 확인 창 한 번으로 restart를 보낸다", async () => {
  mocks.startDiagnosis.mockResolvedValueOnce({ diagnosis_id: "new" });
  render(<UnitSelection />);
  const panel = await screen.findByRole("region", { name: "단원 내용" });
  // No ⋯ menu (F23): a small text button under the actions.
  expect(within(panel).queryByRole("button", { name: /더보기/ })).toBeNull();
  fireEvent.click(
    within(panel).getByRole("button", { name: "처음부터 다시 풀기" }),
  );
  const dialog = screen.getByRole("dialog", { name: "처음부터 다시 풀까요?" });
  expect(dialog.textContent).toContain("지금 풀던 진단은 중단돼요.");
  expect(dialog.textContent).toContain("답한 문제까지로 리포트를 만들어요");
  expect(within(dialog).getByRole("button", { name: "취소" })).toBeTruthy();
  expect(mocks.startDiagnosis).not.toHaveBeenCalled();
  fireEvent.click(
    within(dialog).getByRole("button", { name: "새로 시작하기" }),
  );
  await waitFor(() =>
    expect(mocks.startDiagnosis).toHaveBeenCalledWith(1, true),
  );
  expect(mocks.startDiagnosis).toHaveBeenCalledTimes(1);
  expect(mocks.push).toHaveBeenCalledWith("/diagnoses/new");
  // No conflict box on the way: it is only for a real race.
  expect(screen.queryByRole("region", { name: "진행 중인 진단" })).toBeNull();
});
test("횟수를 다 쓴 날 처음부터 다시 풀기는 한 번만 묻는다", async () => {
  mocks.getQuota.mockResolvedValue({
    limit: 3,
    used: 3,
    remaining: 0,
    unlimited: false,
    resets_at: null,
  });
  mocks.startDiagnosis.mockResolvedValueOnce({ diagnosis_id: "new" });
  render(<UnitSelection />);
  const panel = await screen.findByRole("region", { name: "단원 내용" });
  await screen.findByText("오늘 남은 개념 체크 0/3");
  fireEvent.click(
    within(panel).getByRole("button", { name: "처음부터 다시 풀기" }),
  );
  const dialog = screen.getByRole("dialog", { name: "처음부터 다시 풀까요?" });
  expect(dialog.textContent).toContain("오늘 개념 체크 3번을 모두 썼어요");
  fireEvent.click(
    within(dialog).getByRole("button", { name: "새로 시작하기" }),
  );
  await waitFor(() =>
    expect(mocks.startDiagnosis).toHaveBeenCalledWith(1, true),
  );
  expect(screen.queryByRole("dialog")).toBeNull();
});
test("다른 곳에서 시작해 충돌하면 주 버튼이 이어서 풀기가 되고 상자는 새로 시작만 묻는다", async () => {
  mocks.getUnits.mockResolvedValue([
    { ...units[0], in_progress_diagnosis_id: null },
  ]);
  mocks.startDiagnosis
    .mockRejectedValueOnce(
      new ApiError(409, { code: "in_progress", diagnosis_id: "old" }),
    )
    .mockResolvedValueOnce({ diagnosis_id: "new" });
  render(<UnitSelection />);
  fireEvent.click(
    await screen.findByRole("button", { name: "1. 문자와 식, 시작 전" }),
  );
  fireEvent.click(screen.getByRole("button", { name: "진단 시작하기" }));
  // A plain region inside the panel, not a dialog (F21), and focused.
  const box = await screen.findByRole("region", { name: "진행 중인 진단" });
  expect(screen.queryByRole("dialog")).toBeNull();
  const panel = screen.getByRole("region", { name: "단원 내용" });
  expect(panel.contains(box)).toBe(true);
  // Focus moves in an effect after the box renders; wait for it (failed
  // twice under full-suite load, TEST_LOG 2026-12-31).
  await waitFor(() => expect(document.activeElement).toBe(box));
  expect(
    within(panel)
      .getByRole("link", { name: "이어서 풀기" })
      .getAttribute("href"),
  ).toBe("/diagnoses/old");
  expect(within(box).queryByRole("link", { name: "이어서 풀기" })).toBeNull();
  expect(box.textContent).toContain("지금 풀던 진단은 중단돼요");
  fireEvent.click(within(box).getByRole("button", { name: "새로 시작하기" }));
  await waitFor(() =>
    expect(mocks.startDiagnosis).toHaveBeenLastCalledWith(1, true),
  );
  expect(mocks.push).toHaveBeenCalledWith("/diagnoses/new");
});
const saveStatus = () =>
  document.querySelector<HTMLElement>('.sv-status[role="status"]')!;
/** "16문제 중 3개 답함 · 저장 안 됨 1" under the step bar. */
const countText = () => document.querySelector(".st-count")!.textContent;
const numberNav = (name = "기본 문제 번호") =>
  screen.getByRole("navigation", { name });
/** jsdom has no layout, so the bar is grouped: its panel holds the numbers. */
function openPanel(name = "기본 문제 번호") {
  const toggle = within(numberNav(name)).getByRole("button", { name });
  if (toggle.getAttribute("aria-expanded") !== "true") fireEvent.click(toggle);
  return document.getElementById(toggle.getAttribute("aria-controls")!)!;
}
test("저장 상태는 머리의 답한 수 옆에 늘 있고 선택하면 저장됨이 보인다 (재크리틱 F1, F17)", async () => {
  render(<DiagnosisView id="d" />);
  await screen.findByRole("radio", { name: /하나/ });
  // Not an empty row in the sheet any more; no name, only its words.
  const status = saveStatus();
  expect(status.closest(".st-meta")).toBeTruthy();
  expect(status.closest(".problem-sheet")).toBeNull();
  expect(status.hasAttribute("aria-label")).toBe(false);
  let finish: (value: object) => void = () => {};
  mocks.saveAnswer.mockImplementation(
    () => new Promise((resolve) => (finish = resolve)),
  );
  fireEvent.click(screen.getByRole("radio", { name: /하나/ }));
  expect(await screen.findByText("저장 중…")).toBeTruthy();
  act(() => finish({}));
  await waitFor(() => expect(screen.getByText("저장됨")).toBeTruthy());
});
test("서술형은 글자 수와 머리의 저장 상태를 표시한다", async () => {
  let finishSave: () => void = () => {};
  render(<DiagnosisView id="d" />);
  fireEvent.click(await screen.findByRole("radio", { name: /하나/ }));
  await waitFor(() => expect(mocks.saveAnswer).toHaveBeenCalled());
  fireEvent.click(await screen.findByRole("button", { name: "다음" }));
  const count = await screen.findByText("0 / 1000자");
  mocks.saveAnswer.mockImplementation(
    () =>
      new Promise<void>((resolve) => {
        finishSave = resolve;
      }),
  );
  // The count sits under the answer box, in the sheet, outside any live
  // region so typing is not read out; the save state is in the head.
  const status = saveStatus();
  expect(count.closest(".sv-answer")).toBeTruthy();
  expect(count.closest('[role="status"], [aria-live]')).toBeNull();
  expect(status.closest(".st-meta")).toBeTruthy();
  expect(
    screen.getByLabelText("풀이와 답").getAttribute("aria-describedby"),
  ).toBe(count.id);
  vi.useFakeTimers();
  await act(async () => {
    fireEvent.change(screen.getByLabelText("풀이와 답"), {
      target: { value: "답" },
    });
    await vi.advanceTimersByTimeAsync(1000);
  });
  expect(screen.getByText("저장 중…")).toBeTruthy();
  await act(async () => {
    finishSave();
  });
  vi.useRealTimers();
  await waitFor(() => expect(screen.getByText("저장됨")).toBeTruthy());
});
test("제출 확인 모달에서 계속 풀기는 제출하지 않는다", async () => {
  render(<DiagnosisView id="d" />);
  fireEvent.click(await screen.findByRole("radio", { name: /하나/ }));
  fireEvent.click(await screen.findByRole("button", { name: "다음" }));
  const input = await screen.findByLabelText("풀이와 답");
  fireEvent.change(input, { target: { value: "답" } });
  fireEvent.click(screen.getByRole("button", { name: "제출하기" }));
  const modal = screen.getByRole("dialog", {
    name: "기본 문제를 제출할까요?",
  }) as HTMLDialogElement;
  expect(modal.open).toBe(true);
  // F13: the safe choice is focused, and it comes first (F14).
  const keepSolving = within(modal).getByRole("button", { name: "계속 풀기" });
  await waitFor(() => expect(document.activeElement).toBe(keepSolving));
  expect(
    within(modal)
      .getAllByRole("button")
      .filter((button) => !button.closest(".astryx-dialog-header"))
      .map((button) => button.textContent),
  ).toEqual(["계속 풀기", "제출할게요"]);
  // F14: one idea per paragraph.
  expect(
    [...modal.querySelectorAll(".sv-dialog-text p")].map((p) => p.textContent),
  ).toEqual([
    "2문제에 모두 답했어요. 제출하면 답을 고칠 수 없어요.",
    "제출하면 오늘 남은 개념 체크가 1번 줄어요. 지금 3번 남았어요.",
  ]);
  fireEvent.click(keepSolving);
  await waitFor(() => expect(modal.open).toBe(false));
  await waitFor(() =>
    expect(document.activeElement).toBe(
      screen.getByRole("button", { name: "제출하기" }),
    ),
  );
  expect(mocks.submitStage).not.toHaveBeenCalled();
});
test("객관식은 답하기 전에는 다음이 꺼져 있고 안내가 보인다", async () => {
  render(<DiagnosisView id="d" />);
  const next = await screen.findByRole("button", { name: "다음" });
  expect(next.getAttribute("aria-disabled")).toBe("true");
  const status = saveStatus();
  expect(
    screen.getByText("답을 고르면 다음 문제로 넘어갈 수 있어요")
      .previousElementSibling?.className,
  ).toContain("sv-actions");
  fireEvent.click(await screen.findByRole("radio", { name: /하나/ }));
  expect(
    screen.getByRole("button", { name: "다음" }).getAttribute("aria-disabled"),
  ).toBeNull();
  await waitFor(() => expect(status.textContent).toContain("저장됨"));
  expect(
    screen.queryByText("답을 고르면 다음 문제로 넘어갈 수 있어요"),
  ).toBeNull();
});
const twoWritten: Diagnosis = {
  ...diagnosis,
  items: [
    { ...diagnosis.items[1], id: 1, position: 1, body: "첫 서술" },
    { ...diagnosis.items[1], id: 2, position: 2, body: "둘 서술" },
  ],
};
test("서술형은 공백만이면 다음이 꺼지고 글자를 쓰면 켜진다", async () => {
  mocks.getDiagnosis.mockResolvedValue(twoWritten);
  render(<DiagnosisView id="d" />);
  await screen.findByRole("heading", { level: 2, name: "기본 문제 1번" });
  expect(
    screen.getByRole("button", { name: "다음" }).getAttribute("aria-disabled"),
  ).toBe("true");
  expect(
    screen.getByText("답을 쓰면 다음 문제로 넘어갈 수 있어요"),
  ).toBeTruthy();
  const input = screen.getByLabelText("풀이와 답");
  fireEvent.change(input, { target: { value: "   " } });
  expect(
    screen.getByRole("button", { name: "다음" }).getAttribute("aria-disabled"),
  ).toBe("true");
  fireEvent.change(input, { target: { value: "답" } });
  expect(
    screen.getByRole("button", { name: "다음" }).getAttribute("aria-disabled"),
  ).toBeNull();
  expect(
    screen.queryByText("답을 쓰면 다음 문제로 넘어갈 수 있어요"),
  ).toBeNull();
});
test("마지막 문제는 답하기 전 제출이 꺼지고 안내가 보인다", async () => {
  mocks.getDiagnosis.mockResolvedValue(twoWritten);
  render(<DiagnosisView id="d" />);
  const input = await screen.findByLabelText("풀이와 답");
  fireEvent.change(input, { target: { value: "첫 답" } });
  fireEvent.click(screen.getByRole("button", { name: "다음" }));
  await screen.findByRole("heading", { level: 2, name: "기본 문제 2번" });
  const submit = screen.getByRole("button", { name: "제출하기" });
  expect(submit.getAttribute("aria-disabled")).toBe("true");
  expect(screen.getByText("답을 쓰면 제출할 수 있어요")).toBeTruthy();
  fireEvent.change(screen.getByLabelText("풀이와 답"), {
    target: { value: "둘째" },
  });
  expect(submit.getAttribute("aria-disabled")).toBeNull();
  expect(screen.queryByText("답을 쓰면 제출할 수 있어요")).toBeNull();
});
test("첫 문제에는 다음만 있고 마지막 문제에는 제출하기만 있다", async () => {
  render(<DiagnosisView id="d" />);
  await screen.findByRole("button", { name: "다음" });
  expect(screen.queryByRole("button", { name: "제출하기" })).toBeNull();
  fireEvent.click(await screen.findByRole("radio", { name: /하나/ }));
  fireEvent.click(screen.getByRole("button", { name: "다음" }));
  expect(await screen.findByRole("button", { name: "제출하기" })).toBeTruthy();
  expect(screen.queryByRole("button", { name: "다음" })).toBeNull();
  fireEvent.click(screen.getByRole("button", { name: "이전" }));
  await screen.findByRole("button", { name: "다음" });
});
test("답을 저장하고 모두 답해야 제출한다", async () => {
  render(<DiagnosisView id="d" />);
  fireEvent.click(await screen.findByRole("radio", { name: /하나/ }));
  await waitFor(() =>
    expect(mocks.saveAnswer).toHaveBeenCalledWith("d", 1, {
      selected_choice: 1,
    }),
  );
  fireEvent.click(await screen.findByRole("button", { name: "다음" }));
  await screen.findByRole("heading", { level: 2, name: "기본 문제 2번" });
  const submit = screen.getByRole("button", { name: "제출하기" });
  const input = screen.getByLabelText("풀이와 답");
  fireEvent.change(input, { target: { value: "  " } });
  expect(submit.getAttribute("aria-disabled")).toBe("true");
  expect(screen.getByText("답을 쓰면 제출할 수 있어요")).toBeTruthy();
  fireEvent.change(input, { target: { value: "답이에요" } });
  expect(submit.getAttribute("aria-disabled")).toBeNull();
  expect(screen.queryByText("답을 쓰면 제출할 수 있어요")).toBeNull();
  mocks.submitStage.mockResolvedValue({
    status: "stage2",
    report_ready: false,
  });
  mocks.getDiagnosis.mockResolvedValue({
    ...diagnosis,
    status: "stage2",
    stage1_submitted_at: "now",
    items: [
      ...diagnosis.items,
      { ...diagnosis.items[0], id: 3, stage: 2, body: "심화 문제" },
    ],
  });
  fireEvent.click(submit);
  fireEvent.click(screen.getByRole("button", { name: "제출할게요" }));
  // F10, re-critique F2: a calm card with 개념이 pointing on, its title
  // focused, then "심화 시작". It says what happened, not "잘 풀었어요".
  const passed = await screen.findByRole("heading", {
    level: 2,
    name: "기본 문제 채점이 끝났어요",
  });
  await waitFor(() => expect(document.activeElement).toBe(passed));
  expect(
    screen.getByText(
      "기본 문제에서 통과한 개념을 더 깊게 묻는 심화 문제 1개가 기다려요.",
    ),
  ).toBeTruthy();
  expect(
    passed.closest(".sv-pass")?.querySelector(".mascot-pointing"),
  ).toBeTruthy();
  expect(document.body.textContent).not.toMatch(/잘 풀었어요|통과!|\d단계/);
  expect(screen.queryByRole("radio")).toBeNull();
  // The card's one way on is "심화 시작": no numbers to press.
  expect(screen.queryByRole("navigation", { name: /문제 번호/ })).toBeNull();
  expect(
    within(passed.closest(".sv-main")!).getAllByRole("button"),
  ).toHaveLength(1);
  fireEvent.click(screen.getByRole("button", { name: "심화 시작" }));
  const first = await screen.findByRole("heading", {
    level: 2,
    name: "심화 문제 1번",
  });
  await waitFor(() => expect(document.activeElement).toBe(first));
  expect(
    screen.getByText("심화 문제", { selector: ".question span span" }),
  ).toBeTruthy();
  expect(mocks.submitStage).toHaveBeenCalledWith("d", 1, expect.anything());
});
test("중단된 진단은 수정할 수 없다", async () => {
  mocks.getDiagnosis.mockResolvedValue({
    ...diagnosis,
    status: "aborted",
    abort_reason: "expired",
  });
  render(<DiagnosisView id="d" />);
  expect(await screen.findByText("기간이 지나 중단된 진단이에요")).toBeTruthy();
  expect(screen.queryByRole("radio")).toBeNull();
  expect(mocks.getReport).not.toHaveBeenCalled();
  // Stage-1 abort: full mascot screen with a way out (user 2026-11-13).
  expect(document.querySelector(".status-screen .mascot-resting")).toBeTruthy();
  expect(
    screen.getByRole("link", { name: "단원 선택으로" }).getAttribute("href"),
  ).toBe("/");
});
test("저장에 실패하면 다시 시도할 수 있다", async () => {
  mocks.saveAnswer
    .mockRejectedValueOnce(new Error("offline"))
    .mockResolvedValueOnce({});
  render(<DiagnosisView id="d" />);
  fireEvent.click(await screen.findByRole("radio", { name: /하나/ }));
  fireEvent.click(await screen.findByRole("button", { name: "다시 시도" }));
  expect(await screen.findByText("저장됨")).toBeTruthy();
  expect(mocks.saveAnswer).toHaveBeenCalledTimes(2);
});
test("저장된 답은 이어서 보여 주고 답하지 않은 첫 문제에서 시작한다", async () => {
  mocks.getDiagnosis.mockResolvedValue({
    ...diagnosis,
    items: [
      {
        ...diagnosis.items[0],
        answer: { selected_choice: 2, written_text: null, updated_at: "now" },
      },
      diagnosis.items[1],
    ],
  });
  render(<DiagnosisView id="d" />);
  expect(
    await screen.findByRole("heading", { level: 2, name: "기본 문제 2번" }),
  ).toBeTruthy();
  expect(screen.getByLabelText("풀이와 답")).toBeTruthy();
});

const report = {
  unit_stage: "기본 이해",
  concepts: [
    {
      name: "등식",
      stage: "기본 이해",
      not_measured: false,
      deep_not_attempted: false,
      deep_not_measured: true,
      misconceptions: ["한쪽에만 $x$를 더했을 수 있어요"],
      item_ids: [1, 2],
    },
  ],
  text: {
    not_understood: "등식을 살펴봐요",
    misconception_explanations: "헷갈릴 수 있어요",
    next_steps: "다시 연습해요",
  },
};
const completed: Diagnosis = {
  ...diagnosis,
  status: "completed",
  stage1_submitted_at: "now",
  items: [
    {
      ...diagnosis.items[0],
      answer: { selected_choice: 1, written_text: null, updated_at: "now" },
      result: { passed: true, explanation: "풀이 설명", correct_choice: 1 },
    },
    { ...diagnosis.items[1], result: null },
  ],
};

test("보기와 선택한 답의 표를 번호와 함께 표시한다", async () => {
  const table = "| $x$ | $7$ |\n|---|---|\n| $y$ | $2$ |";
  const item = {
    ...diagnosis.items[0],
    choices: [{ no: 1, text: table, figure: null }],
  };
  mocks.getDiagnosis.mockResolvedValue({ ...diagnosis, items: [item] });
  const { container, unmount } = render(<DiagnosisView id="d" />);
  await screen.findByRole("radio");
  expect(container.querySelector(".choice .problem-table")).toBeTruthy();
  expect(container.querySelector(".choice .choice-number")?.textContent).toBe(
    "1",
  );
  expect(screen.getByRole("radio", { name: /1/ })).toBeTruthy();
  expect(
    container.querySelector(".choice .problem-text")?.textContent,
  ).not.toContain("1.");
  unmount();

  const figure = {
    kind: "number_line" as const,
    min: 0,
    max: 2,
    tick_step: 1,
    label_step: 1,
    points: [],
    rays: [],
    segments: [],
  };
  mocks.getDiagnosis.mockResolvedValue({
    ...completed,
    items: [
      {
        ...item,
        choices: [{ ...item.choices[0], figure }],
        answer: { selected_choice: 1, written_text: null, updated_at: "now" },
        result: { passed: true, explanation: "풀이", correct_choice: 1 },
      },
    ],
  });
  mocks.getReport.mockResolvedValue(report);
  const result = render(<DiagnosisView id="d" />);
  await screen.findByText("맞았어요");
  expect(result.container.querySelector(".choice .problem-table")).toBeTruthy();
  expect(
    result.container.querySelector(".choice .choice-number")?.textContent,
  ).toBe("1");
  expect(
    result.container.querySelector(".choice .problem-text")?.textContent,
  ).not.toContain("1.");
  expect(result.container.querySelectorAll(".problem-table")).toHaveLength(1);
  expect(result.container.querySelectorAll(".figure")).toHaveLength(1);
  // Plan #66 F5: the chosen right answer says so in sight too.
  const matching = result.container.querySelector(".report-choice-correct");
  expect(matching?.querySelector(".report-choice-label")?.textContent).toBe(
    "✓ 내 답 · 정답",
  );
});

test("글 보기 전부와 내 답 및 정답을 번호와 내용으로 표시한다", async () => {
  const item = {
    ...diagnosis.items[0],
    choices: [
      { no: 1, text: "첫 보기", figure: null },
      { no: 2, text: "둘째 보기", figure: null },
      { no: 3, text: "셋째 보기", figure: null },
    ],
    answer: { selected_choice: 2, written_text: null, updated_at: "now" },
    result: { passed: false, explanation: "풀이", correct_choice: 3 },
  };
  mocks.getDiagnosis.mockResolvedValue({ ...completed, items: [item] });
  mocks.getReport.mockResolvedValue(report);
  const result = render(<DiagnosisView id="d" />);
  await screen.findByText("틀렸어요");
  const choices = result.container.querySelectorAll(".report-choice");
  expect(choices).toHaveLength(3);
  expect(choices[1].textContent).toContain("내 답");
  expect(choices[2].textContent).toContain("정답");
  expect(choices[1].classList.contains("report-choice-wrong")).toBe(true);
  expect(choices[2].classList.contains("report-choice-correct")).toBe(true);
  expect(choices[0].querySelector(".report-choice-label")).toBeNull();
  expect(result.container.querySelector(".answer-choice")).toBeNull();
});

test("완료된 진단은 리포트와 문제별 결과를 표시한다", async () => {
  mocks.getDiagnosis.mockResolvedValue({
    ...completed,
    items: [...completed.items, { ...diagnosis.items[0], id: 3, stage: 2 }],
  });
  mocks.getReport.mockResolvedValue(report);
  render(<DiagnosisView id="d" />);
  expect(
    await screen.findByRole("heading", { level: 1, name: "이해도 리포트" }),
  ).toBeTruthy();
  expect(
    await screen.findByRole("heading", {
      level: 2,
      name: "문자와 식, 기본은 이해했어요",
    }),
  ).toBeTruthy();
  // One question at a time across 기본 and 심화 (plan #66 F4, F19).
  expect(screen.getByRole("heading", { name: "기본 문제 1번" })).toBeTruthy();
  expect(screen.queryByRole("heading", { name: "기본 문제 2번" })).toBeNull();
  expect(screen.queryByRole("button", { name: "이전 문제" })).toBeNull();
  expect(screen.getByText("심화 문제는 아직 준비 중이에요")).toBeTruthy();
  expect(screen.getByText("맞았어요")).toBeTruthy();
  fireEvent.click(screen.getByRole("button", { name: "다음 문제" }));
  expect(screen.getByRole("heading", { name: "기본 문제 2번" })).toBeTruthy();
  expect(screen.getByText("풀지 않은 문제")).toBeTruthy();
  fireEvent.click(screen.getByRole("button", { name: "다음 문제" }));
  expect(screen.getByRole("heading", { name: "심화 문제 1번" })).toBeTruthy();
  expect(screen.queryByRole("button", { name: "다음 문제" })).toBeNull();
  fireEvent.click(screen.getByRole("button", { name: "이전 문제" }));
  expect(screen.getByRole("heading", { name: "기본 문제 2번" })).toBeTruthy();
  expect(screen.queryByText(/\d+\s*(점|%)/)).toBeNull();
});

test("뒤로 링크와 메뉴 구역: 제출 직후는 단원 선택으로, 다시 열면 지난 기록 (F1, F24)", async () => {
  const scrollTo = vi.spyOn(window, "scrollTo").mockImplementation(() => {});
  mocks.getDiagnosis
    .mockResolvedValueOnce({ ...diagnosis, items: [diagnosis.items[0]] })
    .mockResolvedValue({ ...completed, items: [completed.items[0]] });
  mocks.submitStage.mockResolvedValue({
    status: "completed",
    report_ready: true,
  });
  mocks.getReport.mockResolvedValue(report);
  render(<DiagnosisView id="d" />);
  fireEvent.click(await screen.findByRole("radio", { name: /하나/ }));
  fireEvent.click(await screen.findByRole("button", { name: "제출하기" }));
  fireEvent.click(screen.getByRole("button", { name: "제출할게요" }));
  const end = await screen.findByRole("region", { name: "리포트 끝" });
  expect(
    screen.getByRole("link", { name: "단원 선택으로" }).getAttribute("href"),
  ).toBe("/");
  expect(screen.queryByRole("link", { name: "지난 기록" })).toBeNull();
  expect(
    within(end)
      .getByRole("link", { name: "지난 기록 보기" })
      .getAttribute("href"),
  ).toBe("/history");
  cleanup();
  // Opened again (no solving in this page): the history rules.
  mocks.getDiagnosis.mockResolvedValue(completed);
  render(<DiagnosisView id="d" />);
  const again = await screen.findByRole("region", { name: "리포트 끝" });
  expect(
    screen.getByRole("link", { name: "지난 기록" }).getAttribute("href"),
  ).toBe("/history");
  expect(
    within(again).getByRole("link", { name: "지난 기록으로" }),
  ).toBeTruthy();
  scrollTo.mockRestore();
});

test("내 신고의 ?item=은 끝난 진단에서 그 문항을 펼치고 포커스한다", async () => {
  window.history.replaceState(null, "", "/diagnoses/d?item=2");
  try {
    mocks.getDiagnosis.mockResolvedValue(completed);
    mocks.getReport.mockResolvedValue(report);
    render(<DiagnosisView id="d" />);
    const heading = await screen.findByRole("heading", {
      name: "기본 문제 2번",
    });
    await waitFor(() => expect(document.activeElement).toBe(heading));
    expect(screen.queryByRole("heading", { name: "기본 문제 1번" })).toBeNull();
  } finally {
    window.history.replaceState(null, "", "/");
  }
});

test("내 신고의 ?item=은 풀던 진단에서 그 문항으로 간다", async () => {
  window.history.replaceState(null, "", "/diagnoses/d?item=2");
  try {
    mocks.getDiagnosis.mockResolvedValue(diagnosis);
    render(<DiagnosisView id="d" />);
    expect(await screen.findByText("설명해요")).toBeTruthy();
    expect(
      screen.getByRole("heading", { level: 2, name: "기본 문제 2번" }),
    ).toBeTruthy();
  } finally {
    window.history.replaceState(null, "", "/");
  }
});

test("열린 신고가 있는 문제는 진입 버튼이 신고함이다", async () => {
  mocks.getDiagnosis.mockResolvedValue({
    ...diagnosis,
    items: [
      {
        ...diagnosis.items[0],
        open_report: { status: "received", created_at: "2026-12-31T07:40:00Z" },
      },
      diagnosis.items[1],
    ],
  });
  render(<DiagnosisView id="d" />);
  const entry = await screen.findByRole("button", { name: /신고함/ });
  fireEvent.click(entry);
  expect(await screen.findByText("이미 신고한 문제예요")).toBeTruthy();
});

test("채점 실패는 답을 유지하며 안내한다", async () => {
  mocks.submitStage.mockRejectedValue(
    new ApiError(503, { code: "grading_failed" }),
  );
  mocks.getDiagnosis.mockResolvedValue({
    ...diagnosis,
    items: [diagnosis.items[0]],
  });
  render(<DiagnosisView id="d" />);
  fireEvent.click(await screen.findByRole("radio", { name: /하나/ }));
  fireEvent.click(await screen.findByRole("button", { name: "제출하기" }));
  fireEvent.click(screen.getByRole("button", { name: "제출할게요" }));
  // F1: in the dialog, right above its buttons, focused.
  const error = await screen.findByText(
    "채점을 하지 못했어요. 답은 그대로 있으니 잠시 뒤 다시 제출해 주세요.",
  );
  const alert = error.closest('[role="alert"]') as HTMLElement;
  // The text is in the DOM a moment before the dialog opens again (its
  // showModal runs in an effect), so wait for the open dialog.
  const dialog = await screen.findByRole("dialog", {
    name: "기본 문제를 제출할까요?",
  });
  expect(dialog.contains(alert)).toBe(true);
  expect(alert.nextElementSibling?.className).toBe("sv-dialog-buttons");
  await waitFor(() => expect(document.activeElement).toBe(alert));
  expect(
    within(dialog).getByRole("button", { name: "다시 제출하기" }),
  ).toBeTruthy();
  expect(
    (screen.getByRole("radio", { name: /하나/ }) as HTMLInputElement).checked,
  ).toBe(true);
});

test("답안 충돌이면 최신 답을 다시 읽는다", async () => {
  const updated = {
    ...diagnosis,
    items: [
      {
        ...diagnosis.items[0],
        answer: { selected_choice: 2, written_text: null, updated_at: "later" },
      },
    ],
  };
  mocks.getDiagnosis
    .mockResolvedValueOnce({ ...diagnosis, items: [diagnosis.items[0]] })
    .mockResolvedValueOnce(updated);
  mocks.submitStage.mockRejectedValue(
    new ApiError(409, { code: "answers_changed" }),
  );
  render(<DiagnosisView id="d" />);
  fireEvent.click(await screen.findByRole("radio", { name: /하나/ }));
  fireEvent.click(await screen.findByRole("button", { name: "제출하기" }));
  fireEvent.click(screen.getByRole("button", { name: "제출할게요" }));
  // F4: above the submit button on the page, focused; F7: which one.
  const error = await screen.findByText(
    "1번 답이 바뀌었어요. 확인하고 다시 제출해 주세요.",
  );
  const alert = error.closest('[role="alert"]') as HTMLElement;
  expect(alert.nextElementSibling?.className).toBe("sv-actions");
  await waitFor(() => expect(document.activeElement).toBe(alert));
  expect(
    (screen.getByRole("radio", { name: /둘/ }) as HTMLInputElement).checked,
  ).toBe(true);
});

test("리포트 오류 후 다시 불러올 수 있다", async () => {
  mocks.getDiagnosis.mockResolvedValue(completed);
  mocks.getReport
    .mockRejectedValueOnce(new ApiError(503))
    .mockResolvedValueOnce(report);
  render(<DiagnosisView id="d" />);
  fireEvent.click(await screen.findByRole("button", { name: "다시 시도" }));
  expect(
    await screen.findByRole("heading", {
      name: "문자와 식, 기본은 이해했어요",
    }),
  ).toBeTruthy();
  expect(mocks.getReport).toHaveBeenCalledTimes(2);
});

test("심화 제출 중 입력을 막고 완료되면 리포트를 연다", async () => {
  const stage2: Diagnosis = {
    ...diagnosis,
    status: "stage2",
    stage1_submitted_at: "now",
    items: [
      ...diagnosis.items,
      { ...diagnosis.items[0], id: 3, stage: 2, body: "심화 문제" },
    ],
  };
  mocks.getDiagnosis
    .mockResolvedValueOnce(stage2)
    .mockResolvedValueOnce(completed);
  mocks.getReport.mockResolvedValue(report);
  let resolveSubmit: (value: {
    status: string;
    report_ready: boolean;
  }) => void = () => {};
  mocks.submitStage.mockImplementation(
    () =>
      new Promise((resolve) => {
        resolveSubmit = resolve;
      }),
  );
  render(<DiagnosisView id="d" />);
  fireEvent.click(await screen.findByRole("radio", { name: /하나/ }));
  fireEvent.click(await screen.findByRole("button", { name: "제출하기" }));
  fireEvent.click(screen.getByRole("button", { name: "제출할게요" }));
  expect(
    await screen.findByRole("heading", { name: "채점하고 있어요" }),
  ).toBeTruthy();
  expect(screen.getByRole("radio", { name: /하나/ }).matches(":disabled")).toBe(
    true,
  );
  resolveSubmit({ status: "completed", report_ready: true });
  expect(
    await screen.findByRole("heading", {
      name: "문자와 식, 기본은 이해했어요",
    }),
  ).toBeTruthy();
  expect(mocks.submitStage).toHaveBeenCalledWith("d", 2, expect.anything());
});

test("2단계 중단 리포트 생성 뒤 갱신된 문제 결과를 보여 준다", async () => {
  const aborted: Diagnosis = {
    ...diagnosis,
    status: "aborted",
    abort_reason: "expired",
    stage1_submitted_at: "now",
    items: [{ ...diagnosis.items[0], stage: 2, result: null }],
  };
  const updated: Diagnosis = {
    ...aborted,
    items: [
      {
        ...aborted.items[0],
        answer: { selected_choice: 1, written_text: null, updated_at: "now" },
        result: { passed: true, explanation: "풀이 설명", correct_choice: 1 },
      },
    ],
  };
  mocks.getDiagnosis
    .mockResolvedValueOnce(aborted)
    .mockResolvedValueOnce(updated);
  mocks.getReport.mockResolvedValue(report);
  render(<DiagnosisView id="d" />);
  expect(await screen.findByText("맞았어요")).toBeTruthy();
  expect(document.querySelector(".rp-name p")?.textContent).toMatch(
    / · 기간이 지나 끝났어요$/,
  );
});

test("그림 보기는 선택 가능한 2열 배치 영역에 표시한다", async () => {
  const figure = {
    kind: "number_line" as const,
    min: 0,
    max: 2,
    tick_step: 1,
    label_step: 1,
    points: [],
    rays: [],
    segments: [],
  };
  mocks.getDiagnosis.mockResolvedValue({
    ...diagnosis,
    items: [
      {
        ...diagnosis.items[0],
        figure,
        choices: diagnosis.items[0].choices.map((c) => ({ ...c, figure })),
      },
    ],
  });
  const { container } = render(<DiagnosisView id="d" />);
  await screen.findByRole("heading", { level: 2, name: "기본 문제 1번" });
  expect(container.querySelector("fieldset.choice-grid")).toBeTruthy();
  expect(screen.getAllByRole("img", { name: "문제 그림" })).toHaveLength(3);
  fireEvent.click(screen.getAllByRole("radio")[0]);
  expect((screen.getAllByRole("radio")[0] as HTMLInputElement).checked).toBe(
    true,
  );
});

test("남은 횟수를 표시하고 제외 계정에는 숨긴다", async () => {
  mocks.getQuota.mockResolvedValue({
    limit: 3,
    used: 1,
    remaining: 2,
    unlimited: false,
    resets_at: null,
  });
  mocks.getUnits.mockResolvedValue(units);
  const { unmount } = render(<UnitSelection />);
  expect(await screen.findByText("오늘 남은 개념 체크 2/3")).toBeTruthy();
  unmount();
  mocks.getQuota.mockResolvedValue({
    limit: null,
    used: null,
    remaining: null,
    unlimited: true,
    resets_at: null,
  });
  render(<UnitSelection />);
  await screen.findByRole("button", { name: "1. 문자와 식, 진행 중" });
  expect(screen.queryByText(/오늘 남은 개념 체크/)).toBeNull();
});

test("한도를 쓴 날 단원 시작 전에 안내하고 계속 시작할 수 있다", async () => {
  mocks.getQuota.mockResolvedValue({
    limit: 3,
    used: 3,
    remaining: 0,
    unlimited: false,
    resets_at: null,
  });
  mocks.getUnits.mockResolvedValue([
    { ...units[0], in_progress_diagnosis_id: null },
  ]);
  mocks.startDiagnosis.mockResolvedValue({ diagnosis_id: "new" });
  render(<UnitSelection />);
  fireEvent.click(
    await screen.findByRole("button", { name: "1. 문자와 식, 시작 전" }),
  );
  fireEvent.click(screen.getByRole("button", { name: "진단 시작하기" }));
  const dialog = screen.getByRole("dialog", {
    name: "오늘 개념 체크를 다 썼어요",
  });
  expect(
    within(dialog).getByText(/오늘 개념 체크 3번을 모두 썼어요/),
  ).toBeTruthy();
  expect(within(dialog).getByRole("button", { name: "취소" })).toBeTruthy();
  expect(mocks.startDiagnosis).not.toHaveBeenCalled();
  fireEvent.click(
    within(dialog).getByRole("button", { name: "그래도 풀어 두기" }),
  );
  await waitFor(() =>
    expect(mocks.startDiagnosis).toHaveBeenCalledWith(1, false),
  );
});

async function openSubmission(name = "기본 문제를 제출할까요?") {
  fireEvent.click(await screen.findByRole("radio", { name: /하나/ }));
  fireEvent.click(await screen.findByRole("button", { name: "다음" }));
  fireEvent.change(await screen.findByLabelText("풀이와 답"), {
    target: { value: "답" },
  });
  fireEvent.click(screen.getByRole("button", { name: "제출하기" }));
  return screen.getByRole("dialog", { name });
}
test("개념 체크가 0인 날 마지막 문제의 창은 제출할 수 없다고 하고 확인 하나만 둔다 (재크리틱 F5)", async () => {
  mocks.getQuota.mockResolvedValue({
    limit: 3,
    used: 3,
    remaining: 0,
    unlimited: false,
    resets_at: null,
  });
  render(<DiagnosisView id="d" />);
  await screen.findByText(/오늘은 풀어 두기만 돼요/);
  const dialog = await openSubmission("오늘은 제출할 수 없어요");
  expect(
    [...dialog.querySelectorAll(".sv-dialog-text p")].map((p) => p.textContent),
  ).toEqual([
    "오늘 개념 체크 3번을 모두 썼어요. 지금 풀어 두면 내일 0시부터 제출할 수 있어요.",
    "답은 저장돼 있어요. 내일 이 화면에서 제출하면 돼요.",
  ]);
  const buttons = within(dialog)
    .getAllByRole("button")
    .filter((button) => !button.closest(".astryx-dialog-header"));
  expect(buttons.map((button) => button.textContent)).toEqual(["확인"]);
  await waitFor(() => expect(document.activeElement).toBe(buttons[0]));
  fireEvent.click(buttons[0]);
  await waitFor(() => expect((dialog as HTMLDialogElement).open).toBe(false));
  expect(mocks.submitStage).not.toHaveBeenCalled();
});
test("1단계 제출 확인에 남은 횟수를 보이고 서버 429에도 답을 유지한다", async () => {
  mocks.getQuota.mockResolvedValue({
    limit: 3,
    used: 1,
    remaining: 2,
    unlimited: false,
    resets_at: null,
  });
  mocks.submitStage.mockRejectedValue(
    new ApiError(429, {
      code: "daily_limit",
      limit: 3,
      used: 3,
      resets_at: "2026-11-16",
    }),
  );
  render(<DiagnosisView id="d" />);
  const dialog = await openSubmission();
  expect(within(dialog).getByText(/지금 2번 남았어요/)).toBeTruthy();
  fireEvent.click(within(dialog).getByRole("button", { name: "제출할게요" }));
  // Re-critique F5: the 429 turns the dialog into "오늘은 제출할 수 없어요"
  // with one "확인"; no switched-off "다시 제출하기".
  const closed = await screen.findByRole("dialog", {
    name: "오늘은 제출할 수 없어요",
  });
  expect(
    within(closed).getByText(/오늘 개념 체크 3번을 모두 썼어요/),
  ).toBeTruthy();
  expect(within(closed).getByRole("button", { name: "확인" })).toBeTruthy();
  expect(screen.queryByRole("button", { name: /다시 제출하기/ })).toBeNull();
  expect(
    (screen.getByLabelText("풀이와 답") as HTMLTextAreaElement).value,
  ).toBe("답");
});
test("2단계에서 확인 후 직접 끝내고 리포트로 이동한다", async () => {
  const second = {
    ...diagnosis,
    status: "stage2" as const,
    stage1_submitted_at: "now",
    items: [{ ...diagnosis.items[0], id: 3, stage: 2, answer: null }],
  };
  mocks.getDiagnosis.mockResolvedValueOnce(second).mockResolvedValue({
    ...second,
    status: "aborted",
    abort_reason: "stopped",
  });
  mocks.stopStage2.mockResolvedValue({ status: "aborted" });
  mocks.getReport.mockResolvedValue(report);
  render(<DiagnosisView id="d" />);
  fireEvent.click(
    await screen.findByRole("button", { name: "여기까지 하고 리포트 보기" }),
  );
  const dialog = screen.getByRole("dialog", {
    name: "여기까지 하고 리포트를 볼까요?",
  });
  // F19: how many are left; [계속 풀기][리포트 보기], 계속 풀기 focused.
  expect(
    within(dialog).getByText(
      "답하지 않은 심화 문제 1개는 풀지 않은 것으로 처리돼요.",
    ),
  ).toBeTruthy();
  const keep = within(dialog).getByRole("button", { name: "계속 풀기" });
  await waitFor(() => expect(document.activeElement).toBe(keep));
  fireEvent.click(within(dialog).getByRole("button", { name: "리포트 보기" }));
  await waitFor(() => expect(mocks.stopStage2).toHaveBeenCalledWith("d"));
  await waitFor(() =>
    expect(document.querySelector(".rp-name p")?.textContent).toMatch(
      / · 완료 · 심화 일부만 풀었어요$/,
    ),
  );
});

test("처음 학년은 이 기기에서 마지막에 고른 학년, 없으면 진행 중인 학년이다", async () => {
  localStorage.setItem("home-grade", "중2");
  mocks.getUnits.mockResolvedValue(threeGrades);
  const { unmount } = render(<UnitSelection />);
  // The stored 중2 wins over 중1's diagnosis in progress (F15).
  await screen.findByRole("button", { name: "2. 도형, 준비 중" });
  expect(
    screen.getByRole("tab", { name: "중2" }).getAttribute("aria-selected"),
  ).toBe("true");
  // The unit in progress is one line away (F16), not preselected here.
  const band = screen.getByRole("region", { name: "이어서 풀기" });
  expect(band.getAttribute("data-other-grade")).toBe("true");
  expect(band.textContent).toContain("풀던 단원: 중1 1. 문자와 식");
  fireEvent.click(screen.getByRole("tab", { name: "중3" }));
  expect(localStorage.getItem("home-grade")).toBe("중3");
  unmount();
  localStorage.clear();
  render(<UnitSelection />);
  // Nothing stored: the grade in progress, with its unit open on desktop.
  const panel = await screen.findByRole("region", { name: "단원 내용" });
  expect(
    screen.getByRole("tab", { name: "중1" }).getAttribute("aria-selected"),
  ).toBe("true");
  expect(
    within(panel).getByRole("heading", { name: "1. 문자와 식" }),
  ).toBeTruthy();
  expect(
    screen
      .getByRole("region", { name: "이어서 풀기" })
      .getAttribute("data-other-grade"),
  ).toBeNull();
});
test("저장소를 쓸 수 없어도 중1로 연다", async () => {
  const getItem = vi
    .spyOn(Storage.prototype, "getItem")
    .mockImplementation(() => {
      throw new Error("blocked");
    });
  try {
    mocks.getUnits.mockResolvedValue(
      threeGrades.map((unit) => ({ ...unit, in_progress_diagnosis_id: null })),
    );
    render(<UnitSelection />);
    await screen.findByRole("button", { name: "1. 문자와 식, 시작 전" });
    expect(
      screen.getByRole("tab", { name: "중1" }).getAttribute("aria-selected"),
    ).toBe("true");
  } finally {
    getItem.mockRestore();
  }
});
test("시작이 실패하면 버튼 위에 오류를 띄우고 포커스를 옮기며 누른 버튼만 기다린다", async () => {
  let fail: (error: unknown) => void = () => {};
  mocks.startDiagnosis.mockReturnValue(
    new Promise((_, reject) => {
      fail = reject;
    }),
  );
  mocks.getUnits.mockResolvedValue([
    { ...units[0], in_progress_diagnosis_id: null },
  ]);
  render(<UnitSelection />);
  fireEvent.click(
    await screen.findByRole("button", { name: "1. 문자와 식, 시작 전" }),
  );
  fireEvent.click(screen.getByRole("button", { name: "진단 시작하기" }));
  expect(
    screen
      .getByRole("button", { name: "시작하는 중…" })
      .getAttribute("aria-busy"),
  ).toBe("true");
  await act(async () => fail(new ApiError(500)));
  const panel = screen.getByRole("region", { name: "단원 내용" });
  const alert = within(panel).getByRole("alert");
  expect(alert.textContent).toContain("진단을 시작하지 못했어요");
  const button = within(panel).getByRole("button", { name: "진단 시작하기" });
  expect(
    alert.compareDocumentPosition(button) & Node.DOCUMENT_POSITION_FOLLOWING,
  ).toBeTruthy();
  await waitFor(() => expect(document.activeElement).toBe(alert));
});
test("다른 단원을 고르면 시작 실패 문장이 사라진다", async () => {
  mocks.startDiagnosis.mockRejectedValue(new ApiError(500));
  mocks.getUnits.mockResolvedValue([
    { ...units[0], in_progress_diagnosis_id: null },
    {
      ...units[0],
      id: 5,
      number: 2,
      name: "방정식",
      in_progress_diagnosis_id: null,
    },
  ]);
  render(<UnitSelection />);
  fireEvent.click(
    await screen.findByRole("button", { name: "1. 문자와 식, 시작 전" }),
  );
  fireEvent.click(screen.getByRole("button", { name: "진단 시작하기" }));
  const failure = /진단을 시작하지 못했어요/;
  expect(await screen.findByText(failure)).toBeTruthy();
  fireEvent.click(screen.getByRole("button", { name: "2. 방정식, 시작 전" }));
  fireEvent.click(
    screen.getByRole("button", { name: "1. 문자와 식, 시작 전" }),
  );
  expect(screen.queryByText(failure)).toBeNull();
});
test("단원을 못 불러오면 개념이와 다시 시도를 보이고 횟수 오류와 섞지 않는다", async () => {
  mocks.getUnits
    .mockRejectedValueOnce(new ApiError(500))
    .mockResolvedValueOnce(units);
  mocks.getQuota.mockRejectedValue(new ApiError(500));
  render(<UnitSelection />);
  expect(await screen.findByText("단원을 불러오지 못했어요")).toBeTruthy();
  expect(document.querySelector(".status-screen .mascot")).not.toBeNull();
  // Announced, since it appears without the student doing anything (F5).
  expect(
    screen.getByText("단원을 불러오지 못했어요").closest('[role="alert"]'),
  ).not.toBeNull();
  expect(
    screen.queryByText(/남은 개념 체크 수를 불러오지 못했어요/),
  ).toBeNull();
  fireEvent.click(screen.getByRole("button", { name: "다시 시도" }));
  await screen.findByRole("region", { name: "단원 내용" });
  expect(screen.queryByText("단원을 불러오지 못했어요")).toBeNull();
  // The quota error stays its own short line in the summary.
  expect(
    within(screen.getByRole("region", { name: "중1 진도" })).getByText(
      /남은 개념 체크 수를 불러오지 못했어요/,
    ),
  ).toBeTruthy();
});
test("기록이 없는 학생에게만 첫 안내를 제목 아래·검색창 위에 보인다", async () => {
  mocks.getUnits.mockResolvedValue(
    units.map((unit) => ({ ...unit, in_progress_diagnosis_id: null })),
  );
  const { unmount } = render(<UnitSelection />);
  const welcome = await screen.findByRole("region", { name: "처음 안내" });
  expect(welcome.querySelector(".mascot")).not.toBeNull();
  const heading = screen.getByRole("heading", { level: 1 });
  const search = screen.getByLabelText("단원 검색");
  expect(
    heading.compareDocumentPosition(welcome) & Node.DOCUMENT_POSITION_FOLLOWING,
  ).toBeTruthy();
  expect(
    welcome.compareDocumentPosition(search) & Node.DOCUMENT_POSITION_FOLLOWING,
  ).toBeTruthy();
  // The mascot never sits inside the path.
  expect(document.querySelector(".path-card .mascot")).toBeNull();
  unmount();
  mocks.getUnits.mockResolvedValue(units);
  render(<UnitSelection />);
  await screen.findByRole("region", { name: "단원 내용" });
  expect(screen.queryByRole("region", { name: "처음 안내" })).toBeNull();
});
test("풀던 단원 줄은 진행 중인 진단으로 바로 이어 준다", async () => {
  render(<UnitSelection />);
  const band = await screen.findByRole("region", { name: "이어서 풀기" });
  expect(band.textContent).toContain("풀던 단원: 중1 1. 문자와 식");
  expect(
    within(band)
      .getByRole("link", { name: "이어서 풀기" })
      .getAttribute("href"),
  ).toBe("/diagnoses/old");
});

// ---- 풀이 화면 크리틱 반영 (plan #64) ----
const fourChoices: Diagnosis = {
  ...diagnosis,
  items: [1, 2, 3].map((n) => ({
    ...diagnosis.items[0],
    id: n,
    position: n,
    body: `문제 ${n}`,
  })),
};
const title = (name: string) =>
  screen.findByRole("heading", { level: 2, name });

test("문제를 바꾸면 머리로 스크롤하고 새 문제 제목에 포커스한다 (F3, F20)", async () => {
  const scrollBy = vi.spyOn(window, "scrollBy").mockImplementation(() => {});
  mocks.getDiagnosis.mockResolvedValue(fourChoices);
  render(<DiagnosisView id="d" />);
  fireEvent.click(await screen.findByRole("radio", { name: /하나/ }));
  // Scrolled down past the head (the next button is low on a phone).
  const head = document.querySelector(".sv-head") as HTMLElement;
  const box = vi
    .spyOn(head, "getBoundingClientRect")
    .mockReturnValue({ top: -240 } as DOMRect);
  fireEvent.click(screen.getByRole("button", { name: "다음" }));
  const second = await title("기본 문제 2번");
  await waitFor(() => expect(document.activeElement).toBe(second));
  expect(scrollBy).toHaveBeenCalledWith(0, -256);
  box.mockRestore();
  fireEvent.click(screen.getByRole("button", { name: "이전" }));
  await waitFor(async () =>
    expect(document.activeElement).toBe(await title("기본 문제 1번")),
  );
  // No "Notice" stealing focus: nothing but the title moved it.
  expect(document.querySelector('[role="status"][tabindex]')).toBeNull();
  scrollBy.mockRestore();
});

test("칸 막대의 번호판은 상태·지금 문제를 알리고 눌러서 옮겨 간다 (F11)", async () => {
  mocks.getDiagnosis.mockResolvedValue(fourChoices);
  render(<DiagnosisView id="d" />);
  fireEvent.click(await screen.findByRole("radio", { name: /하나/ }));
  await waitFor(() => expect(screen.getByText("저장됨")).toBeTruthy());
  // The number card is gone; the head's bar holds the numbers.
  expect(screen.queryByRole("complementary")).toBeNull();
  const nav = numberNav();
  expect(nav.closest(".sv-head")).toBeTruthy();
  const toggle = within(nav).getByRole("button", { name: "기본 문제 번호" });
  expect(toggle.getAttribute("aria-expanded")).toBe("false");
  const panel = openPanel();
  expect(toggle.getAttribute("aria-expanded")).toBe("true");
  // 1 answered and current, 2 the first not answered, 3 past it.
  const chips = within(panel).getAllByRole("button");
  expect(chips.map((chip) => chip.getAttribute("aria-label"))).toEqual([
    "기본 문제 1번, 지금 문제, 답함",
    "기본 문제 2번, 답 안 함",
  ]);
  expect(chips[0].getAttribute("aria-current")).toBe("step");
  expect(chips[1].getAttribute("aria-current")).toBeNull();
  expect(
    within(panel).getByRole("img", { name: "기본 문제 3번, 답 안 함" }),
  ).toBeTruthy();
  fireEvent.click(chips[1]);
  const second = await title("기본 문제 2번");
  await waitFor(() => expect(document.activeElement).toBe(second));
  expect(
    within(openPanel())
      .getByRole("button", { name: /^기본 문제 2번/ })
      .getAttribute("aria-current"),
  ).toBe("step");
  // F7: the count is answered questions, not where the student is.
  expect(countText()).toBe("3문제 중 1개 답함");
});

test("답하지 않은 뒤 문제로는 칸·번호판·키보드 어느 길로도 건너뛸 수 없다 (결정 2)", async () => {
  mocks.getDiagnosis.mockResolvedValue(fourChoices);
  render(<DiagnosisView id="d" />);
  await title("기본 문제 1번");
  // 1 is current and not answered: 2 and 3 are not reachable.
  const cells = numberNav().querySelector("ol")!;
  const third = cells.querySelectorAll("li")[2];
  expect(third.querySelector("button")).toBeNull();
  // Not focusable, so Tab and Enter cannot reach it either.
  expect(third.querySelector("[tabindex], a, input")).toBeNull();
  fireEvent.click(third.querySelector(".st-step")!);
  fireEvent.keyDown(third.querySelector(".st-step")!, { key: "Enter" });
  const panel = openPanel();
  expect(within(panel).getAllByRole("button")).toHaveLength(1);
  const off = within(panel).getByRole("img", {
    name: "기본 문제 3번, 답 안 함",
  });
  expect(off.tagName).toBe("SPAN");
  fireEvent.click(off);
  await act(async () => {});
  expect(
    screen.getByRole("heading", { level: 2, name: "기본 문제 1번" }),
  ).toBeTruthy();
  // Answered, the next one opens (and only it).
  fireEvent.click(screen.getByRole("radio", { name: /하나/ }));
  expect(
    within(openPanel())
      .getAllByRole("button")
      .map((chip) => chip.textContent),
  ).toEqual(["1", "2"]);
});

test("저장에 실패한 문제는 옮겨 가도 목록에 저장 안 됨으로 남는다 (F5)", async () => {
  mocks.saveAnswer.mockRejectedValue(new TypeError("Failed to fetch"));
  mocks.getDiagnosis.mockResolvedValue(fourChoices);
  render(<DiagnosisView id="d" />);
  fireEvent.click(await screen.findByRole("radio", { name: /하나/ }));
  const alert = await screen.findByText("1번 답을 저장하지 못했어요.");
  expect(alert.closest('[role="alert"]')?.textContent).toContain(
    "인터넷 연결을 확인하고 다시 시도해 주세요.",
  );
  expect(saveStatus().textContent).toBe("저장 안 됨");
  fireEvent.click(screen.getByRole("button", { name: "다음" }));
  await title("기본 문제 2번");
  // The grouped bar (phones) unfolds its panel by itself so the mark is
  // seen.
  const toggle = within(numberNav()).getByRole("button", {
    name: "기본 문제 번호",
  });
  expect(toggle.getAttribute("aria-expanded")).toBe("true");
  const panel = openPanel();
  expect(
    within(panel).getByRole("button", { name: "기본 문제 1번, 저장 안 됨" }),
  ).toBeTruthy();
  // Not saved, still reachable; the cell is a hollow red one with "!".
  const cell = numberNav().querySelector('li[data-state="error"]')!;
  expect(cell.querySelector("button")).toBeTruthy();
  expect(cell.querySelector('.st-flag[data-k="error"]')).toBeTruthy();
  expect(countText()).toBe("3문제 중 0개 답함저장 안 됨 1");
});

test("답을 받지 않는 진단(409)은 한 번 알리고 다시 시도하지 않으며 다시 불러온다 (F5)", async () => {
  mocks.saveAnswer.mockRejectedValue(
    new ApiError(409, "Stage is not accepting answers"),
  );
  render(<DiagnosisView id="d" />);
  fireEvent.click(await screen.findByRole("radio", { name: /하나/ }));
  const notice = (
    await screen.findByText("이미 제출했거나 끝난 진단이에요.")
  ).closest('[role="status"]') as HTMLElement;
  await waitFor(() => expect(document.activeElement).toBe(notice));
  expect(screen.queryByText(/답을 저장하지 못했어요/)).toBeNull();
  // The sheet takes no more answers and the buttons give way to the notice.
  expect(screen.getByRole("radio", { name: /둘/ }).matches(":disabled")).toBe(
    true,
  );
  expect(screen.queryByRole("button", { name: "다음" })).toBeNull();
  expect(mocks.saveAnswer).toHaveBeenCalledTimes(1);
  mocks.getDiagnosis.mockResolvedValue({
    ...diagnosis,
    status: "aborted",
    abort_reason: "expired",
  });
  fireEvent.click(screen.getByRole("button", { name: "진단 다시 불러오기" }));
  expect(await screen.findByText("기간이 지나 중단된 진단이에요")).toBeTruthy();
});

test("다른 창에서 답이 바뀌면 보던 문제에 머문다 (F4)", async () => {
  const answeredBoth: Diagnosis = {
    ...fourChoices,
    items: fourChoices.items.slice(0, 2).map((item) => ({
      ...item,
      answer: { selected_choice: 1, written_text: null, updated_at: "now" },
    })),
  };
  mocks.getDiagnosis.mockResolvedValue(answeredBoth);
  mocks.submitStage.mockRejectedValue(
    new ApiError(409, { code: "answers_changed" }),
  );
  window.history.replaceState(null, "", "/diagnoses/d?item=2");
  try {
    render(<DiagnosisView id="d" />);
    await title("기본 문제 2번");
    fireEvent.click(screen.getByRole("button", { name: "제출하기" }));
    fireEvent.click(screen.getByRole("button", { name: "제출할게요" }));
    await screen.findByText(
      "다른 창에서 답이 바뀌었어요. 확인하고 다시 제출해 주세요.",
    );
    // Not back at question 1 (the first one, as a fresh load would).
    expect(
      screen.getByRole("heading", { level: 2, name: "기본 문제 2번" }),
    ).toBeTruthy();
    expect(mocks.getDiagnosis).toHaveBeenCalledTimes(2);
  } finally {
    window.history.replaceState(null, "", "/");
  }
});

test.each([
  [
    new TypeError("Failed to fetch"),
    "인터넷 연결이 끊겨 제출하지 못했어요. 연결을 확인하고 다시 제출해 주세요.",
  ],
  [
    new ApiError(500),
    "제출하지 못했어요. 답은 그대로 있으니 잠시 뒤 다시 제출해 주세요.",
  ],
])(
  "제출 오류는 무슨 일인지 구분해 창 안 버튼 위에 보이고 포커스한다 (F1, %s)",
  async (failure, text) => {
    mocks.submitStage.mockRejectedValue(failure);
    mocks.getDiagnosis.mockResolvedValue({
      ...diagnosis,
      items: [diagnosis.items[0]],
    });
    render(<DiagnosisView id="d" />);
    fireEvent.click(await screen.findByRole("radio", { name: /하나/ }));
    fireEvent.click(await screen.findByRole("button", { name: "제출하기" }));
    fireEvent.click(screen.getByRole("button", { name: "제출할게요" }));
    const dialog = await screen.findByRole("dialog", {
      name: "기본 문제를 제출할까요?",
    });
    const alert = (await within(dialog).findByText(text)).closest(
      '[role="alert"]',
    ) as HTMLElement;
    expect(alert.nextElementSibling?.className).toBe("sv-dialog-buttons");
    await waitFor(() => expect(document.activeElement).toBe(alert));
    expect(screen.queryByText(/너무 자주/)).toBeNull();
  },
);

test("채점하는 동안 창은 닫히지 않고 개념이와 기다릴 일을 알린다 (F2)", async () => {
  mocks.submitStage.mockReturnValue(new Promise(() => {}));
  mocks.getDiagnosis.mockResolvedValue({
    ...diagnosis,
    items: [diagnosis.items[0]],
  });
  render(<DiagnosisView id="d" />);
  fireEvent.click(await screen.findByRole("radio", { name: /하나/ }));
  fireEvent.click(await screen.findByRole("button", { name: "제출하기" }));
  fireEvent.click(screen.getByRole("button", { name: "제출할게요" }));
  const wait = await screen.findByRole("alertdialog", {
    name: "채점하고 있어요",
  });
  expect((wait as HTMLDialogElement).open).toBe(true);
  expect(wait.getAttribute("aria-busy")).toBe("true");
  // Re-critique F24: the line goes into the live region after the dialog
  // opens, so it is read out.
  const line = wait.querySelector('[role="status"]')!;
  expect(line.textContent).toBe("");
  await waitFor(() =>
    expect(line.textContent).toBe(
      "몇 초 걸려요. 끝나면 바로 다음 화면으로 넘어가요.",
    ),
  );
  expect(wait.querySelector(".mascot-thinking")).toBeTruthy();
  expect(within(wait).queryByRole("button")).toBeNull();
  fireEvent.keyDown(wait, { key: "Escape" });
  fireEvent.keyDown(document, { key: "Escape" });
  fireEvent(wait, new Event("cancel", { cancelable: true }));
  expect((wait as HTMLDialogElement).open).toBe(true);
  expect(
    screen.queryByRole("dialog", { name: "기본 문제를 제출할까요?" }),
  ).toBeNull();
});

test("제출해 끝나면 맨 위에서 리포트 제목에 포커스한다 (F6)", async () => {
  const scrollTo = vi.spyOn(window, "scrollTo").mockImplementation(() => {});
  mocks.getDiagnosis
    .mockResolvedValueOnce({ ...diagnosis, items: [diagnosis.items[0]] })
    .mockResolvedValue({ ...completed, items: [completed.items[0]] });
  mocks.submitStage.mockResolvedValue({
    status: "completed",
    report_ready: true,
  });
  mocks.getReport.mockReturnValue(new Promise(() => {}));
  render(<DiagnosisView id="d" />);
  fireEvent.click(await screen.findByRole("radio", { name: /하나/ }));
  fireEvent.click(await screen.findByRole("button", { name: "제출하기" }));
  scrollTo.mockClear();
  fireEvent.click(screen.getByRole("button", { name: "제출할게요" }));
  const heading = await screen.findByRole("heading", {
    level: 1,
    name: "이해도 리포트",
  });
  await waitFor(() => expect(document.activeElement).toBe(heading));
  expect(scrollTo).toHaveBeenCalledWith(0, 0);
  scrollTo.mockRestore();
});

test("심화 제출 확인은 리포트를 만든다고 하고 횟수를 쓰지 않는다 (F19)", async () => {
  mocks.getDiagnosis.mockResolvedValue({
    ...diagnosis,
    status: "stage2",
    stage1_submitted_at: "now",
    items: [
      ...diagnosis.items,
      {
        ...diagnosis.items[0],
        id: 3,
        stage: 2,
        answer: { selected_choice: 2, written_text: null, updated_at: "now" },
      },
    ],
  });
  render(<DiagnosisView id="d" />);
  fireEvent.click(await screen.findByRole("button", { name: "제출하기" }));
  const dialog = screen.getByRole("dialog", {
    name: "심화 문제를 제출할까요?",
  });
  expect(
    [...dialog.querySelectorAll(".sv-dialog-text p")].map((p) => p.textContent),
  ).toEqual([
    "1문제에 모두 답했어요. 제출하면 리포트를 만들어요.",
    "제출한 뒤에는 답을 고칠 수 없어요. 심화 문제는 개념 체크 횟수를 쓰지 않아요.",
  ]);
  expect(mocks.getQuota).toHaveBeenCalledTimes(1);
  expect(
    screen.getByText("심화 문제는 개념 체크 횟수를 쓰지 않아요."),
  ).toBeTruthy();
});

test("개념 체크를 다 쓴 날은 머리와 이전·다음 아래에서 미리 알린다 (F24)", async () => {
  mocks.getQuota.mockResolvedValue({
    limit: 3,
    used: 3,
    remaining: 0,
    unlimited: false,
    resets_at: null,
  });
  render(<DiagnosisView id="d" />);
  expect(
    await screen.findByText(
      "오늘은 풀어 두기만 돼요 · 내일 0시부터 제출할 수 있어요.",
    ),
  ).toBeTruthy();
  // Re-critique F12: the head says when; the list just counts.
  const foot = screen.getByText(/오늘 남은 개념 체크/);
  expect(foot.textContent).toBe("오늘 남은 개념 체크 0번");
  // Under 이전·다음 (it was in the number card).
  expect(
    document.querySelector(".sv-actions")!.compareDocumentPosition(foot) &
      Node.DOCUMENT_POSITION_FOLLOWING,
  ).toBeTruthy();
  expect(foot.closest(".sv-main")).toBeTruthy();
});

test.each([
  [new TypeError("Failed to fetch"), "진단을 불러오지 못했어요", true],
  [new ApiError(503), "진단을 불러오지 못했어요", true],
  [new ApiError(404), "진단을 찾을 수 없어요", false],
])(
  "불러오기 실패는 개념이 화면과 다음 행동을 보인다 (F15, %s)",
  async (failure, heading, retry) => {
    mocks.getDiagnosis.mockRejectedValueOnce(failure);
    render(<DiagnosisView id="d" />);
    const screenTitle = await screen.findByRole("heading", { name: heading });
    const alert = screenTitle.closest('[role="alert"]') as HTMLElement;
    expect(alert.querySelector(".mascot-thinking")).toBeTruthy();
    expect(
      within(alert)
        .getByRole("link", { name: "단원 선택으로" })
        .getAttribute("href"),
    ).toBe("/");
    const again = within(alert).queryByRole("button", { name: "다시 시도" });
    expect(!!again).toBe(retry);
    if (again) {
      fireEvent.click(again);
      expect(
        await screen.findByRole("heading", { level: 2, name: "기본 문제 1번" }),
      ).toBeTruthy();
      expect(mocks.getDiagnosis).toHaveBeenCalledTimes(2);
    }
  },
);

test("끝내는 중 버튼은 화면 읽기에 한국어로 기다림을 알린다 (F18)", async () => {
  mocks.getDiagnosis.mockResolvedValue({
    ...diagnosis,
    status: "stage2",
    stage1_submitted_at: "now",
    items: [{ ...diagnosis.items[0], id: 3, stage: 2 }],
  });
  mocks.stopStage2.mockReturnValue(new Promise(() => {}));
  render(<DiagnosisView id="d" />);
  fireEvent.click(
    await screen.findByRole("button", { name: "여기까지 하고 리포트 보기" }),
  );
  const dialog = screen.getByRole("dialog", {
    name: "여기까지 하고 리포트를 볼까요?",
  });
  fireEvent.click(within(dialog).getByRole("button", { name: "리포트 보기" }));
  await waitFor(() =>
    expect(
      within(dialog).getByRole("button", { name: "리포트 보기" }).textContent,
    ).toContain("처리하고 있어요"),
  );
  expect(dialog.textContent).not.toContain("Loading");
  // Busy: the dialog does not close.
  fireEvent(dialog, new Event("cancel", { cancelable: true }));
  expect((dialog as HTMLDialogElement).open).toBe(true);
});

// ---- Solve screen re-critique (plan #64, 2027-01-01) ----

const oneChoice: Diagnosis = { ...diagnosis, items: [diagnosis.items[0]] };
async function submitOne() {
  fireEvent.click(await screen.findByRole("radio", { name: /하나/ }));
  fireEvent.click(await screen.findByRole("button", { name: "제출하기" }));
  fireEvent.click(screen.getByRole("button", { name: "제출할게요" }));
}

test("제출은 됐는데 다시 불러오지 못하면 제출 실패라 하지 않고 다시 불러오기를 준다 (재크리틱 F3)", async () => {
  mocks.getDiagnosis
    .mockResolvedValueOnce(oneChoice)
    .mockRejectedValueOnce(new TypeError("Failed to fetch"))
    .mockResolvedValue({
      ...oneChoice,
      status: "stage2",
      stage1_submitted_at: "now",
      items: [
        ...oneChoice.items,
        { ...diagnosis.items[0], id: 3, stage: 2, body: "심화 문제" },
      ],
    });
  mocks.submitStage.mockResolvedValue({
    status: "stage2",
    report_ready: false,
  });
  render(<DiagnosisView id="d" />);
  await submitOne();
  const title = await screen.findByRole("heading", { name: "제출은 됐어요" });
  const alert = title.closest('[role="alert"]') as HTMLElement;
  expect(alert.textContent).toContain("화면을 다시 불러와 주세요.");
  expect(document.body.textContent).not.toMatch(/제출하지 못했어요/);
  expect(screen.queryByRole("dialog")).toBeNull();
  const again = within(alert).getByRole("button", { name: "다시 불러오기" });
  await waitFor(() => expect(document.activeElement).toBe(again));
  expect(mocks.submitStage).toHaveBeenCalledTimes(1);
  fireEvent.click(again);
  // It lands where a good reload would: the graded card before stage 2.
  expect(
    await screen.findByRole("heading", { name: "기본 문제 채점이 끝났어요" }),
  ).toBeTruthy();
  expect(mocks.submitStage).toHaveBeenCalledTimes(1);
});

test("끝내기도 요청과 다시 불러오기를 따로 본다 (재크리틱 F3)", async () => {
  const second = {
    ...diagnosis,
    status: "stage2" as const,
    stage1_submitted_at: "now",
    items: [{ ...diagnosis.items[0], id: 3, stage: 2, answer: null }],
  };
  mocks.getDiagnosis
    .mockResolvedValueOnce(second)
    .mockRejectedValueOnce(new ApiError(500));
  mocks.stopStage2.mockResolvedValue({ status: "aborted" });
  render(<DiagnosisView id="d" />);
  fireEvent.click(
    await screen.findByRole("button", { name: "여기까지 하고 리포트 보기" }),
  );
  fireEvent.click(screen.getByRole("button", { name: "리포트 보기" }));
  expect(
    await screen.findByRole("heading", { name: "진단을 끝냈어요" }),
  ).toBeTruthy();
  expect(screen.queryByText(/진단을 끝내지 못했어요/)).toBeNull();
  // Reloading fails again: the same screen says so, still one way on.
  mocks.getDiagnosis.mockRejectedValueOnce(new TypeError("Failed to fetch"));
  fireEvent.click(screen.getByRole("button", { name: "다시 불러오기" }));
  expect(await screen.findByText(/방금은 불러오지 못했어요/)).toBeTruthy();
  expect(mocks.stopStage2).toHaveBeenCalledTimes(1);
});

test("채점이 10초를 넘으면 문구가 바뀌고 제한 시간이 지나면 상태를 확인해 창으로 돌아간다 (재크리틱 F4)", async () => {
  vi.useFakeTimers({ shouldAdvanceTime: true });
  try {
    let signal: AbortSignal | undefined;
    mocks.getDiagnosis.mockResolvedValue(oneChoice);
    mocks.submitStage.mockImplementation(
      (_id: string, _stage: number, given: AbortSignal) =>
        new Promise((_resolve, reject) => {
          signal = given;
          given.addEventListener("abort", () =>
            reject(new DOMException("aborted", "AbortError")),
          );
        }),
    );
    render(<DiagnosisView id="d" />);
    await submitOne();
    const wait = await screen.findByRole("alertdialog", {
      name: "채점하고 있어요",
    });
    const line = wait.querySelector('[role="status"]')!;
    await act(async () => {
      await vi.advanceTimersByTimeAsync(1000);
    });
    expect(line.textContent).toContain("몇 초 걸려요");
    await act(async () => {
      await vi.advanceTimersByTimeAsync(9500);
    });
    expect(line.textContent).toBe("조금 더 걸리고 있어요…");
    expect(signal?.aborted).toBe(false);
    await act(async () => {
      await vi.advanceTimersByTimeAsync(35_000);
    });
    expect(signal?.aborted).toBe(true);
    // Still open on the server: not submitted, back to the dialog, the
    // answer kept.
    const dialog = await screen.findByRole("dialog", {
      name: "기본 문제를 제출할까요?",
    });
    expect(
      within(dialog).getByText(
        "채점이 오래 걸려 기다리기를 멈췄어요. 답은 그대로 있어요. 잠시 뒤 다시 제출해 주세요.",
      ),
    ).toBeTruthy();
    expect(
      (screen.getByRole("radio", { name: /하나/ }) as HTMLInputElement).checked,
    ).toBe(true);
  } finally {
    vi.useRealTimers();
  }
});

test("제한 시간 뒤 다시 읽어 보니 제출돼 있으면 그다음 화면으로 간다 (재크리틱 F4)", async () => {
  vi.useFakeTimers({ shouldAdvanceTime: true });
  try {
    mocks.getDiagnosis.mockResolvedValueOnce(oneChoice).mockResolvedValue({
      ...oneChoice,
      status: "stage2",
      stage1_submitted_at: "now",
      items: [
        ...oneChoice.items,
        { ...diagnosis.items[0], id: 3, stage: 2, body: "심화 문제" },
      ],
    });
    mocks.submitStage.mockImplementation(
      (_id: string, _stage: number, given: AbortSignal) =>
        new Promise((_resolve, reject) =>
          given.addEventListener("abort", () =>
            reject(new DOMException("aborted", "AbortError")),
          ),
        ),
    );
    render(<DiagnosisView id="d" />);
    await submitOne();
    await act(async () => {
      await vi.advanceTimersByTimeAsync(46_000);
    });
    expect(
      await screen.findByRole("heading", { name: "기본 문제 채점이 끝났어요" }),
    ).toBeTruthy();
    expect(screen.queryByText(/제출하지 못했어요/)).toBeNull();
  } finally {
    vi.useRealTimers();
  }
});

test("바뀐 답은 번호로 말하고 목록에 표시한다 (재크리틱 F7)", async () => {
  const mine: Diagnosis = {
    ...fourChoices,
    items: fourChoices.items.map((item) => ({
      ...item,
      answer: { selected_choice: 1, written_text: null, updated_at: "now" },
    })),
  };
  mocks.getDiagnosis.mockResolvedValueOnce(mine).mockResolvedValue({
    ...mine,
    items: mine.items.map((item) =>
      item.position === 1
        ? item
        : {
            ...item,
            answer: {
              selected_choice: 2,
              written_text: null,
              updated_at: "later",
            },
          },
    ),
  });
  mocks.submitStage.mockRejectedValue(
    new ApiError(409, { code: "answers_changed" }),
  );
  render(<DiagnosisView id="d" />);
  await title("기본 문제 3번");
  fireEvent.click(screen.getByRole("button", { name: "제출하기" }));
  fireEvent.click(screen.getByRole("button", { name: "제출할게요" }));
  expect(
    await screen.findByText(
      "2번·3번 답이 바뀌었어요. 확인하고 다시 제출해 주세요.",
    ),
  ).toBeTruthy();
  // The grouped bar's panel opens by itself, as for a failed save.
  const toggle = within(numberNav()).getByRole("button", {
    name: "기본 문제 번호",
  });
  expect(toggle.getAttribute("aria-expanded")).toBe("true");
  const panel = openPanel();
  expect(
    within(panel)
      .getAllByRole("button")
      .map((chip) => chip.getAttribute("aria-label")),
  ).toEqual([
    "기본 문제 1번, 답함",
    "기본 문제 2번, 답함, 다른 창에서 바뀜",
    "기본 문제 3번, 지금 문제, 답함, 다른 창에서 바뀜",
  ]);
  // On the bar: a ring above the cell (shape, not color alone).
  expect(
    numberNav().querySelectorAll('li[data-changed] .st-flag[data-k="changed"]'),
  ).toHaveLength(2);
  // Opening a changed question takes its mark off; the others stay.
  fireEvent.click(
    within(panel).getByRole("button", { name: /^기본 문제 2번/ }),
  );
  await title("기본 문제 2번");
  expect(
    within(openPanel())
      .getByRole("button", { name: /^기본 문제 2번/ })
      .hasAttribute("data-changed"),
  ).toBe(false);
  expect(
    within(openPanel())
      .getByRole("button", { name: /^기본 문제 3번/ })
      .hasAttribute("data-changed"),
  ).toBe(true);
});

test("답을 받지 않게 된 진단은 저장 안 된 답을 서버 값으로 되돌리고 답한 수도 그만큼만 센다 (재크리틱 F8)", async () => {
  mocks.getDiagnosis.mockResolvedValue(fourChoices);
  mocks.saveAnswer.mockRejectedValue(
    new ApiError(409, "Stage is not accepting answers"),
  );
  render(<DiagnosisView id="d" />);
  fireEvent.click(await screen.findByRole("radio", { name: /하나/ }));
  expect(
    await screen.findByText("이미 제출했거나 끝난 진단이에요."),
  ).toBeTruthy();
  expect(
    (screen.getByRole("radio", { name: /하나/ }) as HTMLInputElement).checked,
  ).toBe(false);
  expect(countText()).toBe("3문제 중 0개 답함");
  expect(screen.getByText(/저장되지 않은 답은 되돌렸어요/)).toBeTruthy();
});

test.each([1, 2])(
  "모두 답한 채 다시 들어오면 마지막 문제로 연다 (재크리틱 F9, %i단계)",
  async (stage) => {
    const done = (item: Diagnosis["items"][number]) => ({
      ...item,
      answer: { selected_choice: 1, written_text: null, updated_at: "now" },
    });
    mocks.getDiagnosis.mockResolvedValue(
      stage === 1
        ? { ...fourChoices, items: fourChoices.items.map(done) }
        : {
            ...fourChoices,
            status: "stage2",
            stage1_submitted_at: "now",
            items: [
              ...fourChoices.items.map(done),
              ...[4, 5].map((n, at) => ({
                ...done(fourChoices.items[0]),
                id: n,
                stage: 2,
                position: at + 1,
              })),
            ],
          },
    );
    render(<DiagnosisView id="d" />);
    expect(
      await title(stage === 1 ? "기본 문제 3번" : "심화 문제 2번"),
    ).toBeTruthy();
    expect(screen.getByRole("button", { name: "제출하기" })).toBeTruthy();
  },
);

test("객관식은 고른 뒤 잠깐 멈추면 마지막 고른 답만 저장한다 (재크리틱 F16)", async () => {
  vi.useFakeTimers({ shouldAdvanceTime: true });
  try {
    render(<DiagnosisView id="d" />);
    const first = await screen.findByRole("radio", { name: /하나/ });
    // Arrow keys move the pick on every press.
    fireEvent.click(first);
    fireEvent.click(screen.getByRole("radio", { name: /둘/ }));
    await act(async () => {
      await vi.advanceTimersByTimeAsync(100);
    });
    fireEvent.click(first);
    await act(async () => {
      await vi.advanceTimersByTimeAsync(200);
    });
    expect(mocks.saveAnswer).not.toHaveBeenCalled();
    expect(saveStatus().textContent).toBe("");
    await act(async () => {
      await vi.advanceTimersByTimeAsync(150);
    });
    expect(mocks.saveAnswer).toHaveBeenCalledTimes(1);
    expect(mocks.saveAnswer).toHaveBeenCalledWith("d", 1, {
      selected_choice: 1,
    });
  } finally {
    vi.useRealTimers();
  }
  await waitFor(() => expect(saveStatus().textContent).toContain("저장됨"));
});

test("고른 뒤 바로 다음으로 가면 기다리지 않고 저장한다 (재크리틱 F16)", async () => {
  render(<DiagnosisView id="d" />);
  fireEvent.click(await screen.findByRole("radio", { name: /하나/ }));
  fireEvent.click(screen.getByRole("button", { name: "다음" }));
  await waitFor(() =>
    expect(mocks.saveAnswer).toHaveBeenCalledWith("d", 1, {
      selected_choice: 1,
    }),
  );
  expect(mocks.saveAnswer).toHaveBeenCalledTimes(1);
});

test("떠날 때 저장은 그때의 토큰을 쓴다 (재크리틱 F19)", async () => {
  const fetchMock = vi.fn().mockResolvedValue(new Response(null));
  vi.stubGlobal("fetch", fetchMock);
  try {
    render(<DiagnosisView id="d" />);
    const first = await screen.findByRole("radio", { name: /하나/ });
    await waitFor(() => expect(auth.listener).not.toBeNull());
    act(() => auth.listener!("TOKEN_REFRESHED", { access_token: "fresh" }));
    fireEvent.click(first);
    window.dispatchEvent(new Event("pagehide"));
    const call = fetchMock.mock.calls.find(([url]) =>
      String(url).endsWith("/diagnoses/d/items/1/answer"),
    )!;
    expect(call[1]).toMatchObject({ method: "PUT", keepalive: true });
    expect((call[1] as RequestInit).headers).toMatchObject({
      Authorization: "Bearer fresh",
    });
    // The token is in the header only, never the address.
    expect(String(call[0])).not.toContain("fresh");
  } finally {
    vi.unstubAllGlobals();
  }
});

test("절반을 넘긴 순간 개념이가 한 줄 격려하고 정답·힌트는 없으며 한 번만이다 (재크리틱 F18)", async () => {
  const six: Diagnosis = {
    ...diagnosis,
    items: [1, 2, 3, 4, 5, 6].map((n) => ({
      ...diagnosis.items[0],
      id: n,
      position: n,
      body: `문제 ${n}`,
      answer:
        n <= 3
          ? { selected_choice: 1, written_text: null, updated_at: "now" }
          : null,
    })),
  };
  mocks.getDiagnosis.mockResolvedValue(six);
  render(<DiagnosisView id="d" />);
  await title("기본 문제 4번");
  // Opened at half: nothing yet.
  expect(document.querySelector(".sv-cheer")).toBeNull();
  const hint = document.querySelector(".sv-hint") as HTMLElement;
  const rowTop = hint.previousElementSibling;
  fireEvent.click(screen.getByRole("radio", { name: /하나/ }));
  const cheer = await screen.findByText(
    "절반 왔어요. 남은 문제도 천천히 풀어 봐요.",
  );
  // In the hint's line (kept room), with 개념이; no answer words.
  expect(cheer.closest(".sv-hint")).toBe(hint);
  expect(hint.previousElementSibling).toBe(rowTop);
  expect(cheer.querySelector(".mascot")).toBeTruthy();
  expect(cheer.textContent).not.toMatch(/정답|힌트|번을/);
  fireEvent.click(screen.getByRole("button", { name: "다음" }));
  await title("기본 문제 5번");
  expect(document.querySelector(".sv-cheer")).toBeNull();
  fireEvent.click(screen.getByRole("radio", { name: /하나/ }));
  await waitFor(() => expect(countText()).toBe("6문제 중 5개 답함"));
  expect(document.querySelector(".sv-cheer")).toBeNull();
});

test("심화의 그만두기 버튼은 이전·다음보다 한 단계 낮다 (재크리틱 F14)", async () => {
  mocks.getDiagnosis.mockResolvedValue({
    ...diagnosis,
    status: "stage2",
    stage1_submitted_at: "now",
    items: [{ ...diagnosis.items[0], id: 3, stage: 2 }],
  });
  render(<DiagnosisView id="d" />);
  const stop = await screen.findByRole("button", {
    name: "여기까지 하고 리포트 보기",
  });
  expect(stop.getAttribute("data-variant")).toBe("ghost");
  expect(
    screen.getByRole("button", { name: "제출하기" }).getAttribute("data-size"),
  ).toBe("lg");
});
