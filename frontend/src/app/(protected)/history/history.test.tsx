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
import {
  ApiError,
  type Diagnosis,
  type HistoryItem,
  type HistoryUnitSummary,
} from "@/lib/diagnosis-api";
import HomeActions from "../home-actions";
import DiagnosisView from "../diagnoses/[id]/diagnosis-view";
import History, { historyStorageKey } from "./history";

const mocks = vi.hoisted(() => ({
  getHistory: vi.fn(),
  getHistoryUnits: vi.fn(),
  getDiagnosis: vi.fn(),
  getQuota: vi.fn(),
  getReport: vi.fn(),
  push: vi.fn(),
}));
vi.mock("next/navigation", () => {
  const router = { push: mocks.push, refresh: vi.fn() };
  return { useRouter: () => router, usePathname: () => "/diagnoses/1" };
});
vi.mock("@/lib/supabase/client", () => ({
  createClient: () => ({
    auth: { getSession: async () => ({ data: { session: null } }) },
  }),
}));
vi.mock("@/lib/diagnosis-api", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/diagnosis-api")>()),
  ...mocks,
}));

const unit = (id: number, grade: "중1" | "중2" | "중3", name: string) => ({
  id,
  grade,
  number: id % 10,
  name,
  publisher: "동아출판",
});
const letters = unit(3, "중1", "문자의 사용과 식");
const graph = unit(4, "중1", "좌표평면과 그래프");
const ineq = unit(13, "중2", "부등식과 연립방정식");
const shapes = unit(5, "중1", "기본 도형과 작도");
// 2026-12-31 11:29 in Seoul.
const at = (hour: number, day = 31) =>
  new Date(Date.UTC(2026, 11, day, hour - 9, 29)).toISOString();
const item = (over: Partial<HistoryItem> = {}): HistoryItem => ({
  id: "d",
  status: "completed",
  abort_reason: null,
  started_at: at(11),
  stage1_submitted_at: at(11),
  completed_at: at(12),
  aborted_at: null,
  unit_stage: "기본 이해",
  unit: letters,
  ...over,
});
const summary = (
  latest: HistoryItem,
  over: Partial<HistoryUnitSummary> = {},
): HistoryUnitSummary => ({
  unit: latest.unit,
  latest,
  attempt_count: 1,
  no_result_count: 0,
  no_result_first_at: null,
  no_result_last_at: null,
  stage_trail: [],
  last_activity_at: latest.started_at,
  ...over,
});
const noResult = (id: string, started: string, u = letters): HistoryItem =>
  item({
    id,
    status: "aborted",
    abort_reason: "restarted",
    started_at: started,
    stage1_submitted_at: null,
    completed_at: null,
    aborted_at: started,
    unit_stage: null,
    unit: u,
  });
const lettersCard = summary(item({ id: "d8" }), {
  attempt_count: 2,
  no_result_count: 2,
  no_result_first_at: at(20, 30),
  no_result_last_at: at(11, 31),
  stage_trail: ["아직 이해 못 함", "기본 이해"],
});
const cards: HistoryUnitSummary[] = [
  summary(
    item({
      id: "d9",
      status: "stage2",
      unit: ineq,
      unit_stage: null,
      completed_at: null,
      started_at: at(14),
    }),
  ),
  lettersCard,
  summary(
    item({
      id: "d5",
      unit: graph,
      status: "aborted",
      abort_reason: "stopped",
      aborted_at: at(12),
      completed_at: null,
    }),
  ),
  summary(noResult("d0", at(18, 20), shapes), {
    attempt_count: 0,
    no_result_count: 1,
    no_result_first_at: at(18, 20),
    no_result_last_at: at(18, 20),
  }),
];

