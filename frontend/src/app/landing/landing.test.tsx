import { cleanup, render, screen, within } from "@testing-library/react";
import { afterEach, expect, test } from "vitest";
import LandingPage, { metadata } from "./page";
import { heroDescription } from "./landing-content";
import LandingLayout from "./layout";

afterEach(cleanup);

test("랜딩은 확정된 순서와 문구, 가입·개인정보 링크를 보여 준다", () => {
  const { container } = render(
    <LandingLayout>
      <LandingPage />
    </LandingLayout>,
  );
  const h1 = screen.getByRole("heading", {
    level: 1,
    name: "점수 말고, 개념을 확인해요",
  });
  expect(h1.hasAttribute("aria-label")).toBe(false);
  expect(
    screen.getAllByRole("heading", { level: 2 }).map((el) => el.textContent),
  ).toEqual([
    "문제를 함께 볼까요?",
    "어떤 개념에서 막혔을까요?",
    "다음에 공부할 개념을 찾아봐요.",
    "내가 아는 개념부터 확인해요",
  ]);
  expect(
    screen.getByRole("heading", { name: "같은 시험, 개념으로 보면" }),
  ).toBeTruthy();
  expect(screen.getByRole("heading", { name: "리포트 예시" }).id).toBe(
    "sample-report",
  );
  expect(screen.getByText("하루 3번 진단 · 카카오로 바로 가입")).toBeTruthy();
  expect(metadata.description).toBe(heroDescription);
  expect(container.textContent).not.toMatch(
    /SCORE vs CONCEPT|PROCESS|BENEFIT|SAMPLE REPORT|무료/,
  );
  expect(container.textContent?.match(/점수 말고/g)).toHaveLength(1);

  const header = within(screen.getByRole("banner"));
  expect(
    header.getByRole("link", { name: "로그인" }).getAttribute("href"),
  ).toBe("/login");
  expect(header.queryByRole("link", { name: "회원가입" })).toBeNull();
  expect(
    header.getByRole("link", { name: "수학 개념 체커" }).getAttribute("href"),
  ).toBe("/");

  const signupLinks = screen.getAllByRole("link", {
    name: "가입하고 진단 시작",
  });
  expect(signupLinks.map((link) => link.getAttribute("href"))).toEqual([
    "/signup",
    "/signup",
  ]);
  expect(
    screen.getByRole("link", { name: "리포트 예시 보기" }).getAttribute("href"),
  ).toBe("#sample-report");
  const footer = within(screen.getByRole("contentinfo"));
  expect(footer.getByText("수학 개념 체커")).toBeTruthy();
  expect(
    footer
      .getByRole("link", { name: "개인정보 처리 안내" })
      .getAttribute("href"),
  ).toBe("/privacy");
  expect(
    footer
      .getByRole("link", { name: "alsrl0023@naver.com" })
      .getAttribute("href"),
  ).toBe("mailto:alsrl0023@naver.com");

  const flow = screen.getByRole("list", { name: "진단 흐름" });
  expect(flow.tagName).toBe("OL");
  expect(
    within(flow)
      .getAllByRole("listitem")
      .map((step) => step.textContent),
  ).toEqual([
    "단원 고르기",
    "→1단계 문제",
    "→맞힌 개념만 2단계 심화",
    "→리포트",
  ]);

  const hero = screen.getByRole("region", { name: "서비스 소개" });
  const mascot = hero.querySelector(".mascot-waving");
  expect(mascot?.getAttribute("aria-hidden")).toBe("true");
  expect(mascot?.querySelector("img")?.getAttribute("alt")).toBe("");
  expect(hero.querySelector("img.hero-books")?.getAttribute("src")).toContain(
    "books.webp",
  );
  expect(hero.querySelector('img[src*="laptop-learning-map"]')).toBeNull();
  expect(screen.queryByRole("complementary", { name: "시안 선택" })).toBeNull();
  expect(screen.queryByRole("button", { name: "다음 슬라이드" })).toBeNull();
});

