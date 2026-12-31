"use client";
import { useSyncExternalStore } from "react";
import { useRovingToggles } from "@/lib/roving-toggles";
import { IconButton } from "@astryxdesign/core/IconButton";
import {
  ToggleButton,
  ToggleButtonGroup,
} from "@astryxdesign/core/ToggleButton";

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
function systemDark() {
  return (
    typeof window.matchMedia === "function" &&
    window.matchMedia("(prefers-color-scheme: dark)").matches
  );
}
/** The theme on screen now: the stored choice, else the device's. */
function shownTheme(): ThemeChoice {
  return storedTheme() ?? (systemDark() ? "dark" : "light");
}
/** The stored choice, or "system" when the device decides. */
export function themeSetting(): ThemeChoice | "system" {
  return storedTheme() ?? "system";
}
/**
 * Store a choice (cookie for the server's first render, localStorage for
 * older visits) or, for "system", clear both and follow the device.
 */
export function setThemeSetting(next: ThemeChoice | "system") {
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
/**
 * Header theme button (re-critique F11, user 2026-12-31): switches between
 * light and dark from the theme on screen, so every press changes it. The
 * label names what it switches to. Following the device is on /account.
 */
export default function ThemeButton() {
  const theme = useSyncExternalStore(subscribeTheme, shownTheme, () => null);
  const next = theme === "dark" ? "light" : "dark";
  // Astryx uses aria-disabled, but before hydration the native button also
  // needs to reject activation without a JavaScript handler.
  const nativeButtonState = { disabled: theme === null };
  return (
    <IconButton
      {...nativeButtonState}
      label={
        theme === null
          ? "테마 바꾸기"
          : next === "dark"
            ? "다크 모드로 바꾸기"
            : "라이트 모드로 바꾸기"
      }
      variant="ghost"
      size="lg"
      isDisabled={theme === null}
      onClick={() => setThemeSetting(next)}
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
          {next === "light" ? (
            <>
              <circle cx="12" cy="12" r="4" />
              <path d="M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.4 1.4m11.2 11.2L19 19M19 5l-1.4 1.4M6.4 17.6 5 19" />
            </>
          ) : (
            <path d="M20 14a8 8 0 0 1-10-10 8 8 0 1 0 10 10Z" />
          )}
        </svg>
      }
    />
  );
}

const settings = [
  { value: "system", label: "기기 설정대로" },
  { value: "light", label: "라이트" },
  { value: "dark", label: "다크" },
] as const;
const settingValues = settings.map((item) => item.value);
/**
 * /account "화면 테마": the stored choice, including following the device
 * (the header button only switches light ↔ dark, F11). `describedBy` points
 * at the sentence that explains it (plan #62 F9). One Tab stop, arrows move
 * (account re-critique F17).
 */
export function ThemeSettingControl({
  className,
  describedBy,
}: {
  className?: string;
  describedBy?: string;
} = {}) {
  const setting = useSyncExternalStore(
    subscribeTheme,
    themeSetting,
    () => null,
  );
  const roving = useRovingToggles(settingValues, setting);
  return (
    <ToggleButtonGroup
      label="화면 테마"
      className={className}
      aria-describedby={describedBy}
      type="single"
      value={setting}
      isDisabled={setting === null}
      onChange={(value) => {
        const next = settings.find((item) => item.value === value)?.value;
        if (!next) return;
        roving.choose(next);
        setThemeSetting(next);
      }}
      onKeyDown={roving.onKeyDown}
      onBlur={roving.onBlur}
      size="lg"
    >
      {settings.map((item) => (
        <ToggleButton
          key={item.value}
          value={item.value}
          label={item.label}
          tabIndex={roving.tabIndexOf(item.value)}
        />
      ))}
    </ToggleButtonGroup>
  );
}
