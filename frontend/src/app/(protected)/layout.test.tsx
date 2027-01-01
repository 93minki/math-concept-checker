import {
  cleanup,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import ProtectedLayout from "./layout";

const mockPath = vi.hoisted(() => ({ value: "/" }));
const nav = vi.hoisted(() => ({
  replace: vi.fn(),
  push: vi.fn(),
  refresh: vi.fn(),
}));
const getMyRole = vi.hoisted(() => vi.fn());
vi.mock("next/navigation", () => ({
  usePathname: () => mockPath.value,
  useRouter: () => nav,
  redirect: vi.fn(),
}));
vi.mock("@/lib/reports-api", () => ({
  getMyRole: () => getMyRole(),
  getMyReports: async () => [],
}));
vi.mock("@/lib/supabase/server", () => ({
  createClient: async () => ({
    auth: { getClaims: async () => ({ data: { claims: { sub: "user" } } }) },
    from: () => ({
      select: () => ({
        eq: () => ({
          maybeSingle: async () => ({
            data: { signup_status: "completed" },
            error: null,
          }),
        }),
      }),
    }),
  }),
}));
vi.mock("@/lib/supabase/client", () => ({ createClient: vi.fn() }));
beforeEach(() => {
  nav.replace.mockReset();
  getMyRole.mockReset();
  getMyRole.mockResolvedValue({ admin: false });
});
afterEach(cleanup);
test.each(["지난 기록 화면", "진단 화면"])(
  "%s 보호 레이아웃에 메뉴가 표시된다",
  async (page) => {
    mockPath.value = page === "지난 기록 화면" ? "/history" : "/";
    const { container } = render(
      await ProtectedLayout({ children: <main>{page}</main> }),
    );
    expect(await screen.findByRole("main")).toHaveProperty("textContent", page);
    expect(nav.replace).not.toHaveBeenCalled();
    const sidebar = within(
      container.querySelector(".study-sidebar") as HTMLElement,
    );
    expect(
      sidebar
        .getByRole("link", { name: "수학 개념 체커" })
        .getAttribute("href"),
    ).toBe("/");
    expect(
      sidebar
        .getByRole("link", { name: "학습하기" })
        .getAttribute("aria-current"),
    ).toBe(mockPath.value === "/" ? "page" : null);
    expect(
      sidebar
        .getByRole("link", { name: "지난 기록" })
        .getAttribute("aria-current"),
    ).toBe(mockPath.value === "/history" ? "page" : null);
    expect(sidebar.queryByText("랭킹")).toBeNull();
    expect(
      within(sidebar.getByRole("navigation", { name: "주 메뉴" }))
        .getAllByRole("link")
        .map((link) => link.textContent),
    ).toEqual(["학습하기", "지난 기록", "내 신고", "내 정보"]);
    expect(sidebar.queryByRole("link", { name: "신고 관리" })).toBeNull();
    expect(
      sidebar.getByRole("link", { name: "내 정보" }).getAttribute("href"),
    ).toBe("/account");
    // Phones: a bottom tab bar with the same four places, text under icons.
    const tabs = within(
      container.querySelector(".phone-tabbar") as HTMLElement,
    );
    expect(
      tabs
        .getAllByRole("link")
        .map((link) => [
          link.textContent,
          link.getAttribute("href"),
          link.getAttribute("aria-current"),
        ]),
    ).toEqual([
      ["학습하기", "/", mockPath.value === "/" ? "page" : null],
      ["지난 기록", "/history", mockPath.value === "/history" ? "page" : null],
      ["내 신고", "/reports", null],
      ["내 정보", "/account", null],
    ]);
    // The phone header holds only the brand and the theme button; sign out
    // moved to /account (plan #56 decision 2).
    const header = within(
      container.querySelector(".protected-header") as HTMLElement,
    );
    expect(
      header.getByRole("link", { name: "수학 개념 체커" }).getAttribute("href"),
    ).toBe("/");
    expect(header.getAllByRole("link")).toHaveLength(1);
    expect(header.queryByRole("button", { name: "로그아웃" })).toBeNull();
    expect(tabs.queryByRole("button", { name: "로그아웃" })).toBeNull();
    // The icon is decorative: the link is still named by its text.
    expect(
      sidebar
        .getByRole("link", { name: "수학 개념 체커" })
        .querySelector('svg.brand-mark[aria-hidden="true"]'),
    ).not.toBeNull();
    expect(
      sidebar.getByRole("link", { name: "지난 기록" }).getAttribute("href"),
    ).toBe("/history");
    expect(sidebar.getByRole("button", { name: "로그아웃" })).toBeTruthy();
  },
);

test("보호 화면의 첫 링크는 본문으로 건너뛰기이고 본문 틀을 가리킨다", async () => {
  mockPath.value = "/account";
  const { container } = render(
    await ProtectedLayout({ children: <main>내 정보</main> }),
  );
  await screen.findByRole("main");
  const first = container.querySelector("a")!;
  expect(first.textContent).toBe("본문으로 건너뛰기");
  expect(first.classList.contains("skip-link")).toBe(true);
  const target = document.getElementById(first.getAttribute("href")!.slice(1))!;
  expect(target.classList.contains("protected-content")).toBe(true);
  expect(within(target).getByRole("main").textContent).toBe("내 정보");
  // Not a focus stop of its own (no big box gets focus at the end).
  expect(target.hasAttribute("tabindex")).toBe(false);
});

test("관리자는 신고 관리와 내 정보만 보고 학생 화면에서 이동한다", async () => {
  getMyRole.mockResolvedValue({ admin: true });
  mockPath.value = "/";
  const { container } = render(
    await ProtectedLayout({ children: <main>학생 화면</main> }),
  );
  await waitFor(() =>
    expect(nav.replace).toHaveBeenCalledWith("/admin/reports"),
  );
  const sidebar = within(
    container.querySelector(".study-sidebar") as HTMLElement,
  );
  expect(
    within(sidebar.getByRole("navigation", { name: "주 메뉴" }))
      .getAllByRole("link")
      .map((link) => link.textContent),
  ).toEqual(["신고 관리", "내 정보"]);
  expect(sidebar.queryByRole("link", { name: "학습하기" })).toBeNull();
  expect(sidebar.queryByRole("link", { name: "지난 기록" })).toBeNull();
  expect(sidebar.queryByRole("link", { name: "내 신고" })).toBeNull();
  const tabs = within(container.querySelector(".phone-tabbar") as HTMLElement);
  expect(tabs.getAllByRole("link").map((link) => link.textContent)).toEqual([
    "신고 관리",
    "내 정보",
  ]);
  expect(
    tabs.getByRole("link", { name: "신고 관리" }).getAttribute("href"),
  ).toBe("/admin/reports");
  expect(sidebar.getByRole("button", { name: "로그아웃" })).toBeTruthy();
  expect(screen.queryByText("학생 화면")).toBeNull();
});

test("내 정보 메뉴의 현재 페이지 표시", async () => {
  mockPath.value = "/account";
  const { container } = render(
    await ProtectedLayout({ children: <main>내 정보</main> }),
  );
  for (const selector of [".study-sidebar", ".phone-tabbar"]) {
    const nav = within(container.querySelector(selector) as HTMLElement);
    expect(
      nav.getByRole("link", { name: "내 정보" }).getAttribute("aria-current"),
    ).toBe("page");
  }
});

test("학생의 역할 확인은 403 없이 200으로 끝난다", async () => {
  mockPath.value = "/";
  render(await ProtectedLayout({ children: <main>학생 화면</main> }));
  expect(await screen.findByText("학생 화면")).toBeTruthy();
  expect(getMyRole).toHaveBeenCalledTimes(1);
  expect(nav.replace).not.toHaveBeenCalled();
});

test("폰 탭 바는 본문 뒤에 있어 Tab이 본문을 먼저 지난다 (계획 #64 F28)", async () => {
  mockPath.value = "/";
  const { container } = render(
    await ProtectedLayout({ children: <main>본문</main> }),
  );
  const main = await screen.findByRole("main");
  const tabbar = container.querySelector(".phone-tabbar") as HTMLElement;
  const header = container.querySelector(".protected-header") as HTMLElement;
  expect(
    main.compareDocumentPosition(tabbar) & Node.DOCUMENT_POSITION_FOLLOWING,
  ).toBeTruthy();
  // The brand header and the skip link still come before the body.
  expect(
    header.compareDocumentPosition(main) & Node.DOCUMENT_POSITION_FOLLOWING,
  ).toBeTruthy();
  expect(container.querySelector(".protected-layout")?.lastElementChild).toBe(
    tabbar,
  );
});