test("승인 문항은 고른 오답 ①과 정답 ②를 글자로 보이고 정답 이유를 알려 준다", () => {
  render(<LandingPage />);
  const problem = screen.getByRole("article", { name: "예시 문제" });
  expect(
    within(problem).getByText("중1 · 방정식과 항등식의 구별"),
  ).toBeTruthy();
  expect(
    within(problem).getByText("다음 등식에 대한 설명으로 옳은 것은?"),
  ).toBeTruthy();
  expect(problem.querySelector(".katex annotation")?.textContent).toBe(
    "2(x+3)=2x+6",
  );
  const choices = within(problem).getAllByRole("listitem");
  expect(choices).toHaveLength(3);
  expect(choices[0].classList.contains("report-choice-wrong")).toBe(true);
  expect(within(choices[0]).getByText("고른 답 ✗")).toBeTruthy();
  expect(choices[1].classList.contains("report-choice-correct")).toBe(true);
  expect(within(choices[1]).getByText("정답 ✓")).toBeTruthy();
  expect(choices[2].querySelector(".report-choice-label")).toBeNull();
  expect(choices.some((choice) => choice.hasAttribute("data-selected"))).toBe(
    false,
  );
  const answer = problem.parentElement?.querySelector(".problem-answer");
  expect(answer?.textContent).toMatch(/^정답은 ②예요\./);
  expect(answer?.textContent).toMatch(
    /에 어떤 수를 넣어도 성립하니까 항등식이에요\.$/,
  );
  expect(answer?.querySelector(".katex annotation")?.textContent).toBe("x");
  expect(
    screen.getByText(
      "이렇게 생각했을 수 있어요: 문자가 들어 있으면 모두 방정식이라고요.",
    ),
  ).toBeTruthy();
});

test("채점표는 맞음 7개와 틀림 3개를 개념 번호로 연결한다", () => {
  render(<LandingPage />);
  expect(screen.getByText("점수로 보면")).toBeTruthy();
  expect(screen.getByText("개념으로 보면")).toBeTruthy();
  const scoreList = screen.getByRole("list", { name: "문항별 채점 결과" });
  expect(
    Array.from(
      scoreList.querySelectorAll(".score-cell > .concept-chip"),
      (chip) => chip.textContent,
    ),
  ).toEqual(["1", "1", "2", "2", "2", "3", "3", "4", "4", "4"]);
  const scores = within(screen.getByRole("list", { name: "문항별 채점 결과" }));
  expect(scores.getAllByText(/^✓ 맞음 ·/)).toHaveLength(7);
  expect(scores.getAllByText(/^✗ 틀림 · 방정식과 항등식의 구별$/)).toHaveLength(
    3,
  );
  const legendList = screen.getByRole("list", {
    name: "개념별 문항과 이해 단계",
  });
  const legend = within(legendList);
  expect(legend.getByText("8·9·10번")).toBeTruthy();
  expect(
    Array.from(
      legendList.querySelectorAll(".concept-chip"),
      (chip) => chip.textContent,
    ),
  ).toEqual(["1", "2", "3", "4"]);
  expect(legend.getByText("아직 이해 못 함")).toBeTruthy();
  // The comparison shows stage badges only; bars belong to the report.
  expect(legend.queryAllByRole("progressbar")).toHaveLength(0);
  expect(document.querySelector(".score-link")?.textContent).toBe(
    "→ 4 방정식과 항등식의 구별",
  );
  expect(
    screen.getByText("8·9·10번은 모두 '방정식과 항등식의 구별'이에요."),
  ).toBeTruthy();
  const bars = screen.getAllByRole("progressbar", {
    name: "등식의 뜻 이해 단계: 깊이 이해",
  });
  expect(bars).toHaveLength(1);
  expect(bars[0].getAttribute("aria-valuemax")).toBe("3");
});

test("예시 리포트는 단원 단계 한 번과 오개념·학습 방향을 표시한다", () => {
  render(<LandingPage />);
  const sample = screen.getByRole("region", {
    name: "다음에 공부할 개념을 찾아봐요.",
  });
  const report = within(sample);
  expect(report.getByText("중1 · 문자의 사용과 식")).toBeTruthy();
  // Same section names as the real report (report-summary.tsx).
  expect(report.getAllByRole("heading", { name: "단원 이해" })).toHaveLength(1);
  expect(
    report.getByRole("heading", { name: "방정식과 항등식의 구별" }),
  ).toBeTruthy();
  expect(
    report.getAllByRole("progressbar", { name: "단원 이해 단계: 기본 이해" }),
  ).toHaveLength(1);
  expect(report.getByText("이렇게 생각했을 수 있어요")).toBeTruthy();
  expect(report.getByText("다음 학습 방향")).toBeTruthy();
  expect(sample.textContent).not.toMatch(/단원 이해도|추정 오개념/);
  expect(
    report.getByText(
      "문자가 들어 있으면 모두 방정식이라고 생각했을 수 있어요.",
    ),
  ).toBeTruthy();
  const nextSteps = report.getByText("다음 학습 방향").nextElementSibling;
  expect(nextSteps?.textContent).toMatch(
    /에 여러 수를 넣어 두 식이 항상 같은지 확인해 보세요\.$/,
  );
  expect(nextSteps?.querySelector(".katex annotation")?.textContent).toBe("x");
  expect(sample.textContent).not.toMatch(/\d+\s*(?:%|점)/);
  expect(sample.textContent).not.toContain("아직 미이해");
  for (const bar of report.getAllByRole("progressbar")) {
    expect(bar.getAttribute("aria-valuetext")).not.toMatch(/[%\d]/);
  }
});
