import { expect, test, type Locator, type Page } from "@playwright/test";
import {
  login,
  noHorizontalOverflow,
  requiredEnv,
  unitGrade,
  unitName,
} from "./helpers";

function unitNode(page: Page) {
  return page.getByRole("button", {
    name: new RegExp(`^\\d+\\. ${unitName}, `),
  });
}
function unitPanel(page: Page) {
  return page.getByRole("region", { name: "단원 내용" });
}
async function start(page: Page) {
  const waiting = page.waitForResponse(
    (response) =>
      response.url().endsWith("/diagnoses") &&
      response.request().method() === "POST",
  );
  await page.getByRole("tab", { name: unitGrade, exact: true }).click();
  const node = unitNode(page);
  await expect(node).toBeVisible();
  const rows = page.locator(".learning-row");
  expect(await rows.count()).toBeGreaterThan(0);
  for (const row of await rows.all()) {
    const node = row.locator(".path-node");
    await expect(node).toBeVisible();
    await expect(node).toHaveAttribute("aria-label", /, .+/);
  }
  await node.click();
  const card = unitPanel(page);
  await noHorizontalOverflow(page);
  await expect(card.locator(".learning-state")).toBeVisible();
  await expect(
    // The main action (or a low result's "결과 보기") leads the actions.
    card.locator(".learning-actions > .astryx-button").first(),
  ).toBeVisible();
  if (await card.getByRole("link", { name: "이어서 풀기" }).isVisible()) {
    // "처음부터 다시 풀기" asks once in a dialog (re-critique F2, F23).
    await card.getByRole("button", { name: "처음부터 다시 풀기" }).click();
    const dialog = page.getByRole("dialog", { name: "처음부터 다시 풀까요?" });
    await expect(dialog).toContainText("지금 풀던 진단은 중단돼요.");
    await dialog.getByRole("button", { name: "새로 시작하기" }).click();
  } else {
    await card
      .getByRole("button", { name: /^(진단 시작하기|다시 진단하기)$/ })
      .click();
  }
  const response = await waiting;
  if (response.status() === 409) {
    // A region inside the unit details, not a dialog (plan #56 F21).
    const conflict = page.getByRole("region", { name: "진행 중인 진단" });
    await expect(conflict).toBeInViewport();
    await conflict.getByRole("button", { name: "새로 시작하기" }).click();
  } else expect(response.status()).toBe(201);
  await expect(page).toHaveURL(/\/diagnoses\/[0-9a-f-]+$/);
  await expect(page.locator(".question")).toBeVisible();
}
/** "기본 문제 3번 / 16": the question title (plan #64), as "3 / 16". */
function progress(page: Page) {
  return page.locator("#sv-question-title");
}
async function position(page: Page) {
  const text = await progress(page).innerText();
  const match = text.match(/(\d+)번\s*\/\s*(\d+)$/);
  if (!match) throw new Error(`문제 번호를 읽지 못했어요: ${text}`);
  return `${match[1]} / ${match[2]}`;
}
async function countQuestions(page: Page) {
  await expect(progress(page)).toHaveText(/ 1번\s*\/\s*\d+$/);
  const match = (await position(page)).match(/^1 \/ (\d+)$/);
  if (!match) throw new Error("문제 수를 읽지 못했어요");
  const count = Number(match[1]);
  expect(count).toBeGreaterThan(0);
  return count;
}
async function documentY(locator: Locator) {
  const box = await locator.boundingBox();
  if (!box) throw new Error("요소의 위치를 읽지 못했어요");
  const scrollY = await locator.page().evaluate(() => window.scrollY);
  return box.y + scrollY;
}
async function solve(page: Page) {
  const count = await countQuestions(page);
  const bodies: string[] = [];
  const answerTypes: ("choice" | "written")[] = [];
  for (let i = 0; i < count; i++) {
    await expect(progress(page)).toHaveText(
      new RegExp(` ${i + 1}번\\s*/\\s*${count}$`),
    );
    await noHorizontalOverflow(page);
    // Fractions (\dfrac) in the body or choices must not get a vertical
    // scrollbar or be clipped (2026-11-11 manual check).
    expect(
      await page
        .locator(".question, .choice > .math-text")
        .evaluateAll(
          (nodes) =>
            nodes.filter((node) => node.scrollHeight > node.clientHeight)
              .length,
        ),
    ).toBe(0);
    // Submit sits in place of "다음" on the last question only (user decision A).
    const last = i === count - 1;
    await expect(
      page.getByRole("button", { name: "다음", exact: true }),
    ).toHaveCount(last ? 0 : 1);
    await expect(
      page.getByRole("button", { name: "제출하기", exact: true }),
    ).toHaveCount(last ? 1 : 0);
    // Cannot move on (or submit) before answering (user decision 2026-11-11).
    const forward = page.getByRole("button", {
      name: last ? "제출하기" : "다음",
      exact: true,
    });
    await expect(forward).toBeDisabled();
    // The nav row must not move when answering/saving (2026-11-11 manual check).
    // Document Y (viewport y + scrollY) stays the same when the page scrolls.
    const navBefore = await documentY(forward);
    bodies.push(await page.locator(".question").innerText());
    const radio = page.getByRole("radio").first();
    if (await radio.count()) {
      answerTypes.push("choice");
      await radio.focus();
      await radio.press("Space");
    } else {
      answerTypes.push("written");
      await page.getByLabel("풀이와 답").fill("풀이와 답이에요");
    }
    await expect(page.getByText("저장됨", { exact: true })).toBeVisible();
    await expect(forward).toBeEnabled();
    expect(await documentY(forward)).toBe(navBefore);
    if (i < count - 1)
      await page.getByRole("button", { name: "다음", exact: true }).click();
  }
  return { bodies, answerTypes };
}
async function submit(page: Page, stage: 1 | 2) {
  const waiting = page.waitForResponse(
    (response) =>
      response.url().endsWith(`/stages/${stage}/submit`) &&
      response.request().method() === "POST",
  );
  await page.getByRole("button", { name: "제출하기", exact: true }).click();
  const dialog = page.getByRole("dialog", {
    name: stage === 1 ? "기본 문제를 제출할까요?" : "심화 문제를 제출할까요?",
  });
  await expect(dialog).toBeInViewport();
  await dialog.getByRole("button", { name: "제출할게요" }).click();
  const response = await waiting;
  expect(response.status()).toBe(200);
  return response.json() as Promise<{ status: "stage2" | "completed" }>;
}

