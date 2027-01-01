import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
} from "@testing-library/react";
import { useState } from "react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import {
  StepBar,
  reachable,
  stepModeFor,
  type Chip,
  type ChipState,
} from "./step-bar";

const chip = (position: number, state: ChipState, changed = false): Chip => ({
  id: position * 10,
  position,
  state,
  changed,
});
/** 1~3 answered, 4 not saved, 5~8 not answered. */
const eight = [
  chip(1, "answered"),
  chip(2, "answered"),
  chip(3, "answered"),
  chip(4, "error"),
  chip(5, "empty"),
  chip(6, "empty"),
  chip(7, "empty"),
  chip(8, "empty"),
];

// The bar measures its row with a ResizeObserver: a fake one, and a fake
// row width and window width.
let rowWidth = 0;
let observers: (() => void)[] = [];
beforeEach(() => {
  rowWidth = 0;
  observers = [];
  vi.stubGlobal(
    "ResizeObserver",
    class {
      constructor(private readonly callback: () => void) {}
      observe() {
        observers.push(this.callback);
      }
      disconnect() {}
    },
  );
  vi.spyOn(Element.prototype, "getBoundingClientRect").mockImplementation(
    function (this: Element) {
      return {
        width: this.classList.contains("st-row") ? rowWidth : 0,
      } as DOMRect;
    },
  );
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  window.innerWidth = 1024;
});
function resize(width: number, viewport: number) {
  rowWidth = width;
  window.innerWidth = viewport;
  act(() => observers.forEach((callback) => callback()));
}

function Bar({
  chips = eight,
  current = 1,
  onPick = () => {},
}: {
  chips?: Chip[];
  current?: number;
  onPick?: (index: number) => void;
}) {
  const [open, setOpen] = useState(false);
  return (
    <StepBar
      stage={1}
      chips={chips}
      current={current}
      open={open}
      onToggle={() => setOpen((value) => !value)}
      onPick={onPick}
    />
  );
}
const cells = () =>
  screen
    .getByRole("navigation", { name: "기본 문제 번호" })
    .querySelector("ol")!;

test("이동은 답한 문제(저장 안 됨 포함)·지금 문제·가장 앞 안 푼 문제로만 된다", () => {
  // On 2 (went back): 1~4 have answers, 5 is the first not answered.
  expect(reachable(eight, 1)).toEqual([
    true,
    true,
    true,
    true,
    true,
    false,
    false,
    false,
  ]);
  // On 5, the first not answered: 6 is past it.
  expect(reachable(eight, 4).slice(4)).toEqual([true, false, false, false]);
  // Reached a later answered one while an earlier one is empty again: the
  // earliest empty is the one that opens, not the one after the current.
  const gap = [
    chip(1, "answered"),
    chip(2, "empty"),
    chip(3, "answered"),
    chip(4, "empty"),
  ];
  expect(reachable(gap, 2)).toEqual([true, true, true, false]);
});

test("칸: 갈 수 있는 칸만 버튼이고 그 뒤 안 푼 칸은 화면 읽기용 글만 있다", () => {
  const onPick = vi.fn();
  resize(8 * 60, 1280);
  render(<Bar onPick={onPick} />);
  resize(8 * 60, 1280);
  const buttons = [...cells().querySelectorAll("button")];
  expect(buttons.map((button) => button.getAttribute("aria-label"))).toEqual([
    "기본 문제 1번, 답함",
    "기본 문제 2번, 지금 문제, 답함",
    "기본 문제 3번, 답함",
    "기본 문제 4번, 저장 안 됨",
    "기본 문제 5번, 답 안 함",
  ]);
  expect(buttons[1].getAttribute("aria-current")).toBe("step");
  expect(buttons[0].hasAttribute("aria-current")).toBe(false);
  const rest = [...cells().querySelectorAll("li")].slice(5);
  for (const [at, li] of rest.entries()) {
    expect(li.querySelector("button")).toBeNull();
    expect(li.querySelector(".visually-hidden")?.textContent).toBe(
      `기본 문제 ${at + 6}번, 답 안 함`,
    );
  }
  fireEvent.click(buttons[4]);
  expect(onPick).toHaveBeenCalledWith(4);
  // Clicking a cell that is not a button does nothing.
  fireEvent.click(rest[0].querySelector(".st-step")!);
  expect(onPick).toHaveBeenCalledTimes(1);
});

