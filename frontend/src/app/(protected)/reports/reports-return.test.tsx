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
import type { Diagnosis } from "@/lib/diagnosis-api";
import {
  markOpenedFromHistory,
  markOpenedFromReports,
} from "@/lib/history-return";
import { seenStorageKey, setMenuFresh, writeSeenAt } from "@/lib/report-format";
import type { StudentReport } from "@/lib/reports-api";
import HomeActions, { PhoneTabs } from "../home-actions";
import DiagnosisView from "../diagnoses/[id]/diagnosis-view";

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

// Plan #60 re-critique F2 (a question opened from "내 신고" belongs there)
// and F7 (the menu's dot for a new result).
const mocks = vi.hoisted(() => ({
  getDiagnosis: vi.fn(),
  getQuota: vi.fn(),
  getReport: vi.fn(),
  getMyReports: vi.fn(),
  push: vi.fn(),
  back: vi.fn(),
  path: { current: "/diagnoses/r1" },
}));
vi.mock("next/navigation", () => {
  const router = { push: mocks.push, back: mocks.back, refresh: vi.fn() };
  return {
    useRouter: () => router,
    usePathname: () => mocks.path.current,
  };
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
  getDiagnosis: mocks.getDiagnosis,
  getQuota: mocks.getQuota,
  getReport: mocks.getReport,
}));
vi.mock("@/lib/reports-api", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/reports-api")>()),
  getMyReports: mocks.getMyReports,
}));

beforeEach(() => {
  mocks.getDiagnosis.mockReset();
  mocks.getMyReports.mockReset();
  mocks.getMyReports.mockResolvedValue([]);
  mocks.getQuota.mockReturnValue(new Promise(() => {}));
  mocks.getReport.mockReturnValue(new Promise(() => {}));
  mocks.back.mockReset();
  mocks.path.current = "/diagnoses/r1";
  localStorage.clear();
  setMenuFresh(false);
  vi.spyOn(window, "scrollTo").mockImplementation(() => {});
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

const report: Diagnosis = {
  id: "r1",
  status: "completed",
  abort_reason: null,
  started_at: "2026-12-31T02:29:00Z",
  stage1_submitted_at: "2026-12-31T02:40:00Z",
  unit: {
    id: 3,
    grade: "중1",
    number: 3,
    name: "문자의 사용과 식",
    publisher: "동아출판",
    status: "full",
  },
  items: [],
};
const current = (name: RegExp) =>
  within(document.querySelector(".study-sidebar") as HTMLElement)
    .getByRole("link", { name })
    .getAttribute("aria-current");
const tab = (name: RegExp) =>
  within(document.querySelector(".phone-tabbar") as HTMLElement)
    .getByRole("link", { name })
    .getAttribute("aria-current");

test("내 신고에서 연 진단은 ← 내 신고로 돌아가고 메뉴도 내 신고다", async () => {
  mocks.getDiagnosis.mockResolvedValue(report);
  markOpenedFromReports("r1");
  render(
    <>
      <HomeActions />
      <PhoneTabs />
      <DiagnosisView id="r1" />
    </>,
  );
  const back = backLink("내 신고");
  expect(back.getAttribute("href")).toBe("/reports");
  await screen.findByRole("heading", { level: 1, name: "3. 문자의 사용과 식" });
  expect(queryBackLink("지난 기록")).toBeNull();
  expect(current(/^내 신고/)).toBe("page");
  expect(current(/^지난 기록/)).toBeNull();
  expect(tab(/^내 신고/)).toBe("page");
  expect(tab(/^지난 기록/)).toBeNull();
  // Back in the browser history, so the list comes back as it was.
  Object.defineProperty(window.history, "length", {
    configurable: true,
    value: 3,
  });
  fireEvent.click(back);
  expect(mocks.back).toHaveBeenCalledTimes(1);
});

test("새로고침 뒤나 지난 기록에서 열면 원래 규칙이다", async () => {
  mocks.getDiagnosis.mockResolvedValue(report);
  // The last list a question was opened from wins; a reload forgets both.
  markOpenedFromReports("r1");
  markOpenedFromHistory("r1");
  render(
    <>
      <HomeActions />
      <PhoneTabs />
      <DiagnosisView id="r1" />
    </>,
  );
  await screen.findByRole("heading", { level: 1, name: "3. 문자의 사용과 식" });
  expect(backLink("지난 기록")).toBeTruthy();
  expect(queryBackLink("내 신고")).toBeNull();
  expect(current(/^지난 기록/)).toBe("page");
  expect(current(/^내 신고/)).toBeNull();
});

const handled = (resolved: string): StudentReport => ({
  id: "x",
  kind: "text",
  description: "",
  status: "no_issue",
  created_at: "2026-12-01T00:00:00Z",
  resolved_at: resolved,
  unit: null,
  stage: null,
  position: null,
  diagnosis_item_id: null,
  diagnosis: null,
  body_excerpt: null,
});

test("새 결과가 있으면 메뉴의 내 신고에 점과 화면 읽기 글이 붙고, 내 신고를 열면 사라진다", async () => {
  mocks.path.current = "/";
  localStorage.setItem(seenStorageKey, "2026-12-30T00:00:00Z");
  mocks.getMyReports.mockResolvedValue([handled("2026-12-31T01:00:00Z")]);
  render(
    <>
      <HomeActions />
      <PhoneTabs />
    </>,
  );
  await waitFor(() =>
    expect(document.querySelectorAll(".nav-new-dot")).toHaveLength(2),
  );
  expect(current(/^내 신고, 새 결과 있음$/)).toBeNull();
  expect(tab(/^내 신고, 새 결과 있음$/)).toBeNull();
  // The same rule as the list: one read for the whole layout.
  expect(mocks.getMyReports).toHaveBeenCalledTimes(1);
  act(() => writeSeenAt("2026-12-31T02:00:00Z"));
  expect(document.querySelectorAll(".nav-new-dot")).toHaveLength(0);
});

test("마지막으로 본 뒤 처리된 것이 없으면 점이 없다", async () => {
  mocks.path.current = "/";
  localStorage.setItem(seenStorageKey, "2026-12-31T02:00:00Z");
  mocks.getMyReports.mockResolvedValue([handled("2026-12-31T01:00:00Z")]);
  render(
    <>
      <HomeActions />
      <PhoneTabs />
    </>,
  );
  await waitFor(() => expect(mocks.getMyReports).toHaveBeenCalledTimes(1));
  expect(document.querySelectorAll(".nav-new-dot")).toHaveLength(0);
  expect(current(/^내 신고$/)).toBeNull();
});

test("내 신고 화면에서는 메뉴가 목록을 따로 읽지 않는다", async () => {
  mocks.path.current = "/reports";
  render(
    <>
      <HomeActions />
      <PhoneTabs />
    </>,
  );
  await act(() => Promise.resolve());
  expect(mocks.getMyReports).not.toHaveBeenCalled();
  expect(current(/^내 신고$/)).toBe("page");
});
