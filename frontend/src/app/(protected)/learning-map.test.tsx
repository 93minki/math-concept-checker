import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import type { Unit } from "@/lib/diagnosis-api";
import LearningMap, { Summary, type UnitActions } from "./learning-map";
const base: Unit = {
  id: 1,
  grade: "중1",
  number: 1,
  name: "단원",
  publisher: "동아출판",
  aliases: [],
  concepts: ["문자의 뜻", "식의 값"],
  status: "full",
  in_progress_diagnosis_id: null,
  latest_result: null,
};
const latest = (stage: string | null) => ({
  diagnosis_id: "done",
  unit_stage: stage,
  completed_at: "2026-01-01",
});
function actions(change: Partial<UnitActions> = {}): UnitActions {
  return {
    starting: null,
    startError: null,
    start: vi.fn(),
    conflictNode: () => null,
    ...change,
  };
}
function view(units: Unit[], change: Partial<UnitActions> = {}) {
  const props = actions(change);
  const result = render(<LearningMap units={units} grade="중1" {...props} />);
  return { ...result, props };
}
function open(label: string) {
  fireEvent.click(screen.getByRole("button", { name: label }));
  return screen.getByRole("region", { name: "단원 내용" });
}
/** Pretend the screen is a phone (below 900px). */
function phone() {
  vi.stubGlobal(
    "matchMedia",
    vi.fn((query: string) => ({
      matches: query === "(max-width: 899px)",
      media: query,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    })),
  );
}
const dialogProto = HTMLDialogElement.prototype;
const showModal = dialogProto.showModal;
const close = dialogProto.close;
beforeEach(() => {
  dialogProto.showModal = function (this: HTMLDialogElement) {
    this.open = true;
  };
  dialogProto.close = function (this: HTMLDialogElement) {
    this.open = false;
  };
});
afterEach(() => {
  dialogProto.showModal = showModal;
  dialogProto.close = close;
  vi.unstubAllGlobals();
  cleanup();
});