async function openHistory(page: Page, diagnosisId: string) {
  // A phone hides the tab bar while the written answer has focus (plan #64
  // F17, the keyboard is up), so close it first as a student would.
  await page.evaluate(() =>
    (document.activeElement as HTMLElement | null)?.blur(),
  );
  // The solve screen dropped its own link; the shared header carries it.
  const link = page
    .getByRole("navigation", { name: "주 메뉴" })
    .getByRole("link", { name: "지난 기록", exact: true });
  await expect(link).toBeVisible();
  await link.click();
  await expect(page).toHaveURL(/\/history$/);
  await expect(
    page.getByRole("heading", { name: "지난 기록", exact: true }),
  ).toBeVisible();
  // One card per unit, most recent activity first: the diagnosis we just
  // touched heads the first card (plan #58, mockup A). The "풀던 단원" band
  // above the cards may link to it too, so look inside the cards.
  const entry = page.locator(`.hv-cards a[href="/diagnoses/${diagnosisId}"]`);
  await expect(
    page.locator('.hv-cards a[href^="/diagnoses/"]').first(),
  ).toHaveAttribute("href", `/diagnoses/${diagnosisId}`);
  await expect(entry).toBeInViewport();
  await noHorizontalOverflow(page);
  return entry;
}
const diagnosisId = (page: Page) =>
  new URL(page.url()).pathname.split("/").pop() ?? "";

