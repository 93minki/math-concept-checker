import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { Banner } from "@astryxdesign/core/Banner";
import { Button } from "@astryxdesign/core/Button";
import { expect, test, type Page } from "@playwright/test";
import type { ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import StatusScreen from "../src/components/status-screen";
import Notice from "../src/app/(protected)/diagnoses/[id]/notice";
import { ReportsFailed } from "../src/app/(protected)/reports/reports";
import {
  AccountGroup,
  PasswordRow,
  SecurityGroup,
} from "../src/app/(protected)/account/account-view";
import { measureTextContrast } from "./indicator-contrast";

// Plan #60 F4: the shared `[role="alert"]` rule (globals.css) paints the
// error tint with its paired text token. Every screen's error notice is
// rendered here with that screen's styles and measured in light and dark:
// all of its text reads at 4.5:1 on what is painted behind it.
const read = (path: string) => readFileSync(resolve(path), "utf8");
const base = [
  "node_modules/@astryxdesign/core/src/reset.css",
  "node_modules/@astryxdesign/core/dist/astryx.css",
  "src/themes/concept/concept.css",
  "src/app/globals.css",
  "src/app/(protected)/learning-map.css",
  "src/app/(protected)/history/history.css",
  "src/app/(protected)/reports/reports.css",
  "src/app/(protected)/account/account.css",
]
  .map(read)
  .join("\n");

test("공통 alert 글자색은 바탕과 짝인 토큰이다", () => {
  const rule = read("src/app/globals.css").match(
    /\[role="alert"\]:not\(:has\(\.astryx-banner\)\):not\(\.astryx-banner \*\) \{([^}]*)\}/,
  );
  expect(rule?.[1]).toContain("background: var(--color-error-muted)");
  expect(rule?.[1]).toContain("color: var(--color-on-error-muted)");
});

const retry = <Button label="다시 시도" variant="primary" size="lg" />;
const screens: { name: string; markup: ReactNode }[] = [
  {
    name: "로그인·가입·가입 완료 (Banner)",
    markup: (
      <div className="auth-page">
        <Banner
          status="error"
          title="이메일 또는 비밀번호가 맞지 않아요."
          role="alert"
        />
      </div>
    ),
  },
  {
    name: "풀이·리포트 (Notice)",
    markup: (
      <main className="study-page">
        <Notice role="alert">
          진단을 불러오지 못했어요. 새로고침해 주세요.
        </Notice>
        <Notice role="alert">
          <p>리포트를 불러오지 못했어요. 다시 시도해 주세요.</p>
        </Notice>
      </main>
    ),
  },
  {
    name: "오류 신고 대화 상자",
    markup: (
      <main className="study-page">
        <p role="alert" className="report-error">
          신고하지 못했어요. 잠시 뒤 다시 보내 주세요.
        </p>
      </main>
    ),
  },
  {
    name: "학습 지도",
    markup: (
      <main className="study-page home-page">
        <p className="start-error" role="alert">
          <span>진단을 시작하지 못했어요. 다시 시도해 주세요.</span>
        </p>
        <div role="alert" className="units-error">
          <StatusScreen
            mood="thinking"
            title="단원을 불러오지 못했어요"
            description="인터넷 연결을 확인하고 다시 시도해 주세요."
            compact
            actions={retry}
          />
        </div>
      </main>
    ),
  },
  {
    name: "지난 기록",
    markup: (
      <main className="study-page">
        <div className="history-view">
          <div className="hv-error" role="alert">
            <StatusScreen
              mood="thinking"
              title="지난 기록을 불러오지 못했어요"
              description="잠시 뒤 다시 시도해 주세요."
              compact
              actions={retry}
            />
          </div>
        </div>
      </main>
    ),
  },
  {
    name: "내 신고",
    markup: (
      <main className="study-page">
        <div className="history-view rv">
          <ReportsFailed hint="잠시 뒤 다시 시도해 주세요." />
        </div>
      </main>
    ),
  },
  {
    name: "내 정보·관리자 목록",
    markup: (
      <main className="study-page">
        <div className="history-view ac">
          <AccountGroup state={{ kind: "failed", reason: "offline" }} />
          <SecurityGroup
            state={{
              kind: "ready",
              info: { email: "a@example.test", createdAt: "", kakao: false },
            }}
            signOutError="로그아웃하지 못했어요. 다시 시도해 주세요."
            password={
              <PasswordRow
                email="a@example.test"
                open
                values={{ current: "a", password: "bbbbbb", repeat: "bbbbbb" }}
                error="failed"
                done={false}
              />
            }
          />
        </div>
        <div className="admin-stack">
          <p role="alert">신고 목록을 불러오지 못했어요.</p>
          <Banner
            status="error"
            title="수정안을 저장하지 못했어요."
            role="alert"
          />
        </div>
      </main>
    ),
  },
];

async function show(page: Page, markup: string, theme: "light" | "dark") {
  await page.emulateMedia({ colorScheme: theme });
  await page.setContent(
    `<meta name="viewport" content="width=device-width, initial-scale=1"><style>${base}</style><body style="background:var(--color-background-body)"><div data-astryx-theme="concept" style="display:contents">${markup}</div></body>`,
  );
  await page.evaluate((mode) => {
    document.documentElement.dataset.theme = mode;
  }, theme);
}

for (const theme of ["light", "dark"] as const)
  for (const screen of screens)
    test(`${theme} ${screen.name} 오류 안내는 4.5:1 이상이다`, async ({
      page,
    }) => {
      await show(page, renderToStaticMarkup(screen.markup), theme);
      const marked = await page.evaluate(() => {
        let count = 0;
        for (const alert of document.querySelectorAll('[role="alert"]'))
          for (const element of [alert, ...alert.querySelectorAll("*")]) {
            const own = [...element.childNodes].some(
              (node) =>
                node.nodeType === Node.TEXT_NODE && node.textContent?.trim(),
            );
            if (own && element.getBoundingClientRect().width > 0) {
              element.setAttribute("data-alert-text", "");
              count++;
            }
          }
        return count;
      });
      expect(marked).toBeGreaterThan(0);
      const results = await page
        .locator("[data-alert-text]")
        .evaluateAll(measureTextContrast);
      for (const result of results)
        expect(
          result.contrast,
          `${screen.name} ${result.text} on ${result.background}`,
        ).toBeGreaterThanOrEqual(4.5);
    });