test("범례 없이 점마다 이름과 상태 글자가 함께 있다", () => {
  const { container } = view([base]);
  expect(container.querySelector(".path-legend")).toBeNull();
  const node = screen.getByRole("button", { name: "1. 단원, 시작 전" });
  expect(node.querySelector(".path-name")?.textContent).toBe("1. 단원");
  expect(node.querySelector(".path-state")?.textContent).toBe("시작 전");
  // One band and its deeper copy, drawn behind the nodes and hidden from AT.
  const svg = container.querySelector(".path-plot > svg");
  expect(svg?.getAttribute("aria-hidden")).toBe("true");
  expect(svg?.querySelectorAll(".path-band, .path-hi")).toHaveLength(2);
});
test.each([
  [{ latest_result: latest("깊이 이해") }, "깊이 이해", "deep", "tag"],
  [{ latest_result: latest("기본 이해") }, "기본 이해", "basic", "tag"],
  [
    { latest_result: latest("아직 이해 못 함") },
    "아직 이해 못 함",
    "not_yet",
    "tag",
  ],
  [{ in_progress_diagnosis_id: "active" }, "진행 중", "in_progress", "tag"],
  [{}, "시작 전", "not_started", "plain"],
  [{ latest_result: latest(null) }, "완료", "done_unknown", "tag"],
] as const)("단원 상태 %s", (change, label, stateName, shape) => {
  const unit = { ...base, ...change };
  view([unit]);
  const node = screen.getByRole("button", { name: `1. 단원, ${label}` });
  expect(node.getAttribute("data-state")).toBe(stateName);
  expect(node.querySelector(".path-dot svg") !== null).toBe(
    stateName !== "not_started" && stateName !== "basic",
  );
  const panel = open(`1. 단원, ${label}`);
  const state = panel.querySelector(".learning-state");
  expect(state?.textContent).toContain(label);
  expect(!!state?.querySelector(".learning-state-plain")).toBe(
    shape === "plain",
  );
  expect(within(panel).getByRole("heading", { name: "1. 단원" })).toBeTruthy();
  expect(
    panel
      .querySelector(".learning-actions .astryx-button")
      ?.getAttribute("data-variant"),
  ).toBe("primary");
  if (stateName === "in_progress")
    expect(
      within(panel)
        .getByRole("link", { name: "이어서 풀기" })
        .getAttribute("href"),
    ).toBe("/diagnoses/active");
});
test("준비 중 단원은 흐리게 보이고 누를 수 없다", () => {
  view([{ ...base, status: "unavailable" }]);
  const node = screen.getByRole("button", { name: "1. 단원, 준비 중" });
  expect(node).toHaveProperty("disabled", true);
  fireEvent.click(node);
  expect(screen.queryByRole("heading", { name: "1. 단원" })).toBeNull();
});
test.each([
  [
    { in_progress_diagnosis_id: "active", latest_result: latest("깊이 이해") },
    true,
    true,
  ],
  [{ in_progress_diagnosis_id: "active" }, true, false],
  [{ latest_result: latest("기본 이해") }, false, true],
  [{}, false, false],
] as const)(
  "결과 보기는 보조 버튼이고 ⋯에는 새로 시작하기만 있다 %#",
  (change, resume, result) => {
    const start = vi.fn();
    view([{ ...base, ...change }], { start });
    const panel = screen.getByRole("region", { name: "단원 내용" });
    if (!resume)
      fireEvent.click(screen.getByRole("button", { name: /^1\. 단원, / }));
    const link = within(panel).queryByRole("link", { name: "결과 보기" });
    expect(link?.getAttribute("href") ?? null).toBe(
      result ? "/diagnoses/done" : null,
    );
    if (link) expect(link.getAttribute("data-variant")).toBe("secondary");
    const trigger = within(panel).queryByRole("button", {
      name: "단원 더보기",
    });
    expect(!!trigger).toBe(resume);
    if (!trigger) return;
    fireEvent.click(trigger);
    const items = screen.getAllByRole("menuitem");
    expect(items.map((item) => item.textContent)).toEqual(["새로 시작하기"]);
    fireEvent.click(items[0]);
    expect(start).toHaveBeenCalledWith(expect.objectContaining({ id: 1 }));
  },
);
test("데스크톱은 진행 중인 단원을 처음부터 고른 상태로 연다", () => {
  view([
    base,
    { ...base, id: 2, number: 2, name: "식", in_progress_diagnosis_id: "p" },
  ]);
  const panel = screen.getByRole("region", { name: "단원 내용" });
  expect(within(panel).getByRole("heading", { name: "2. 식" })).toBeTruthy();
  expect(
    screen
      .getByRole("button", { name: "2. 식, 진행 중" })
      .getAttribute("aria-current"),
  ).toBe("true");
});
test("데스크톱에서 단원을 누르면 패널 제목으로 포커스가 가고 Escape로 돌아온다", async () => {
  view([base]);
  const node = screen.getByRole("button", { name: "1. 단원, 시작 전" });
  node.focus();
  fireEvent.click(node);
  const heading = screen.getByRole("heading", { name: "1. 단원" });
  await waitFor(() => expect(document.activeElement).toBe(heading));
  fireEvent.keyDown(heading, { key: "Escape" });
  expect(screen.queryByRole("heading", { name: "1. 단원" })).toBeNull();
  expect(document.activeElement).toBe(node);
});
test("개념은 5개만 보이고 나머지는 더 보기로 연다", () => {
  const concepts = ["가", "나", "다", "라", "마", "바", "사"];
  view([{ ...base, concepts }]);
  const panel = open("1. 단원, 시작 전");
  const list = within(panel).getByRole("region", { name: "주요 개념" });
  expect(within(list).getAllByRole("listitem")).toHaveLength(5);
  const more = within(list).getByRole("button", { name: "2개 더 보기" });
  expect(more.getAttribute("aria-expanded")).toBe("false");
  fireEvent.click(more);
  expect(within(list).getAllByRole("listitem")).toHaveLength(7);
  expect(
    within(list)
      .getByRole("button", { name: "접기" })
      .getAttribute("aria-expanded"),
  ).toBe("true");
});
test("시작 실패 문장은 시작 버튼 바로 위에 있고 포커스를 받는다", async () => {
  view([base], { startError: 1 });
  const panel = open("1. 단원, 시작 전");
  const alert = within(panel).getByRole("alert");
  expect(alert.textContent).toContain(
    "진단을 시작하지 못했어요. 다시 시도해 주세요.",
  );
  // The button keeps its own name; the sentence says what to do.
  const button = within(panel).getByRole("button", { name: "진단 시작하기" });
  expect(alert.nextElementSibling?.contains(button)).toBe(true);
  await waitFor(() => expect(document.activeElement).toBe(alert));
});
test("누른 단원 버튼만 시작하는 중으로 바뀐다", () => {
  view([base], { starting: { unitId: 1, restart: false } });
  const panel = open("1. 단원, 시작 전");
  const button = within(panel).getByRole("button", { name: "시작하는 중…" });
  expect(button.getAttribute("aria-busy")).toBe("true");
  cleanup();
  view([base], { starting: { unitId: 9, restart: false } });
  const other = open("1. 단원, 시작 전");
  const waiting = within(other).getByRole("button", { name: "진단 시작하기" });
  expect(waiting.getAttribute("aria-disabled")).toBe("true");
});
test("폰에서는 단원 시트가 모달로 열리고 바깥을 누르거나 닫기로 닫힌다", async () => {
  phone();
  view([base, { ...base, id: 2, number: 2, in_progress_diagnosis_id: "p" }]);
  // Phones start with the sheet closed even with a unit in progress.
  expect(screen.queryByRole("dialog")).toBeNull();
  const node = screen.getByRole("button", { name: "1. 단원, 시작 전" });
  node.focus();
  fireEvent.click(node);
  const sheet = screen.getByRole("dialog", { name: "1. 단원" });
  expect(sheet.tagName).toBe("DIALOG");
  expect((sheet as HTMLDialogElement).open).toBe(true);
  const heading = within(sheet).getByRole("heading", { name: "1. 단원" });
  await waitFor(() => expect(document.activeElement).toBe(heading));
  // A tap on the scrim reaches the dialog element itself.
  fireEvent.click(sheet);
  await waitFor(() =>
    expect(
      screen
        .getByRole("button", { name: "1. 단원, 시작 전" })
        .getAttribute("aria-current"),
    ).toBeNull(),
  );
  // Focus goes back to the node that opened the sheet.
  await waitFor(() => expect(document.activeElement).toBe(node));
  node.focus();
  fireEvent.click(node);
  fireEvent.click(
    within(screen.getByRole("dialog", { name: "1. 단원" })).getByRole(
      "button",
      { name: "닫기" },
    ),
  );
  await waitFor(() => expect(node.getAttribute("aria-current")).toBeNull());
  await waitFor(() => expect(document.activeElement).toBe(node));
});
test("폰 시트는 Escape로 닫힌다", async () => {
  phone();
  view([base]);
  fireEvent.click(screen.getByRole("button", { name: "1. 단원, 시작 전" }));
  const sheet = screen.getByRole("dialog", { name: "1. 단원" });
  const heading = within(sheet).getByRole("heading", { name: "1. 단원" });
  await waitFor(() => expect(document.activeElement).toBe(heading));
  fireEvent.keyDown(heading, { key: "Escape" });
  await waitFor(() =>
    expect(
      screen
        .getByRole("button", { name: "1. 단원, 시작 전" })
        .getAttribute("aria-current"),
    ).toBeNull(),
  );
});
test("진도 요약은 진단한 단원 수를 한 번 쓰고 단계별 칸과 개수를 보인다", () => {
  const units: Unit[] = [
    { ...base, latest_result: latest("깊이 이해") },
    { ...base, id: 2, latest_result: latest("아직 이해 못 함") },
    { ...base, id: 3, in_progress_diagnosis_id: "p" },
    { ...base, id: 4 },
  ];
  const { container } = render(
    <Summary
      units={units}
      grade="중1"
      quota={{
        limit: 3,
        used: 2,
        remaining: 1,
        unlimited: false,
        resets_at: null,
      }}
    />,
  );
  const summary = screen.getByRole("region", { name: "중1 진도" });
  expect(summary.textContent).toContain("중1 · 4단원 중 2개 진단");
  expect(summary.textContent).not.toContain("정복");
  expect(
    [...container.querySelectorAll(".stage-bar i")].map((cell) =>
      cell.getAttribute("data-stage"),
    ),
  ).toEqual(["deep", "not_yet", null, null]);
  expect(
    screen.getByRole("img", {
      name: "깊이 이해 1단원, 기본 이해 0단원, 아직 이해 못 함 1단원, 진단 안 한 단원 2개",
    }),
  ).toBeTruthy();
  const quota = screen.getByText("오늘 남은 개념 체크 1/3");
  expect(quota.getAttribute("data-low")).toBe("true");
});
test("남은 횟수가 넉넉하면 주의색이 아니고 제외 계정에는 배지가 없다", () => {
  const { rerender } = render(
    <Summary
      units={[base]}
      grade="중1"
      quota={{
        limit: 3,
        used: 0,
        remaining: 3,
        unlimited: false,
        resets_at: null,
      }}
    />,
  );
  expect(
    screen.getByText("오늘 남은 개념 체크 3/3").getAttribute("data-low"),
  ).toBeNull();
  // No diagnosis yet: no per-stage counts.
  expect(document.querySelector(".stage-key")).toBeNull();
  rerender(
    <Summary
      units={[base]}
      grade="중1"
      quota={{
        limit: null,
        used: null,
        remaining: null,
        unlimited: true,
        resets_at: null,
      }}
    />,
  );
  expect(screen.queryByText(/오늘 남은 개념 체크/)).toBeNull();
});
