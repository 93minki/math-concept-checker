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
import HomeActions, { PhoneTabs } from "../home-actions";
import DiagnosisView from "../diagnoses/[id]/diagnosis-view";
import History, { historyStorageKey, returnedMs } from "./history";
import { markOpenedFromHistory } from "@/lib/history-return";

/** The page's own back link (a drawn arrow + the place, plan #64 F27). */
const queryBackLink = (name: string) =>
  [...document.querySelectorAll<HTMLAnchorElement>("a.sv-back")].find(
    (link) => link.textContent === name,
  ) ?? null;
const backLink = (name: string) => {
  const link = queryBackLink(name);
  if (!link) throw new Error(`뒤로 가기 링크 "${name}"가 없어요`);
  return link;
};

const mocks = vi.hoisted(() => ({
  getHistory: vi.fn(),
  getHistoryUnits: vi.fn(),
  getDiagnosis: vi.fn(),
  getQuota: vi.fn(),
  getReport: vi.fn(),
  push: vi.fn(),
  back: vi.fn(),
}));
vi.mock("next/navigation", () => {
  const router = { push: mocks.push, back: mocks.back, refresh: vi.fn() };
  return { useRouter: () => router, usePathname: () => "/diagnoses/1" };
});
vi.mock("@/lib/supabase/client", () => ({
  createClient: () => ({
    auth: {
      getSession: async () => ({ data: { session: null } }),
      onAuthStateChange: () => ({
        data: { subscription: { unsubscribe: () => {} } },
      }),
    },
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
  latest_at: latest.completed_at ?? latest.started_at,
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
  // A finished try shows when it ended, one in progress when it started
  // (re-critique F3).
  expect(link("deep").textContent).toBe(
    "중1 · 3. 문자의 사용과 식깊이 이해 · 12월 31일 오후 12:29 끝냄",
  );
  expect(link("basic").textContent).toContain("기본 이해 · 12월 31일");
  expect(link("not").textContent).toContain("아직 이해 못 함 ·");
  // Opening it makes the report, so it is "not yet" (re-critique F2).
  expect(link("none").textContent).toContain(
    "완료 · 리포트 아직 없음 · 12월 31일 오후 12:29 끝냄",
  );
  expect(link("none").textContent).toContain("열면 리포트를 만들어요");
  expect(link("run").textContent).toContain(
    "진행 중 · 12월 31일 오전 11:29 시작",
  );
  // Every row that opens something shows the same arrow, in progress too
  // (user 2026-12-31: a missing arrow read as "can't press").
  expect(link("run").querySelector(".hv-chev")).toBeTruthy();
  expect(link("deep").querySelector(".hv-chev")).toBeTruthy();
  // "·" is bound to the date, so no line ends on it (re-critique F10).
  expect(link("deep").querySelector(".nw > .sep")).toBeTruthy();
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
    at(12),
  );
  // Last year's dates keep their year.
  cleanup();
  mocks.getHistoryUnits.mockResolvedValue([
    summary(
      item({
        id: "old",
        started_at: "2025-12-31T02:29:00Z",
        completed_at: "2025-12-31T03:29:00Z",
      }),
    ),
  ]);
  render(<History />);
  // The first word is held to the "·" in its own span, so match the
  // <time> as a whole.
  const old = await screen.findByText(
    (_, node) =>
      node?.tagName === "TIME" && node.textContent === "2025년 12월 31일 끝냄",
  );
  expect(old).toBeTruthy();
});

test("결과 없는 시도만 있는 단원은 목록 끝 한 줄로 모이고 링크가 아니다", async () => {
  mocks.getHistoryUnits.mockResolvedValue([
    // The API puts them last; the page keeps them last even if not.
    cards[3],
    cards[0],
    cards[1],
    cards[2],
  ]);
  render(<History />);
  await screen.findByText("단원 4개");
  const heads = [...document.querySelectorAll(".hv-cards > .hv-card")].map(
    (node) => node.getAttribute("data-unit-id"),
  );
  expect(heads).toEqual(["13", "3", "4"]);
  const toggle = screen.getByRole("button", {
    name: /^결과 없이 멈춘 단원 1개/,
  });
  // After the list, folded.
  expect(
    document.querySelector(".hv-cards")!.compareDocumentPosition(toggle) &
      Node.DOCUMENT_POSITION_FOLLOWING,
  ).toBeTruthy();
  expect(toggle.textContent).toContain("기본 문제를 제출하기 전에 멈췄어요");
  const region = document.getElementById(
    toggle.getAttribute("aria-controls")!,
  )!;
  expect(region.hidden).toBe(true);
  fireEvent.click(toggle);
  expect(toggle.getAttribute("aria-expanded")).toBe("true");
  expect(region.hidden).toBe(false);
  expect(region.textContent).toContain("중1 · 5. 기본 도형과 작도");
  expect(region.textContent).toContain("결과 없는 시도 1개 · 12월 20일");
  expect(region.querySelector("a, button")).toBeNull();
  // Not faded: no disabled look (contrast in e2e).
  expect(region.querySelector("[aria-disabled], .is-disabled")).toBeNull();
  expect(
    JSON.parse(sessionStorage.getItem(historyStorageKey)!).stoppedOpen,
  ).toBe(true);
});

test("지난 시도를 펼치면 결과 있는 기록만 불러와 날짜별로 보이고 첫 항목으로 포커스하고 알린다", async () => {
  mocks.getHistory.mockResolvedValueOnce({
    items: [
      item({ id: "d8" }),
      item({
        id: "d3",
        unit_stage: "아직 이해 못 함",
        started_at: at(17, 26),
        completed_at: at(18, 26),
      }),
    ],
    next_before: null,
  });
  render(<History />);
  await screen.findByText("단원 4개");
  const toggle = screen.getByRole("button", { name: /^지난 시도 3개/ });
  expect(toggle.getAttribute("aria-expanded")).toBe("false");
  // The stage change in words, the head's result marked "(지금)"
  // (re-critique F4); the points beside the words are decoration.
  expect(toggle.textContent).toContain(
    "단계 변화 아직 이해 못 함 → 기본 이해(지금)",
  );
  const points = toggle.querySelectorAll(".hv-step .path-dot");
  expect(points).toHaveLength(2);
  for (const point of points)
    expect(point.getAttribute("aria-hidden")).toBe("true");
  fireEvent.click(toggle);
  expect(toggle.getAttribute("aria-expanded")).toBe("true");
  expect(toggle.textContent).toContain("지난 시도 3개 접기");
  await waitFor(() =>
    expect(document.activeElement?.getAttribute("href")).toBe("/diagnoses/d3"),
  );
  // The server leaves out the no-result tries; one more for the head.
  expect(mocks.getHistory).toHaveBeenCalledTimes(1);
  expect(mocks.getHistory).toHaveBeenCalledWith(11, undefined, 3, true);
  const region = document.getElementById(
    toggle.getAttribute("aria-controls")!,
  )!;
  expect(within(region).getAllByRole("link")).toHaveLength(1);
  // A date heading per day (re-critique F8).
  expect(
    [...region.querySelectorAll(".hv-day")].map((node) => node.textContent),
  ).toEqual(["12월 26일"]);
  expect(within(region).getByRole("list", { name: "12월 26일" })).toBeTruthy();
  expect(region.textContent).toContain("아직 이해 못 함 · 오후 6:29 끝냄");
  expect(region.textContent).toContain("결과 없는 시도 2개");
  expect(region.textContent).toContain("기본 문제를 제출하기 전에 멈췄어요");
  expect(region.textContent).toContain("12월 30일 ~ 12월 31일");
  expect(screen.getByText("지난 시도 1개를 불러왔어요")).toBeTruthy();
  // All earlier results are loaded, so there is no "더 보기".
  expect(within(region).queryByRole("button", { name: "더 보기" })).toBeNull();
  fireEvent.click(toggle);
  expect(region.hidden).toBe(true);
});

const rows = (from: number, to: number) =>
  Array.from({ length: to - from + 1 }, (_, index) =>
    item({ id: `e${from + index}` }),
  );

test("더 보기는 10개씩 늘고 버튼만 불러오는 중이 되며 새 첫 항목으로 포커스하고 실패하면 다시 시도로 간다", async () => {
  const many = summary(item({ id: "h" }), { attempt_count: 25 });
  mocks.getHistoryUnits.mockResolvedValue([many]);
  let resolveMore: (value: unknown) => void = () => {};
  mocks.getHistory
    .mockResolvedValueOnce({
      items: [item({ id: "h" }), ...rows(1, 10)],
      next_before: "c1",
    })
    .mockReturnValueOnce(new Promise((resolve) => (resolveMore = resolve)))
    .mockRejectedValueOnce(new Error("server"))
    .mockResolvedValueOnce({ items: rows(21, 24), next_before: null });
  render(<History />);
  const toggle = await screen.findByRole("button", { name: /지난 시도 24개/ });
  fireEvent.click(toggle);
  const region = document.getElementById(
    toggle.getAttribute("aria-controls")!,
  )!;
  const more = await screen.findByRole("button", { name: "더 보기" });
  expect(within(region).getAllByRole("link")).toHaveLength(10);
  fireEvent.click(more);
  // Only the button shows loading, not the big 개념이 screen (F16).
  await waitFor(() => expect(more.getAttribute("aria-busy")).toBe("true"));
  expect(document.querySelector(".status-screen")).toBeNull();
  await act(async () =>
    resolveMore({ items: rows(11, 20), next_before: "c2" }),
  );
  await waitFor(() =>
    expect(document.activeElement?.getAttribute("href")).toBe("/diagnoses/e11"),
  );
  expect(within(region).getAllByRole("link")).toHaveLength(20);
  expect(screen.getByText("10개 더 불러왔어요")).toBeTruthy();
  expect(mocks.getHistory).toHaveBeenLastCalledWith(10, "c1", 3, true);
  fireEvent.click(screen.getByRole("button", { name: "더 보기" }));
  const retry = await screen.findByRole("button", { name: "다시 시도" });
  await waitFor(() => expect(document.activeElement).toBe(retry));
  // Online: not the connection, so "잠시 뒤" (re-critique F11).
  expect(
    screen.getByText(
      "지난 시도를 불러오지 못했어요. 잠시 뒤 다시 시도해 주세요.",
    ),
  ).toBeTruthy();
  fireEvent.click(retry);
  await waitFor(() =>
    expect(document.activeElement?.getAttribute("href")).toBe("/diagnoses/e21"),
  );
  expect(mocks.getHistory).toHaveBeenLastCalledWith(10, "c2", 3, true);
  expect(within(region).getAllByRole("link")).toHaveLength(24);
  expect(screen.queryByRole("button", { name: "더 보기" })).toBeNull();
  expect(screen.getByText("4개 더 불러왔어요")).toBeTruthy();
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

test("학년 칩은 Tab 하나로 들어가 화살표·Home·End로 옮겨 다닌다", async () => {
  render(<History />);
  await screen.findByText("단원 4개");
  const chips = screen.getByRole("group", { name: "학년" });
  const chip = (name: string) => within(chips).getByRole("button", { name });
  const stops = () =>
    within(chips)
      .getAllByRole("button")
      .filter((node) => node.tabIndex === 0);
  // One Tab stop: the chosen chip.
  expect(stops()).toEqual([chip("전체")]);
  chip("전체").focus();
  fireEvent.keyDown(chip("전체"), { key: "ArrowRight" });
  expect(document.activeElement).toBe(chip("중1"));
  expect(stops()).toEqual([chip("중1")]);
  fireEvent.keyDown(chip("중1"), { key: "End" });
  expect(document.activeElement).toBe(chip("중3"));
  fireEvent.keyDown(chip("중3"), { key: "ArrowRight" });
  expect(document.activeElement).toBe(chip("전체"));
  fireEvent.keyDown(chip("전체"), { key: "ArrowLeft" });
  expect(document.activeElement).toBe(chip("중3"));
  fireEvent.keyDown(chip("중3"), { key: "Home" });
  expect(document.activeElement).toBe(chip("전체"));
  // Moving focus does not choose; pressing does.
  expect(screen.getByText("단원 4개")).toBeTruthy();
  fireEvent.keyDown(chip("전체"), { key: "ArrowRight" });
  fireEvent.keyDown(chip("중1"), { key: "ArrowRight" });
  fireEvent.click(chip("중2"));
  expect(await screen.findByText("단원 1개")).toBeTruthy();
  expect(stops()).toEqual([chip("중2")]);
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
  // Re-critique F9: the row is tinted for a moment, then not.
  const back = document.activeElement!;
  expect(back.getAttribute("data-returned")).toBe("fade");
  await act(
    () => new Promise((resolve) => setTimeout(resolve, returnedMs + 100)),
  );
  expect(back.hasAttribute("data-returned")).toBe(false);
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
  // Online: a server failure, so "잠시 뒤" (re-critique F11).
  expect(alert.textContent).toContain("잠시 뒤 다시 시도해 주세요.");
  expect(alert.textContent).not.toContain("인터넷 연결");
  fireEvent.click(screen.getByRole("button", { name: "다시 시도" }));
  expect(await screen.findByText("단원 4개")).toBeTruthy();
});

test("오프라인이면 인터넷 연결을 확인하라고 한다", async () => {
  const online = vi.spyOn(navigator, "onLine", "get").mockReturnValue(false);
  mocks.getHistoryUnits.mockRejectedValueOnce(new TypeError("fetch"));
  render(<History />);
  await screen.findByText("지난 기록을 불러오지 못했어요");
  expect(document.querySelector(".hv-error")!.textContent).toContain(
    "인터넷 연결을 확인하고 다시 시도해 주세요.",
  );
  online.mockRestore();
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
      <PhoneTabs />
      <DiagnosisView id="1" />
    </>,
  );
  expect(
    screen.getAllByRole("link", { name: "지난 기록" })[0].getAttribute("href"),
  ).toBe("/history");
  expect(screen.getAllByRole("link", { name: "지난 기록" })).toHaveLength(2);
  // Report F24 (plan #66): not known yet where it came from, so the way
  // back keeps its row and says nothing until the diagnosis arrives.
  expect(screen.queryByRole("link", { name: "단원 선택으로" })).toBeNull();
  expect(document.querySelector(".sv-back-pending")).toBeTruthy();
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
  [report, "중1 · 3단원 · 12월 31일 오전 11:29에 시작 · 완료"],
  [
    { ...report, status: "aborted", abort_reason: "stopped" },
    "중1 · 3단원 · 12월 31일 오전 11:29에 시작 · 완료 · 심화 일부만 풀었어요",
  ],
  [
    { ...report, status: "aborted", abort_reason: "expired" },
    "중1 · 3단원 · 12월 31일 오전 11:29에 시작 · 기간이 지나 끝났어요",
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
      name: "이해도 리포트",
    });
    // Re-critique F18: the line's end is one group (spans inside).
    expect(document.querySelector(".rp-name p")?.textContent).toBe(line);
    await waitFor(() => expect(document.activeElement).toBe(title));
    expect(scrollTo).toHaveBeenCalledWith(0, 0);
    expect(document.title).toBe("문자의 사용과 식 리포트 · 수학 개념 체커");
    // Re-critique F5: a finished one links back to the history list.
    expect(backLink("지난 기록").getAttribute("href")).toBe("/history");
    expect(screen.queryByRole("link", { name: "단원 선택으로" })).toBeNull();
    cleanup();
    expect(document.title).not.toBe("문자의 사용과 식 리포트 · 수학 개념 체커");
    scrollTo.mockRestore();
  },
);

test("진단 화면을 불러오는 동안에도 맨 위에서 시작한다", () => {
  const scrollTo = vi.spyOn(window, "scrollTo").mockImplementation(() => {});
  mocks.getDiagnosis.mockReturnValue(new Promise(() => {}));
  render(<DiagnosisView id="loading" />);
  // Re-critique F14: before the diagnosis arrives.
  expect(screen.getByText("진단을 불러오고 있어요.")).toBeTruthy();
  expect(scrollTo).toHaveBeenCalledWith(0, 0);
  scrollTo.mockRestore();
});

const current = (name: string) =>
  within(document.querySelector(".study-sidebar") as HTMLElement)
    .getByRole("link", { name })
    .getAttribute("aria-current");
const tab = (name: string) =>
  within(document.querySelector(".phone-tabbar") as HTMLElement)
    .getByRole("link", { name })
    .getAttribute("aria-current");

test("끝난 진단은 메뉴에서 지난 기록이 현재 구역이고 지난 기록에서 왔으면 뒤로 간다", async () => {
  const scrollTo = vi.spyOn(window, "scrollTo").mockImplementation(() => {});
  mocks.getDiagnosis.mockResolvedValue(report);
  mocks.getReport.mockReturnValue(new Promise(() => {}));
  markOpenedFromHistory("r1");
  render(
    <>
      <HomeActions />
      <PhoneTabs />
      <DiagnosisView id="r1" />
    </>,
  );
  // Opened from the list: "← 지난 기록" even while loading.
  const back = backLink("지난 기록");
  await screen.findByRole("heading", { level: 1, name: "이해도 리포트" });
  expect(current("지난 기록")).toBe("page");
  expect(current("학습하기")).toBeNull();
  expect(tab("지난 기록")).toBe("page");
  expect(tab("학습하기")).toBeNull();
  // Back in the browser history, so the list comes back as it was.
  Object.defineProperty(window.history, "length", {
    configurable: true,
    value: 3,
  });
  fireEvent.click(backLink("지난 기록"));
  expect(mocks.back).toHaveBeenCalledTimes(1);
  expect(back.getAttribute("href")).toBe("/history");
  cleanup();
  // Leaving clears the place.
  render(
    <>
      <HomeActions />
      <PhoneTabs />
    </>,
  );
  expect(current("지난 기록")).toBeNull();
  scrollTo.mockRestore();
});

test("진행 중 진단은 학습하기가 현재 구역이고 탭 제목에 단원 이름을 둔다", async () => {
  const scrollTo = vi.spyOn(window, "scrollTo").mockImplementation(() => {});
  mocks.getDiagnosis.mockResolvedValue({
    ...report,
    id: "p1",
    status: "stage1",
    stage1_submitted_at: null,
    items: [
      {
        id: 1,
        stage: 1,
        position: 1,
        question_type: "multiple_choice",
        body: "문제",
        figure: null,
        choices: [{ no: 1, text: "가", figure: null }],
        answer: null,
      },
    ],
  } satisfies Diagnosis);
  render(
    <>
      <HomeActions />
      <PhoneTabs />
      <DiagnosisView id="p1" />
    </>,
  );
  await waitFor(() =>
    expect(document.title).toBe("문자의 사용과 식 · 수학 개념 체커"),
  );
  expect(current("학습하기")).toBe("page");
  expect(current("지난 기록")).toBeNull();
  expect(tab("학습하기")).toBe("page");
  // The solve screen keeps its own link.
  expect(
    screen.getByRole("link", { name: "단원 선택으로" }).getAttribute("href"),
  ).toBe("/");
  cleanup();
  expect(document.title).not.toBe("문자의 사용과 식 · 수학 개념 체커");
  scrollTo.mockRestore();
});

test("단계 변화는 같은 단계를 한 번으로 줄이고, 모두 같으면 한 줄로 말한다", async () => {
  const { StageChange } = await import("./history-view");
  const same = render(
    <StageChange
      card={summary(item({ id: "s1", unit_stage: "아직 이해 못 함" }), {
        stage_trail: ["아직 이해 못 함", "아직 이해 못 함", "아직 이해 못 함"],
      })}
    />,
  );
  // user 2026-12-31: "아직 이해 못 함 → 아직 이해 못 함 → …" said nothing.
  // The head is finished here, so the count includes it ("이번까지").
  expect(same.container.textContent).toBe("이번까지 3번 모두 아직 이해 못 함");
  same.unmount();
  const running = render(
    <StageChange
      card={summary(item({ id: "s4", status: "stage1", unit_stage: null }), {
        stage_trail: ["아직 이해 못 함", "아직 이해 못 함"],
      })}
    />,
  );
  expect(running.container.textContent).toBe("최근 2번 모두 아직 이해 못 함");
  running.unmount();
  const mixed = render(
    <StageChange
      card={summary(item({ id: "s2", unit_stage: "기본 이해" }), {
        stage_trail: [null, "아직 이해 못 함", "아직 이해 못 함", "기본 이해"],
      })}
    />,
  );
  // A result without a stage ("완료") is not a step.
  expect(mixed.container.textContent).toBe(
    "단계 변화 아직 이해 못 함 → 기본 이해(지금)",
  );
  mixed.unmount();
  const one = render(
    <StageChange
      card={summary(item({ id: "s3" }), { stage_trail: [null, "기본 이해"] })}
    />,
  );
  expect(one.container.textContent).toBe("");
});
