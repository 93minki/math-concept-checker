"use client";
import { useSyncExternalStore } from "react";
import { IconButton } from "@astryxdesign/core/IconButton";

// A valid cookie is shared with the server; localStorage supports older visits.
export type ThemeChoice = "light" | "dark";
export function cookieTheme(): ThemeChoice | null {
  const value = document.cookie
    .split(";")
    .map((part) => part.trim())
    .find((part) => part.startsWith("theme="))
    ?.slice(6);
  return value === "light" || value === "dark" ? value : null;
}
export function writeThemeCookie(value: ThemeChoice) {
  document.cookie = `theme=${value}; path=/; max-age=31536000; SameSite=Lax`;
}
function clearThemeCookie() {
  document.cookie = "theme=; path=/; max-age=0; SameSite=Lax";
}
export function storedTheme(): ThemeChoice | null {
  const cookie = cookieTheme();
  if (cookie) return cookie;
  try {
    const value = localStorage.getItem("theme");
    return value === "light" || value === "dark" ? value : null;
  } catch {
    return null;
  }
}
export function migrateThemeCookie() {
  if (cookieTheme()) return;
  const stored = storedTheme();
  if (stored) writeThemeCookie(stored);
}
function currentTheme(): ThemeChoice | "system" {
  return storedTheme() ?? "system";
}
export function subscribeTheme(notify: () => void) {
  const media =
    typeof window.matchMedia === "function"
      ? window.matchMedia("(prefers-color-scheme: dark)")
      : null;
  const onStorage = (event: StorageEvent) => {
    if (event.key !== "theme" && event.key !== null) return;
    if (event.newValue === "light" || event.newValue === "dark") {
      writeThemeCookie(event.newValue);
      document.documentElement.dataset.theme = event.newValue;
    } else {
      clearThemeCookie();
      delete document.documentElement.dataset.theme;
    }
    notify();
  };
  media?.addEventListener("change", notify);
  window.addEventListener("theme-change", notify);
  window.addEventListener("storage", onStorage);
  return () => {
    media?.removeEventListener("change", notify);
    window.removeEventListener("theme-change", notify);
    window.removeEventListener("storage", onStorage);
  };
}
export default function ThemeButton() {
  const theme = useSyncExternalStore(
    subscribeTheme,
    currentTheme,
    () => "unknown",
  );
  const next =
    theme === "light" ? "dark" : theme === "dark" ? "system" : "light";
  const labels = {
    light: "라이트 모드로 바꾸기",
    dark: "다크 모드로 바꾸기",
    system: "시스템 설정 따르기",
  };
  // Astryx uses aria-disabled, but before hydration the native button also
  // needs to reject activation without a JavaScript handler.
  const nativeButtonState = { disabled: theme === "unknown" };
  function toggle() {
    if (next === "system") {
      clearThemeCookie();
      delete document.documentElement.dataset.theme;
    } else {
      writeThemeCookie(next);
      document.documentElement.dataset.theme = next;
    }
    try {
      if (next === "system") localStorage.removeItem("theme");
      else localStorage.setItem("theme", next);
    } catch {
      /* Keep the current screen choice. */
    }
    window.dispatchEvent(new Event("theme-change"));
  }
  return (
    <IconButton
      {...nativeButtonState}
      label={theme === "unknown" ? "테마 바꾸기" : labels[next]}
      variant="ghost"
      size="lg"
      isDisabled={theme === "unknown"}
      onClick={toggle}
      icon={
        <svg
          aria-hidden="true"
          viewBox="0 0 24 24"
          width="22"
          height="22"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          {next === "light" && (
            <>
              <circle cx="12" cy="12" r="4" />
              <path d="M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.4 1.4m11.2 11.2L19 19M19 5l-1.4 1.4M6.4 17.6 5 19" />
            </>
          )}
          {next === "dark" && (
            <path d="M20 14a8 8 0 0 1-10-10 8 8 0 1 0 10 10Z" />
          )}
          {next === "system" && (
            <>
              <rect x="3" y="4" width="18" height="13" rx="2" />
              <path d="M12 17v3m-4 0h8" />
            </>
          )}
        </svg>
      }
    />
  );
}
