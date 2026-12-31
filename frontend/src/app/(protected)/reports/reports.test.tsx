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
    name: "처리 기다리는 신고",
  });
  const done = screen.getByRole("region", { name: "처리된 신고" });
  expect(within(waiting).getAllByRole("listitem")).toHaveLength(1);
  expect(within(done).getAllByRole("listitem")).toHaveLength(3);
  expect(container.querySelector(".rv-summary")!.textContent).toBe(
    "처리 기다리는 신고 1개·처리된 신고 3개·새 결과 1개",
  );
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
  await screen.findByRole("region", { name: "처리된 신고" });
  expect(document.querySelectorAll(".rv-new")).toHaveLength(1);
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
