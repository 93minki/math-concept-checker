import { afterEach, beforeEach, expect, test, vi } from "vitest";
import {
  cleanup,
  fireEvent,
  render,
  screen,
  within,
} from "@testing-library/react";
import Reports from "./reports";
import type { StudentReport } from "@/lib/reports-api";
import { seenStorageKey } from "@/lib/report-format";
const mock = vi.hoisted(() => ({ get: vi.fn(), router: { push: vi.fn() } }));
vi.mock("next/navigation", () => ({ useRouter: () => mock.router }));
vi.mock("@/lib/reports-api", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/reports-api")>()),
  getMyReports: mock.get,
}));
vi.mock("@/lib/supabase/client", () => ({ createClient: vi.fn() }));
beforeEach(() => {
  mock.get.mockReset();
  localStorage.clear();
  sessionStorage.clear();
});
afterEach(cleanup);

const now = Date.now();
const ago = (days: number) => new Date(now - days * 86_400_000).toISOString();
const row = (over: Partial<StudentReport>): StudentReport => ({
  id: "r",
  kind: "text",
  description: "",
  status: "received",
  created_at: ago(1),
  resolved_at: null,
  unit: { grade: "중1", number: 3, name: "문자의 사용과 식" },
  stage: 1,
  position: 2,
  diagnosis_item_id: 11,
  diagnosis: {
    id: "d1",
    status: "completed",
    finished: true,
    started_at: ago(2),
  },
  body_excerpt: "빨간 리본의 길이가 $x$ cm일 때…",
  ...over,
});

test("빈 신고 목록은 다음 행동을 보인다", async () => {
  mock.get.mockResolvedValue([]);
  render(<Reports />);
  expect(await screen.findByText("아직 신고한 문제가 없어요")).toBeTruthy();
  expect(
    screen.getByRole("link", { name: /단원 고르기/ }).getAttribute("href"),
  ).toBe("/");
});

test("불러오지 못하면 다시 시도할 수 있다", async () => {
  mock.get.mockRejectedValueOnce(new Error("network"));
  mock.get.mockResolvedValueOnce([]);
  render(<Reports />);
  const title = await screen.findByText("신고 목록을 불러오지 못했어요");
  const alert = title.closest<HTMLElement>('[role="alert"]')!;
  expect(alert.classList.contains("rv-error")).toBe(true);
  fireEvent.click(within(alert).getByRole("button", { name: "다시 시도" }));
  expect(await screen.findByText("아직 신고한 문제가 없어요")).toBeTruthy();
});

test("묶음·상태 문장·문제 링크·위치 표기를 보이고 글은 글로만 넣는다", async () => {
  mock.get.mockResolvedValue([
    row({ id: "w", status: "in_review", description: "<b>오류</b>" }),
    row({
      id: "f",
      status: "fixed",
      resolved_at: ago(1),
      stage: 2,
      position: 1,
      diagnosis_item_id: 12,
    }),
    row({
      id: "n",
      status: "no_issue",
      resolved_at: ago(20),
      diagnosis: {
        id: "d2",
        status: "stage1",
        finished: false,
        started_at: ago(30),
      },
      diagnosis_item_id: 30,
    }),
    row({
      id: "gone",
      status: "no_issue",
      resolved_at: ago(25),
      unit: null,
      stage: null,
      position: null,
      diagnosis: null,
      diagnosis_item_id: null,
    }),
  ]);
  const { container } = render(<Reports />);
  const waiting = await screen.findByRole("region", {
    name: "처리 기다리는 신고 1개",
  });
  const done = screen.getByRole("region", { name: "처리된 신고 3개" });
  expect(waiting.querySelectorAll(".rv-card")).toHaveLength(1);
  expect(done.querySelectorAll(".rv-card")).toHaveLength(3);
  // Re-critique F16: the summary is only the way to the new results.
  expect(container.querySelector(".rv-summary")!.textContent).toBe(
    "새 결과 1개 보기",
  );
  // F5: each status is explained once, above its group, not on the cards.
  expect(
    [...waiting.querySelectorAll(".rv-legend-item")].map((n) => n.textContent),
  ).toEqual(["처리 중문제를 확인하고 있어요."]);
  expect(
    [...done.querySelectorAll(".rv-legend-item")].map((n) => n.textContent),
  ).toEqual([
    "수정함문제를 고쳤어요. 고치기 전 문제는 더 이상 나오지 않아요. 지난 결과는 바뀌지 않아요.",
    "문제 없음확인했는데 문제에 오류가 없었어요.",
  ]);
  expect(container.querySelector(".rv-card .rv-legend-text")).toBeNull();
  // The description is text, never HTML.
  expect(screen.getByText("<b>오류</b>")).toBeTruthy();
  expect(container.querySelector("b")).toBeNull();
  expect(screen.getByText("문제를 확인하고 있어요.")).toBeTruthy();
  expect(
    screen.getByText(/고치기 전 문제는 더 이상 나오지 않아요/),
  ).toBeTruthy();
  expect(screen.getByText("심화 문제 1번")).toBeTruthy();
  const links = screen.getAllByRole("link");
  expect(links.map((link) => link.getAttribute("href"))).toEqual([
    "/diagnoses/d1?item=11",
    "/diagnoses/d1?item=12",
    "/diagnoses/d2?item=30",
  ]);
  // F12: the link's name starts with the status word and keeps formulas.
  expect(links[0].getAttribute("aria-label")).toBe(
    "처리 중, 중1 · 3. 문자의 사용과 식, 기본 문제 2번, 문제: 빨간 리본의 길이가 x cm일 때…",
  );
  expect(links[1].getAttribute("aria-label")).toMatch(/^수정함, 새 결과, /);
  // F9: "문제 없음" in a diagnosis still in progress has no 해설 to see.
  expect(links[2].textContent).not.toContain("문제와 해설 다시 보기");
  // A deleted diagnosis: no link, said in words.
  expect(screen.getByText("진단 기록이 없는 문제")).toBeTruthy();
  // Only the result within 7 days (no stored visit) is new.
  expect(document.querySelectorAll(".rv-new")).toHaveLength(1);
  // This visit is stored for the next one.
  expect(localStorage.getItem(seenStorageKey)).not.toBeNull();
});

