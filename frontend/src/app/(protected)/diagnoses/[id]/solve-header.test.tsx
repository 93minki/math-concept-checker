import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, expect, test } from "vitest";
import SolveHeader from "./solve-header";
afterEach(cleanup);
test.each([
  [1, "기본 문제 2번"],
  [2, "심화 문제 2번"],
])(
  "%i단계 머리는 단원을 작은 줄, 문제 번호를 제목으로 보인다",
  (stage, label) => {
    render(
      <SolveHeader
        unit="문자의 사용과 식"
        stage={stage}
        position={2}
        total={9}
        answered={4}
      />,
    );
    const unit = screen.getByRole("heading", {
      level: 1,
      name: "문자의 사용과 식",
    });
    expect(unit.parentElement!.textContent).toBe(
      `문자의 사용과 식·${stage}단계`,
    );
    // " / 9" is for eyes only; the heading's name is the question.
    const title = screen.getByRole("heading", { level: 2, name: label });
    expect(title.textContent).toBe(`${label} / 9`);
    expect(title.getAttribute("tabindex")).toBe("-1");
  },
);

test("진행 막대는 지금 위치가 아니라 답한 문제 수다 (F7)", () => {
  render(
    <SolveHeader unit="식" stage={1} position={1} total={16} answered={3} />,
  );
  const bar = screen.getByRole("progressbar", { name: "답한 문제" });
  expect(bar.getAttribute("aria-valuenow")).toBe("3");
  expect(bar.getAttribute("aria-valuemax")).toBe("16");
  expect(bar.getAttribute("aria-valuetext")).toBe("16문제 중 3개 답함");
  expect(screen.getByText(/16문제 중/).textContent).toBe("16문제 중 3개 답함");
});

test("신고 버튼은 문제 제목 줄에 있다", () => {
  render(
    <SolveHeader
      unit="식"
      stage={1}
      position={3}
      total={20}
      answered={0}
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
    <SolveHeader unit="식" stage={1} position={1} total={4} answered={0} />,
  );
  expect(screen.queryByText(/오늘은 풀어 두기만 돼요/)).toBeNull();
  rerender(
    <SolveHeader
      unit="식"
      stage={1}
      position={1}
      total={4}
      answered={0}
      quotaZero
    />,
  );
  expect(
    screen.getByText(
      "오늘은 풀어 두기만 돼요 · 내일 0시부터 제출할 수 있어요.",
    ),
  ).toBeTruthy();
});
