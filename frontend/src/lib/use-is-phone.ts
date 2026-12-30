"use client";
import { useSyncExternalStore } from "react";

/** Below 900px the home uses a bottom sheet and the phone tab bar. */
export const phoneQuery = "(max-width: 899px)";

function media() {
  return typeof window !== "undefined" &&
    typeof window.matchMedia === "function"
    ? window.matchMedia(phoneQuery)
    : null;
}
export function isPhoneNow() {
  return media()?.matches ?? false;
}
function subscribe(notify: () => void) {
  const list = media();
  list?.addEventListener("change", notify);
  return () => list?.removeEventListener("change", notify);
}
export function useIsPhone() {
  return useSyncExternalStore(subscribe, isPhoneNow, () => false);
}