test("새 결과는 이 기기에서 마지막으로 연 뒤 처리된 것만이다", async () => {
  localStorage.setItem(seenStorageKey, ago(3));
  mock.get.mockResolvedValue([
    row({ id: "a", status: "fixed", resolved_at: ago(1) }),
    row({ id: "b", status: "no_issue", resolved_at: ago(5) }),
  ]);
  render(<Reports />);
  await screen.findByRole("region", { name: "처리된 신고 2개" });
  expect(document.querySelectorAll(".rv-new")).toHaveLength(1);
});

test("처리된 신고는 처리 시각 최근 순이고 새 결과 보기는 첫 새 결과로 간다", async () => {
  localStorage.setItem(seenStorageKey, ago(3));
  mock.get.mockResolvedValue([
    // Reported first, handled last: still on top (re-critique F7).
    row({
      id: "old",
      status: "no_issue",
      created_at: ago(9),
      resolved_at: ago(4),
    }),
    row({
      id: "late",
      status: "fixed",
      created_at: ago(20),
      resolved_at: ago(1),
    }),
    row({
      id: "mid",
      status: "fixed",
      created_at: ago(5),
      resolved_at: ago(2),
    }),
  ]);
  render(<Reports />);
  const done = await screen.findByRole("region", { name: "처리된 신고 3개" });
  expect(
    [...done.querySelectorAll<HTMLElement>(".rv-card")].map(
      (card) => card.dataset.reportId,
    ),
  ).toEqual(["late", "mid", "old"]);
  fireEvent.click(screen.getByRole("button", { name: "새 결과 2개 보기" }));
  await vi.waitFor(() =>
    expect(
      document.activeElement?.closest<HTMLElement>(".rv-card")?.dataset
        .reportId,
    ).toBe("late"),
  );
});

test("처리된 신고는 처음 5개만 보이고 더 보기는 다음 카드로 포커스를 옮긴다", async () => {
  mock.get.mockResolvedValue(
    Array.from({ length: 7 }, (_, i) =>
      row({
        id: `d${i}`,
        status: "no_issue",
        resolved_at: ago(10 + i),
        diagnosis_item_id: 40 + i,
      }),
    ),
  );
  render(<Reports />);
  const done = await screen.findByRole("region", { name: "처리된 신고 7개" });
  expect(done.querySelectorAll(".rv-card")).toHaveLength(5);
  fireEvent.click(
    within(done).getByRole("button", { name: "처리된 신고 2개 더 보기" }),
  );
  expect(done.querySelectorAll(".rv-card")).toHaveLength(7);
  expect(within(done).queryByRole("button", { name: /더 보기$/ })).toBeNull();
  await vi.waitFor(() =>
    expect(
      document.activeElement?.closest<HTMLElement>(".rv-card")?.dataset
        .reportId,
    ).toBe("d5"),
  );
  expect(
    screen
      .getAllByRole("status")
      .some((node) => node.textContent === "처리된 신고 2개를 더 보여요"),
  ).toBe(true);
});

