import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { renderToString } from "react-dom/server";
import { afterEach, expect, test, vi } from "vitest";
import ThemeButton from "./theme-button";

afterEach(() => {
  cleanup();
  localStorage.clear();
  document.cookie = "theme=; path=/; max-age=0";
  delete document.documentElement.dataset.theme;
  vi.restoreAllMocks();
});

test.each([true, false])(
  "시스템 → 라이트 → 다크 → 시스템 순환 (시스템 다크=%s)",
  (dark) => {
    vi.stubGlobal("matchMedia", () => ({
      matches: dark,
      addEventListener() {},
      removeEventListener() {},
    }));
    render(<ThemeButton />);
    fireEvent.click(
      screen.getByRole("button", { name: "라이트 모드로 바꾸기" }),
    );
    expect(document.documentElement.dataset.theme).toBe("light");
    expect(localStorage.getItem("theme")).toBe("light");
    expect(document.cookie).toContain("theme=light");

    fireEvent.click(screen.getByRole("button", { name: "다크 모드로 바꾸기" }));
    expect(document.documentElement.dataset.theme).toBe("dark");
    expect(localStorage.getItem("theme")).toBe("dark");
    expect(document.cookie).toContain("theme=dark");

    fireEvent.click(screen.getByRole("button", { name: "시스템 설정 따르기" }));
    expect(document.documentElement.dataset.theme).toBeUndefined();
    expect(localStorage.getItem("theme")).toBeNull();
    expect(document.cookie).not.toContain("theme=");
    expect(
      screen.getByRole("button", { name: "라이트 모드로 바꾸기" }),
    ).toBeTruthy();
    vi.unstubAllGlobals();
  },
);

test("스크립트 실행 전에는 테마 버튼이 비활성화되어 있다", () => {
  const html = renderToString(<ThemeButton />);
  expect(html).toMatch(/<button\b[^>]*\sdisabled(?:=""|(?=\s|>))/);
});

test("로컬 저장에 실패해도 화면 테마와 쿠키가 바뀐다", () => {
  vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
    throw new Error("blocked");
  });
  render(<ThemeButton />);
  fireEvent.click(screen.getByRole("button", { name: "라이트 모드로 바꾸기" }));
  expect(document.documentElement.dataset.theme).toBe("light");
  expect(document.cookie).toContain("theme=light");
  expect(
    screen.getByRole("button", { name: "다크 모드로 바꾸기" }),
  ).toBeTruthy();
});