beforeEach(() => {
  vi.resetAllMocks();
  sessionStorage.clear();
  vi.useFakeTimers({ toFake: ["Date"], now: new Date("2026-12-31T06:00:00Z") });
  mocks.getQuota.mockResolvedValue({
    limit: 3,
    used: 0,
    remaining: 3,
    unlimited: false,
    resets_at: null,
  });
  mocks.getHistoryUnits.mockResolvedValue(cards);
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

const card = (name: RegExp) =>
  screen
    .getAllByRole("listitem")
    .find(
      (node) =>
        node.classList.contains("hv-card") && name.test(node.textContent ?? ""),
    )!;

test("단원 카드를 받은 순서대로 보이고 진행 중 띠와 출판사 한 줄을 둔다", async () => {
  render(<History />);
  expect(await screen.findByText("단원 4개")).toBeTruthy();
  expect(
    screen.getByText("단원 이름은 동아출판 교과서 기준이에요."),
  ).toBeTruthy();
  const titles = [...document.querySelectorAll(".hv-card .hv-title")]
    .map((node) => node.textContent)
    .filter((text) => text?.startsWith("중"));
  expect(titles).toEqual([
    "중2 · 3. 부등식과 연립방정식",
    "중1 · 3. 문자의 사용과 식",
    "중1 · 4. 좌표평면과 그래프",
    "중1 · 5. 기본 도형과 작도",
  ]);
  const band = screen.getByRole("region", { name: "이어서 풀기" });
  expect(band.textContent).toContain("중2 3. 부등식과 연립방정식");
  expect(
    within(band)
      .getByRole("link", { name: /이어서 풀기/ })
      .getAttribute("href"),
  ).toBe("/diagnoses/d9");
  // The duplicate back link is gone (F15).
  expect(screen.queryByRole("link", { name: /단원 선택으로/ })).toBeNull();
});

test("상태를 링크 이름 안에 글자로 보인다", async () => {
  mocks.getHistoryUnits.mockResolvedValue([
    summary(item({ id: "deep", unit_stage: "깊이 이해" })),
    summary(item({ id: "basic", unit: graph })),
    summary(item({ id: "not", unit_stage: "아직 이해 못 함", unit: shapes })),
    summary(item({ id: "none", unit_stage: null, unit: ineq })),
    summary(
      item({
        id: "run",
        status: "stage1",
        stage1_submitted_at: null,
        unit_stage: null,
        unit: unit(6, "중1", "평면도형의 성질"),
      }),
    ),
    summary(
      item({
        id: "late",
        status: "aborted",
        abort_reason: "expired",
        unit_stage: "아직 이해 못 함",
        unit: unit(2, "중1", "정수와 유리수"),
      }),
    ),
    summary(
      item({
        id: "stop",
        status: "aborted",
        abort_reason: "stopped",
        unit: unit(7, "중1", "입체도형의 성질"),
      }),
    ),
  ]);
  render(<History />);
  await screen.findByText("단원 7개");
  const link = (id: string) =>
    document.querySelector<HTMLElement>(
      `.hv-cards a[href="/diagnoses/${id}"]`,
    )!;
  expect(link("deep").textContent).toBe(
    "중1 · 3. 문자의 사용과 식깊이 이해 · 12월 31일 오전 11:29",
  );
  expect(link("basic").textContent).toContain("기본 이해 · 12월 31일");
  expect(link("not").textContent).toContain("아직 이해 못 함 ·");
  expect(link("none").textContent).toContain("완료 · 리포트 없음 ·");
  expect(link("run").textContent).toContain(
    "진행 중 · 12월 31일 오전 11:29 시작",
  );
  expect(link("late").textContent).toContain("기간이 지나 끝났어요");
  expect(link("stop").textContent).toContain("심화 일부만 풀었어요");
  expect(link("stop").textContent).toContain("기본 이해");
  for (const [id, state] of [
    ["deep", "deep"],
    ["basic", "basic"],
    ["not", "not_yet"],
    ["none", "done_unknown"],
    ["run", "in_progress"],
  ])
    expect(link(id).getAttribute("data-state")).toBe(state);
  // One line of date in Korean time, as a machine-readable <time>.
  expect(link("deep").querySelector("time")?.getAttribute("dateTime")).toBe(
    at(11),
  );
  // Last year's dates keep their year.
  cleanup();
  mocks.getHistoryUnits.mockResolvedValue([
    summary(item({ id: "old", started_at: "2025-12-31T02:29:00Z" })),
  ]);
  render(<History />);
  expect(await screen.findByText("2025년 12월 31일 오전 11:29")).toBeTruthy();
});

test("결과 없는 시도만 있는 단원은 링크가 아닌 글자로 보인다", async () => {
  render(<History />);
  await screen.findByText("단원 4개");
  const shapesCard = card(/기본 도형과 작도/);
  expect(shapesCard.querySelector("a, button")).toBeNull();
  expect(shapesCard.textContent).toContain("결과 없음");
  expect(shapesCard.textContent).toContain("기본 문제를 내기 전에 멈췄어요");
  expect(shapesCard.textContent).toContain("12월 20일 오후 6:29 시작");
  // Not faded: the same text colour class as other rows (contrast in e2e).
  expect(shapesCard.querySelector("[aria-disabled], .is-disabled")).toBeNull();
});

test("지난 시도를 펼치면 그 단원 기록을 불러와 첫 항목으로 포커스하고 알린다", async () => {
  mocks.getHistory
    .mockResolvedValueOnce({
      items: [
        noResult("d7", at(11)),
        item({ id: "d8" }),
        noResult("d6", at(20, 30)),
      ],
      next_before: "c1",
    })
    .mockResolvedValueOnce({
      items: [
        item({
          id: "d3",
          unit_stage: "아직 이해 못 함",
          started_at: at(17, 26),
        }),
      ],
      next_before: "c2",
    });
  render(<History />);
  await screen.findByText("단원 4개");
  const toggle = screen.getByRole("button", { name: /^지난 시도 3개/ });
  expect(toggle.getAttribute("aria-expanded")).toBe("false");
  // The stage change beside the button is decoration only.
  expect(toggle.querySelector(".hv-trail")?.getAttribute("aria-hidden")).toBe(
    "true",
  );
  expect(toggle.querySelectorAll(".hv-trail .path-mini")).toHaveLength(2);
  fireEvent.click(toggle);
  expect(toggle.getAttribute("aria-expanded")).toBe("true");
  expect(toggle.textContent).toContain("지난 시도 3개 접기");
  await waitFor(() =>
    expect(document.activeElement?.getAttribute("href")).toBe("/diagnoses/d3"),
  );
  // The head and the no-result tries are skipped; the empty page goes on.
  expect(mocks.getHistory).toHaveBeenNthCalledWith(1, 20, undefined, 3);
  expect(mocks.getHistory).toHaveBeenNthCalledWith(2, 20, "c1", 3);
  const region = document.getElementById(
    toggle.getAttribute("aria-controls")!,
  )!;
  expect(within(region).getAllByRole("link")).toHaveLength(1);
  expect(region.textContent).toContain("아직 이해 못 함 · 12월 26일 오후 5:29");
  expect(region.textContent).toContain("결과 없는 시도 2개");
  expect(region.textContent).toContain("12월 30일 ~ 12월 31일");
  expect(screen.getByText("지난 시도 1개를 불러왔어요")).toBeTruthy();
  // All earlier results are loaded, so there is no "더 보기".
  expect(within(region).queryByRole("button", { name: "더 보기" })).toBeNull();
  fireEvent.click(toggle);
  expect(region.hidden).toBe(true);
});

test("더 보기는 버튼만 불러오는 중이 되고 새 첫 항목으로 포커스하며 실패하면 다시 시도로 간다", async () => {
  const many = summary(item({ id: "h" }), { attempt_count: 5 });
  mocks.getHistoryUnits.mockResolvedValue([many]);
  let resolveMore: (value: unknown) => void = () => {};
  mocks.getHistory
    .mockResolvedValueOnce({
      items: [item({ id: "h" }), item({ id: "e1" })],
      next_before: "c1",
    })
    .mockReturnValueOnce(new Promise((resolve) => (resolveMore = resolve)))
    .mockRejectedValueOnce(new Error("offline"))
    .mockResolvedValueOnce({
      items: [item({ id: "e3" }), item({ id: "e4" })],
      next_before: null,
    });
  render(<History />);
  fireEvent.click(await screen.findByRole("button", { name: /지난 시도 4개/ }));
  const more = await screen.findByRole("button", { name: "더 보기" });
  fireEvent.click(more);
  // Only the button shows loading, not the big 개념이 screen (F16).
  await waitFor(() => expect(more.getAttribute("aria-busy")).toBe("true"));
  expect(document.querySelector(".status-screen")).toBeNull();
  await act(async () =>
    resolveMore({ items: [item({ id: "e2" })], next_before: "c2" }),
  );
  await waitFor(() =>
    expect(document.activeElement?.getAttribute("href")).toBe("/diagnoses/e2"),
  );
  expect(screen.getByText("1개 더 불러왔어요")).toBeTruthy();
  expect(mocks.getHistory).toHaveBeenLastCalledWith(20, "c1", 3);
  fireEvent.click(screen.getByRole("button", { name: "더 보기" }));
  const retry = await screen.findByRole("button", { name: "다시 시도" });
  await waitFor(() => expect(document.activeElement).toBe(retry));
  expect(
    screen.getByText(/지난 시도를 불러오지 못했어요. 인터넷 연결을 확인하고/),
  ).toBeTruthy();
  fireEvent.click(retry);
  await waitFor(() =>
    expect(document.activeElement?.getAttribute("href")).toBe("/diagnoses/e3"),
  );
  expect(mocks.getHistory).toHaveBeenLastCalledWith(20, "c2", 3);
  expect(screen.queryByRole("button", { name: "더 보기" })).toBeNull();
  expect(screen.getByText("2개 더 불러왔어요")).toBeTruthy();
});

test("학년 칩으로 단원 카드를 거른다", async () => {
  render(<History />);
  await screen.findByText("단원 4개");
  const chips = screen.getByRole("group", { name: "학년" });
  fireEvent.click(within(chips).getByRole("button", { name: "중2" }));
  expect(await screen.findByText("단원 1개")).toBeTruthy();
  expect(document.querySelectorAll(".hv-card")).toHaveLength(1);
  fireEvent.click(within(chips).getByRole("button", { name: "중3" }));
  expect(await screen.findByText("중3 기록이 아직 없어요")).toBeTruthy();
  expect(document.querySelector(".hv-cards")).toBeNull();
  fireEvent.click(within(chips).getByRole("button", { name: "전체" }));
  expect(await screen.findByText("단원 4개")).toBeTruthy();
});

test("리포트에서 돌아오면 학년·펼친 카드·불러온 항목을 되살리고 연 항목으로 포커스한다", async () => {
  const scrolled = vi.fn();
  Element.prototype.scrollIntoView = scrolled;
  mocks.getHistory.mockResolvedValue({
    items: [
      item({ id: "d8" }),
      item({ id: "d3", unit_stage: "아직 이해 못 함" }),
    ],
    next_before: null,
  });
  const first = render(<History />);
  await screen.findByText("단원 4개");
  fireEvent.click(
    within(screen.getByRole("group", { name: "학년" })).getByRole("button", {
      name: "중1",
    }),
  );
  fireEvent.click(screen.getByRole("button", { name: /지난 시도 3개/ }));
  const row = await waitFor(() => {
    const node = screen
      .getAllByRole("link")
      .find((link) => link.getAttribute("href") === "/diagnoses/d3");
    if (!node) throw new Error("not yet");
    return node;
  });
  fireEvent.click(row);
  first.unmount();
  const saved = JSON.parse(sessionStorage.getItem(historyStorageKey)!);
  expect(saved).toMatchObject({ grade: "중1", open: [3], last: "d3" });
  render(<History />);
  await waitFor(() =>
    expect(document.activeElement?.getAttribute("href")).toBe("/diagnoses/d3"),
  );
  expect(scrolled).toHaveBeenCalled();
  expect(screen.getByText("단원 3개")).toBeTruthy();
  expect(
    screen
      .getByRole("button", { name: /지난 시도 3개 접기/ })
      .getAttribute("aria-expanded"),
  ).toBe("true");
  // Broken storage never breaks the page.
  cleanup();
  sessionStorage.setItem(historyStorageKey, "{broken");
  render(<History />);
  expect(await screen.findByText("단원 4개")).toBeTruthy();
});

test("빈 목록은 반가운 개념이와 단원 고르기로 안내한다", async () => {
  mocks.getHistoryUnits.mockResolvedValue([]);
  render(<History />);
  expect(await screen.findByText("아직 진단 기록이 없어요")).toBeTruthy();
  expect(document.querySelector(".mascot-waving")).toBeTruthy();
  expect(
    screen.getByRole("link", { name: /단원 고르기/ }).getAttribute("href"),
  ).toBe("/");
  expect(screen.queryByText(/교과서 기준이에요/)).toBeNull();
});

test("불러오기 실패는 생각하는 개념이와 할 일을 알리고 다시 시도한다", async () => {
  mocks.getHistoryUnits
    .mockRejectedValueOnce(new Error("offline"))
    .mockResolvedValueOnce(cards);
  render(<History />);
  await screen.findByText("지난 기록을 불러오지 못했어요");
  expect(screen.getAllByRole("alert")).toContain(
    document.querySelector(".hv-error"),
  );
  const alert = document.querySelector(".hv-error")!;
  expect(alert.getAttribute("role")).toBe("alert");
  expect(alert.querySelector(".mascot-thinking")).toBeTruthy();
  expect(alert.textContent).toContain("지난 기록을 불러오지 못했어요");
  expect(alert.textContent).toContain(
    "인터넷 연결을 확인하고 다시 시도해 주세요.",
  );
  fireEvent.click(screen.getByRole("button", { name: "다시 시도" }));
  expect(await screen.findByText("단원 4개")).toBeTruthy();
});

test.each([
  [401, "/login"],
  [403, "/signup/complete"],
])("인증 오류 %i 이동", async (status, path) => {
  mocks.getHistoryUnits.mockRejectedValue(new ApiError(status));
  render(<History />);
  await waitFor(() => expect(mocks.push).toHaveBeenCalledWith(path));
});

test("진단 화면은 공통 머리말에서 지난 기록으로 이동한다", () => {
  mocks.getDiagnosis.mockReturnValue(new Promise(() => {}));
  render(
    <>
      <HomeActions />
      <DiagnosisView id="1" />
    </>,
  );
  expect(
    screen.getAllByRole("link", { name: "지난 기록" })[0].getAttribute("href"),
  ).toBe("/history");
  expect(screen.getAllByRole("link", { name: "지난 기록" })).toHaveLength(2);
  expect(
    screen.getByRole("link", { name: "← 단원 선택으로" }).getAttribute("href"),
  ).toBe("/");
});

const report: Diagnosis = {
  id: "r1",
  status: "completed",
  abort_reason: null,
  started_at: at(11),
  stage1_submitted_at: at(11),
  unit: { ...letters, status: "full" },
  items: [],
};

test.each([
  [report, "중1 · 12월 31일 오전 11:29에 시작 · 완료"],
  [
    { ...report, status: "aborted", abort_reason: "stopped" },
    "중1 · 12월 31일 오전 11:29에 시작 · 완료 · 심화 일부만 풀었어요",
  ],
  [
    { ...report, status: "aborted", abort_reason: "expired" },
    "중1 · 12월 31일 오전 11:29에 시작 · 기간이 지나 끝났어요",
  ],
] as [Diagnosis, string][])(
  "다시 연 리포트는 맨 위에서 열리고 제목에 포커스하며 날짜와 끝난 방식을 보인다 (%#)",
  async (diagnosis, line) => {
    const scrollTo = vi.spyOn(window, "scrollTo").mockImplementation(() => {});
    mocks.getDiagnosis.mockResolvedValue(diagnosis);
    mocks.getReport.mockReturnValue(new Promise(() => {}));
    render(<DiagnosisView id="r1" />);
    const title = await screen.findByRole("heading", {
      level: 1,
      name: "3. 문자의 사용과 식",
    });
    expect(screen.getByText(line)).toBeTruthy();
    await waitFor(() => expect(document.activeElement).toBe(title));
    expect(scrollTo).toHaveBeenCalledWith(0, 0);
    expect(document.title).toBe("문자의 사용과 식 리포트 · 수학 개념 체커");
    cleanup();
    expect(document.title).not.toBe("문자의 사용과 식 리포트 · 수학 개념 체커");
    scrollTo.mockRestore();
  },
);
