import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { renderToString } from "react-dom/server";
import { afterEach, expect, test, vi } from "vitest";
import ThemeButton, { ThemeSettingControl } from "./theme-button";

afterEach(() => {
  cleanup();
  localStorage.clear();
  document.cookie = "theme=; path=/; max-age=0";
  delete document.documentElement.dataset.theme;
  vi.restoreAllMocks();
});

function deviceDark(dark: boolean) {
  vi.stubGlobal("matchMedia", () => ({
    matches: dark,
    addEventListener() {},
    removeEventListener() {},
  }));
}
test.each([
  [false, "다크 모드로 바꾸기", "dark"],
  [true, "라이트 모드로 바꾸기", "light"],
] as const)(
  "저장값이 없으면 기기 테마(다크=%s)에서 시작해 첫 클릭에 화면이 바뀐다",
  (dark, first, firstTheme) => {
    deviceDark(dark);
    render(<ThemeButton />);
    fireEvent.click(screen.getByRole("button", { name: first }));
    expect(document.documentElement.dataset.theme).toBe(firstTheme);
    expect(localStorage.getItem("theme")).toBe(firstTheme);
    expect(document.cookie).toContain(`theme=${firstTheme}`);
    // Light and dark only: never back to "system" from the header.
    const back = firstTheme === "dark" ? "light" : "dark";
    fireEvent.click(
      screen.getByRole("button", {
        name: back === "dark" ? "다크 모드로 바꾸기" : "라이트 모드로 바꾸기",
      }),
    );
    expect(document.documentElement.dataset.theme).toBe(back);
    expect(document.cookie).toContain(`theme=${back}`);
    expect(
      screen.queryByRole("button", { name: "시스템 설정 따르기" }),
    ).toBeNull();
    vi.unstubAllGlobals();
  },
);
test("저장값이 기기 테마보다 우선한다", () => {
  deviceDark(true);
  localStorage.setItem("theme", "light");
  render(<ThemeButton />);
  expect(
    screen.getByRole("button", { name: "다크 모드로 바꾸기" }),
  ).toBeTruthy();
  vi.unstubAllGlobals();
});
test("내 정보의 화면 테마에서 시스템 설정 따르기를 고르면 저장값을 지운다", () => {
  deviceDark(false);
  render(
    <>
      <ThemeButton />
      <ThemeSettingControl />
    </>,
  );
  const group = screen.getByRole("group", { name: "화면 테마" });
  const system = screen.getByRole("button", { name: "시스템 설정 따르기" });
  expect(group.contains(system)).toBe(true);
  expect(system.getAttribute("aria-pressed")).toBe("true");
  fireEvent.click(screen.getByRole("button", { name: "다크" }));
  expect(document.cookie).toContain("theme=dark");
  expect(document.documentElement.dataset.theme).toBe("dark");
  expect(
    screen.getByRole("button", { name: "라이트 모드로 바꾸기" }),
  ).toBeTruthy();
  fireEvent.click(system);
  expect(localStorage.getItem("theme")).toBeNull();
  expect(document.cookie).not.toContain("theme=");
  expect(document.documentElement.dataset.theme).toBeUndefined();
  expect(system.getAttribute("aria-pressed")).toBe("true");
  // The device is light, so the header button offers dark again.
  expect(
    screen.getByRole("button", { name: "다크 모드로 바꾸기" }),
  ).toBeTruthy();
  vi.unstubAllGlobals();
});

test("스크립트 실행 전에는 테마 버튼이 비활성화되어 있다", () => {
  const html = renderToString(<ThemeButton />);
  expect(html).toMatch(/<button\b[^>]*\sdisabled(?:=""|(?=\s|>))/);
});

test("로컬 저장에 실패해도 화면 테마와 쿠키가 바뀐다", () => {
  vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
    throw new Error("blocked");
  });
  render(<ThemeButton />);
  fireEvent.click(screen.getByRole("button", { name: "다크 모드로 바꾸기" }));
  expect(document.documentElement.dataset.theme).toBe("dark");
  expect(document.cookie).toContain("theme=dark");
  expect(
    screen.getByRole("button", { name: "라이트 모드로 바꾸기" }),
  ).toBeTruthy();
});
