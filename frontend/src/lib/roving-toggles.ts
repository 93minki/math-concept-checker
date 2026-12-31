"use client";
import { useState, type FocusEvent, type KeyboardEvent } from "react";

const keySteps: Record<string, (index: number, last: number) => number> = {
  ArrowRight: (index, last) => (index === last ? 0 : index + 1),
  ArrowDown: (index, last) => (index === last ? 0 : index + 1),
  ArrowLeft: (index, last) => (index === 0 ? last : index - 1),
  ArrowUp: (index, last) => (index === 0 ? last : index - 1),
  Home: () => 0,
  End: (_, last) => last,
};

/**
 * One Tab stop for a row of toggle buttons (history re-critique F12,
 * account re-critique F17): Astryx `ToggleButtonGroup` has no arrow keys,
 * so the buttons rove their own tabindex. ←/→ (and ↑/↓) move focus,
 * wrapping; Home/End jump to the ends; Space/Enter choose, as on any
 * button. Once focus leaves the group, the stop goes back to the chosen
 * one (it may have changed elsewhere, like the header theme button).
 */
export function useRovingToggles<T>(values: readonly T[], chosen: T | null) {
  const [focused, setFocused] = useState<T | null>(null);
  const active = focused ?? chosen ?? values[0];
  function onKeyDown(event: KeyboardEvent<HTMLElement>) {
    const step = keySteps[event.key];
    if (!step) return;
    const buttons = [
      ...event.currentTarget.querySelectorAll<HTMLButtonElement>("button"),
    ];
    const from = buttons.indexOf(event.target as HTMLButtonElement);
    if (from < 0) return;
    event.preventDefault();
    const next = step(from, buttons.length - 1);
    setFocused(values[next]);
    buttons[next]?.focus();
  }
  function onBlur(event: FocusEvent<HTMLElement>) {
    if (!event.currentTarget.contains(event.relatedTarget as Node | null))
      setFocused(null);
  }
  return {
    tabIndexOf: (value: T) => (value === active ? 0 : -1),
    /** Call when a button is pressed, so the stop stays on it. */
    choose: (value: T) => setFocused(value),
    onKeyDown,
    onBlur,
  };
}
