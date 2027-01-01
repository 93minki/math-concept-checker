import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, expect, test } from "vitest";
import SolveHeader, { SolveContext } from "./solve-header";
import type { Chip } from "./step-bar";
afterEach(cleanup);
/** `total` questions, the first `answered` of them answered. */
const chipsOf = (total: number, answered = 0): Chip[] =>
  Array.from({ length: total }, (_, at) => ({
    id: at + 1,
    position: at + 1,
    state: at < answered ? "answered" : "empty",
  }));
test.each([
  [1, "기본 문제 2번"],
  [2, "심화 문제 2번"],
])(
  "%i단계 머리는 문제 번호를 단계 이름과 함께 제목으로 보인다",
  (stage, label) => {
    render(
      <SolveHeader
        stage={stage}
        position={2}
        chips={chipsOf(9, 4)}
        current={1}
      />,
    );
    // " / 9" is for eyes only; the heading's name is the question.
    const title = screen.getByRole("heading", { level: 2, name: label });
    expect(title.textContent).toBe(`${label} / 9`);
    expect(title.getAttribute("tabindex")).toBe("-1");
    // Re-critique F6: no "1단계"/"2단계" on the student's screen.
    expect(document.body.textContent).not.toMatch(/\d단계/);
  },
);

test("단원 줄은 뒤로 링크와 한 줄이고 단원 이름이 h1이다 (재크리틱 F1)", () => {
  render(
    <SolveContext unit="문자의 사용과 식">
      <span>단원 선택으로</span>
    </SolveContext>,
  );
  const unit = screen.getByRole("heading", {
    level: 1,
    name: "문자의 사용과 식",
  });
  expect(unit.getAttribute("tabindex")).toBe("-1");
  expect(unit.parentElement!.className).toBe("sv-top");
  expect(unit.previousElementSibling!.textContent).toBe("단원 선택으로");
});

test("저장 상태는 칸 막대 아래 답한 수 왼쪽에 있다 (재크리틱 F1)", () => {
  render(
    <SolveHeader
      stage={1}
      position={1}
      chips={chipsOf(16, 3)}
      current={0}
      status={<span role="status">저장됨</span>}
    />,
  );
  const status = screen.getByRole("status");
  expect(status.closest(".st-meta")).toBeTruthy();
  expect(status.nextElementSibling?.textContent).toBe("16문제 중 3개 답함");
});

test("칸 막대는 문제 수만큼 칸이고 개수 글은 답한 문제 수다 (F7)", () => {
  render(
    <SolveHeader stage={1} position={1} chips={chipsOf(16, 3)} current={0} />,
  );
  const nav = screen.getByRole("navigation", { name: "기본 문제 번호" });
  expect(nav.querySelectorAll("ol > li")).toHaveLength(16);
  expect(screen.getByText(/16문제 중/).textContent).toBe("16문제 중 3개 답함");
});

test("신고 버튼은 문제 제목 줄에 있다", () => {
  render(
    <SolveHeader
      stage={1}
      position={3}
      chips={chipsOf(20)}
      current={2}
      action={<button type="button">오류 신고</button>}
    />,
  );
  const row = screen.getByRole("heading", {
    name: "기본 문제 3번",
  }).parentElement!;
  expect(row.contains(screen.getByRole("button", { name: "오류 신고" }))).toBe(
    true,
  );
});

test("개념 체크를 다 쓴 날은 머리에 미리 안내한다 (F24)", () => {
  const { rerender } = render(
    <SolveHeader stage={1} position={1} chips={chipsOf(4)} current={0} />,
  );
  expect(screen.queryByText(/오늘은 풀어 두기만 돼요/)).toBeNull();
  rerender(
    <SolveHeader
      stage={1}
      position={1}
      chips={chipsOf(4)}
      current={0}
      quotaZero
    />,
  );
  expect(
    screen.getByText(
      "오늘은 풀어 두기만 돼요 · 내일 0시부터 제출할 수 있어요.",
    ),
  ).toBeTruthy();
});