test("결과 없이 멈춘 진단의 신고는 링크가 아니고 그 까닭을 말한다", async () => {
  mock.get.mockResolvedValue([
    row({
      id: "stop",
      diagnosis: {
        id: "d9",
        status: "aborted",
        finished: false,
        started_at: ago(4),
      },
    }),
    row({
      id: "half",
      status: "no_issue",
      resolved_at: ago(2),
      diagnosis: {
        id: "d8",
        status: "aborted",
        finished: true,
        started_at: ago(4),
      },
    }),
  ]);
  render(<Reports />);
  const stopped = await screen.findByText(
    "중단된 진단이라 문제를 다시 볼 수 없어요",
  );
  const card = stopped.closest<HTMLElement>(".rv-card")!;
  expect(card.querySelector("a")).toBeNull();
  expect(card.querySelector(".rv-chev")).toBeNull();
  // Stopped in stage 2 has a report: its question opens in 문제별 결과,
  // and "문제 없음" there says what to do next (F9).
  const link = screen.getByRole("link");
  expect(link.getAttribute("href")).toBe("/diagnoses/d8?item=11");
  expect(link.textContent).toContain("문제와 해설 다시 보기");
  expect(link.getAttribute("aria-label")).toMatch(/문제와 해설 다시 보기$/);
});

test("문제를 열었다 돌아오면 펼친 상태와 그 카드로 포커스가 돌아온다", async () => {
  const rows = [
    row({ id: "a", description: "가".repeat(120) }),
    row({ id: "b", diagnosis_item_id: 12 }),
  ];
  mock.get.mockResolvedValue(rows);
  const first = render(<Reports />);
  fireEvent.click(await screen.findByRole("button", { name: "더 보기" }));
  const target = screen
    .getAllByRole("link")
    .find((link) => link.getAttribute("href") === "/diagnoses/d1?item=12")!;
  fireEvent.click(target);
  first.unmount();

  render(<Reports />);
  await vi.waitFor(() =>
    expect(
      document.activeElement?.closest<HTMLElement>(".rv-card")?.dataset
        .reportId,
    ).toBe("b"),
  );
  expect(screen.getByRole("button", { name: "접기" })).toBeTruthy();
  expect(
    document.querySelector<HTMLElement>('.rv-card[data-report-id="b"]')!.dataset
      .returned,
  ).toBeDefined();
});

test("저장소를 쓸 수 없어도 목록은 보인다", async () => {
  const getItem = vi
    .spyOn(Storage.prototype, "getItem")
    .mockImplementation(() => {
      throw new Error("blocked");
    });
  const setItem = vi
    .spyOn(Storage.prototype, "setItem")
    .mockImplementation(() => {
      throw new Error("blocked");
    });
  mock.get.mockResolvedValue([row({ id: "a" })]);
  render(<Reports />);
  expect(
    await screen.findByRole("region", { name: "처리 기다리는 신고 1개" }),
  ).toBeTruthy();
  getItem.mockRestore();
  setItem.mockRestore();
});

test("긴 설명은 링크 밖의 더 보기로 펼친다", async () => {
  mock.get.mockResolvedValue([row({ description: "가".repeat(120) })]);
  render(<Reports />);
  const more = await screen.findByRole("button", { name: "더 보기" });
  expect(more.closest("a")).toBeNull();
  const text = document.getElementById(more.getAttribute("aria-controls")!)!;
  expect(text.dataset.clamped).toBe("true");
  fireEvent.click(more);
  expect(more.getAttribute("aria-expanded")).toBe("true");
  expect(more.textContent).toContain("접기");
  expect(text.dataset.clamped).toBeUndefined();
});

test("내가 쓴 신고 내역은 제목·시각이 한 줄, 유형 태그, 설명이 따로다", async () => {
  // User 2026-12-31: "내가 쓴 신고 내역", the time top right, the kind as a
  // tag and my words on their own.
  mock.get.mockResolvedValue([
    row({ id: "a", kind: "other", description: "내가 틀렸을리가 없음" }),
    row({ id: "b", kind: "out_of_curriculum", description: "" }),
  ]);
  const { container } = render(<Reports />);
  await screen.findAllByText("내가 쓴 신고 내역");
  const [first, second] = container.querySelectorAll(".rv-foot");
  const head = first.querySelector(".rv-foot-head")!;
  expect(head.querySelector(".rv-foot-title")?.textContent).toBe(
    "내가 쓴 신고 내역",
  );
  expect(head.querySelector(".rv-dates")?.textContent).toContain("신고");
  expect(first.querySelector(".rv-kind-tag")?.textContent).toBe("기타");
  const words = first.querySelector(".rv-desc p")!;
  expect(words.textContent).toContain("내가 틀렸을리가 없음");
  expect(words.querySelector(".rv-kind-tag")).toBeNull();
  // No words, no empty line.
  expect(second.querySelector(".rv-kind-tag")?.textContent).toBe(
    "배우지 않은 내용",
  );
  expect(second.querySelector(".rv-desc")).toBeNull();
});