test("칸 이름은 상태와 다른 창에서 바뀜을 말하고 모양 표시를 단다", () => {
  resize(4 * 60, 1280);
  render(
    <Bar
      chips={[
        chip(1, "answered", true),
        chip(2, "error"),
        chip(3, "empty"),
        chip(4, "empty"),
      ]}
      current={2}
    />,
  );
  resize(4 * 60, 1280);
  const items = [...cells().querySelectorAll("li")];
  expect(items[0].querySelector("button")!.getAttribute("aria-label")).toBe(
    "기본 문제 1번, 답함, 다른 창에서 바뀜",
  );
  expect(items[0].querySelector('.st-flag[data-k="changed"]')).toBeTruthy();
  expect(items[1].querySelector('.st-flag[data-k="error"] svg')).toBeTruthy();
  // The current cell shows its number above it.
  expect(items[2].querySelector(".st-num")?.textContent).toBe("3");
  expect(items[2].hasAttribute("data-current")).toBe(true);
  expect(screen.getByText(/4문제 중/).textContent).toBe(
    "4문제 중 1개 답함저장 안 됨 1",
  );
});

test("칸이 44px 이상이고 화면이 600px 이상이면 칸을 바로 누르고, 아니면 번호판이다", () => {
  expect(stepModeFor(16 * 44, 16, 600)).toBe("direct");
  expect(stepModeFor(16 * 44 - 1, 16, 1280)).toBe("grouped");
  expect(stepModeFor(4 * 80, 4, 599)).toBe("grouped");
  render(<Bar />);
  const nav = screen.getByRole("navigation", { name: "기본 문제 번호" });
  // Wide: 60px a cell.
  resize(8 * 60, 1280);
  expect(nav.dataset.mode).toBe("direct");
  expect(cells().hasAttribute("inert")).toBe(false);
  expect(cells().hasAttribute("aria-hidden")).toBe(false);
  expect(screen.queryByRole("button", { name: "기본 문제 번호" })).toBeNull();
  // 20 questions worth of narrow cells: grouped, the cells a picture.
  resize(8 * 40, 1280);
  expect(nav.dataset.mode).toBe("grouped");
  expect(cells().hasAttribute("inert")).toBe(true);
  expect(cells().getAttribute("aria-hidden")).toBe("true");
  expect(screen.getByRole("button", { name: "기본 문제 번호" })).toBeTruthy();
  // A phone, even with room per cell.
  resize(8 * 60, 480);
  expect(nav.dataset.mode).toBe("grouped");
  resize(8 * 60, 1280);
  expect(nav.dataset.mode).toBe("direct");
});

test("번호판은 aria-expanded로 펼치고, 갈 수 없는 번호는 버튼이 아니다", () => {
  const onPick = vi.fn();
  render(<Bar onPick={onPick} />);
  resize(8 * 30, 360);
  const toggle = screen.getByRole("button", { name: "기본 문제 번호" });
  const panel = document.getElementById(toggle.getAttribute("aria-controls")!)!;
  expect(toggle.getAttribute("aria-expanded")).toBe("false");
  expect(panel.hidden).toBe(true);
  fireEvent.click(toggle);
  expect(toggle.getAttribute("aria-expanded")).toBe("true");
  expect(panel.hidden).toBe(false);
  const chips = [...panel.querySelectorAll("button.sv-chip")];
  expect(chips.map((node) => node.textContent)).toEqual([
    "1",
    "2",
    "3",
    "4",
    "5",
  ]);
  expect(chips[1].getAttribute("aria-current")).toBe("step");
  const off = [...panel.querySelectorAll("span.sv-chip")];
  expect(off.map((node) => node.getAttribute("aria-label"))).toEqual([
    "기본 문제 6번, 답 안 함",
    "기본 문제 7번, 답 안 함",
    "기본 문제 8번, 답 안 함",
  ]);
  fireEvent.click(off[0]);
  expect(onPick).not.toHaveBeenCalled();
  fireEvent.click(chips[3]);
  expect(onPick).toHaveBeenCalledWith(3);
  // Back to direct: the panel goes with the toggle.
  resize(8 * 60, 1280);
  expect(panel.hidden).toBe(true);
});