test("진단을 이어 풀고 리포트를 확인한 뒤 다른 변형을 받는다", async ({
  page,
}) => {
  await login(
    page,
    requiredEnv("E2E_USER_A_EMAIL"),
    requiredEnv("E2E_USER_A_PASSWORD"),
  );
  await noHorizontalOverflow(page);
  await start(page);
  const first = await solve(page);
  await page.getByRole("link", { name: "단원 선택으로", exact: true }).click();
  await unitNode(page).click();
  await noHorizontalOverflow(page);
  await unitPanel(page).getByRole("link", { name: "이어서 풀기" }).click();
  // Re-critique F9: all answered, so it opens on the last question (where
  // 제출하기 is); walk back to check every kept answer.
  const total = first.answerTypes.length;
  await expect(progress(page)).toHaveText(
    new RegExp(` ${total}번\\s*/\\s*${total}$`),
  );
  for (let i = total - 1; i >= 0; i--) {
    await noHorizontalOverflow(page);
    if (first.answerTypes[i] === "choice")
      await expect(page.getByRole("radio").first()).toBeChecked();
    else
      await expect(page.getByLabel("풀이와 답")).toHaveValue("풀이와 답이에요");
    if (i > 0)
      await page.getByRole("button", { name: "이전", exact: true }).click();
  }
  for (let i = 1; i < total; i++)
    await page.getByRole("button", { name: "다음", exact: true }).click();
  const submitted = await submit(page, 1);
  if (submitted.status === "stage2") {
    // Plan #64 F10, re-critique F2: the graded card, then "심화 시작".
    const passed = page.getByRole("heading", {
      name: "기본 문제 채점이 끝났어요",
    });
    await expect(passed).toBeInViewport();
    await expect(passed).toBeFocused();
    await page.getByRole("button", { name: "심화 시작" }).click();
    await expect(
      page.getByRole("heading", { name: /^심화 문제 \d+번$/ }),
    ).toBeFocused();
    await solve(page);
    expect((await submit(page, 2)).status).toBe("completed");
  } else expect(submitted.status).toBe("completed");
  await expect(
    page.getByRole("heading", { name: "이해도 리포트" }),
  ).toBeVisible();
  await expect(
    page.getByRole("heading", { name: "다음 학습 방향" }),
  ).toBeVisible();
  await expect(
    page.getByRole("heading", { name: "문제별 결과" }),
  ).toBeVisible();
  await noHorizontalOverflow(page);
  // Plan #66 F1: just submitted, the way back is 단원 선택으로 and the
  // page ends with the next thing to do.
  await expect(page.locator("a.sv-back")).toHaveText("단원 선택으로");
  await expect(
    page
      .getByRole("region", { name: "리포트 끝" })
      .getByRole("link", { name: "다음 단원 고르기" }),
  ).toBeVisible();
  // One paragraph, or numbered steps (F9).
  const nextSteps = page.locator(".rp-next");
  // textContent, the same reading toHaveText compares (innerText adds the
  // heading's line breaks, so the same text failed after the reload).
  const text = (await nextSteps.textContent()) ?? "";
  expect(text.length).toBeGreaterThan(0);
  await page.reload();
  await expect(nextSteps).toHaveText(text);
  // F-10: the finished diagnosis is in the history list and reopens with its
  // report and stored math rendered by KaTeX.
  const finishedId = diagnosisId(page);
  const finished = await openHistory(page, finishedId);
  // A finished row shows its unit stage, or "완료 · 리포트 아직 없음"
  // (F1, re-critique F2), and when it ended (re-critique F3).
  await expect(finished).toContainText(
    /깊이 이해|기본 이해|아직 이해 못 함|완료 · 리포트 아직 없음/,
  );
  await expect(finished).toContainText(/끝냄/);
  await finished.click();
  await expect(page).toHaveURL(new RegExp(`/diagnoses/${finishedId}$`));
  await expect(
    page.getByRole("heading", { name: "이해도 리포트" }),
  ).toBeVisible();
  await expect(
    page.getByRole("heading", { name: "문제별 결과" }),
  ).toBeVisible();
  await expect(page.locator(".katex").first()).toBeVisible();
  await expect(page.getByText("수식을 표시하지 못했어요")).toHaveCount(0);
  await noHorizontalOverflow(page);
  // Re-critique F5: the report belongs to "지난 기록" in the menu, and its
  // link goes back to the list it was opened from.
  const menu = page.getByRole("navigation", { name: "주 메뉴" });
  await expect(
    menu.getByRole("link", { name: "지난 기록", exact: true }),
  ).toHaveAttribute("aria-current", "page");
  await page.locator("a.sv-back", { hasText: "지난 기록" }).click();
  await expect(page).toHaveURL(/\/history$/);
  await expect(
    page.locator(`.hv-cards a[href="/diagnoses/${finishedId}"]`),
  ).toBeFocused();
  await menu.getByRole("link", { name: "학습하기", exact: true }).click();
  await expect(page).toHaveURL(/\/$/);
  await start(page);
  for (let i = 0; i < first.bodies.length; i++) {
    await expect(progress(page)).toHaveText(
      new RegExp(` ${i + 1}번\\s*/\\s*${first.bodies.length}$`),
    );
    await noHorizontalOverflow(page);
    expect(await page.locator(".question").innerText()).not.toBe(
      first.bodies[i],
    );
    // "다음" stays disabled until the question is answered.
    const radio = page.getByRole("radio").first();
    if (await radio.count()) {
      await radio.focus();
      await radio.press("Space");
    } else await page.getByLabel("풀이와 답").fill("풀이와 답이에요");
    if (i < first.bodies.length - 1)
      await page.getByRole("button", { name: "다음", exact: true }).click();
  }
  // F-10: an in-progress diagnosis opens from the list and continues.
  const runningId = diagnosisId(page);
  const running = await openHistory(page, runningId);
  // The status is inside the link's name (plan #58 F12).
  await expect(running).toContainText("진행 중");
  // The "풀던 단원" band leads to the newest diagnosis in progress (F9).
  await expect(
    page
      .getByRole("region", { name: "이어서 풀기" })
      .getByRole("link", { name: /이어서 풀기/ }),
  ).toHaveAttribute("href", `/diagnoses/${runningId}`);
  await running.click();
  await expect(page).toHaveURL(new RegExp(`/diagnoses/${runningId}$`));
  // Every question was answered: it opens on the last one (re-critique F9).
  await expect(progress(page)).toHaveText(/ (\d+)번\s*\/\s*\1$/);
});
