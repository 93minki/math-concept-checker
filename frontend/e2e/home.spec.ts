import { expect, test } from "@playwright/test";
import {
  measureIndicatorContrast,
  measureTextContrast,
} from "./indicator-contrast";

test("로그아웃 사용자는 /에서 랜딩을 본다", async ({ page }) => {
  await page.goto("/");
  await expect(page).toHaveURL(/\/$/);
  await expect(
    page.getByRole("heading", { name: "점수 말고, 개념을 확인해요" }),
  ).toBeVisible();
  await expect(
    page.getByRole("heading", { name: "리포트 예시" }),
  ).toBeVisible();
  await expect(
    page.getByRole("progressbar", {
      name: "단원 이해 단계: 기본 이해",
    }),
  ).toBeVisible();
  await page.locator("header").getByRole("link", { name: "로그인" }).click();
  await expect(page).toHaveURL(/\/login$/);
  await expect(
    page.getByRole("heading", { level: 1, name: "로그인" }),
  ).toBeVisible();
});

for (const colorScheme of ["light", "dark"] as const) {
  test(`${colorScheme} 랜딩 1280·360·320px에서 본문과 히어로 버튼 글자가 넘치지 않는다`, async ({
    page,
  }, info) => {
    const widths = info.project.name === "mobile" ? [360, 320] : [1280];
    for (const width of widths) {
      await page.setViewportSize({ width, height: 800 });
      await page.emulateMedia({ colorScheme });
      await page.goto("/");
      await page.evaluate(() => document.fonts.ready);
      const hero = page.getByRole("region", { name: "서비스 소개" });
      await expect(hero.getByRole("link")).toHaveCount(2);
      const sizes = await hero
        .locator(".hero-button-label")
        .evaluateAll((labels) =>
          labels.map((label) => {
            const button = label.closest("a");
            const box = button?.getBoundingClientRect();
            return {
              scrollWidth: label.scrollWidth,
              clientWidth: label.clientWidth,
              bounds: label.getBoundingClientRect().toJSON(),
              buttonWidth: box?.width ?? 0,
              buttonTop: box?.top ?? 0,
              buttonBottom: box?.bottom ?? 0,
            };
          }),
        );
      expect(sizes).toHaveLength(2);
      for (const size of sizes) {
        expect(size.clientWidth).toBeGreaterThan(0);
        expect(size.scrollWidth).toBeLessThanOrEqual(size.clientWidth);
        expect(size.clientWidth).toBeLessThan(size.buttonWidth);
      }
      if (width < 600) {
        expect(sizes[1].buttonTop).toBeGreaterThanOrEqual(
          sizes[0].buttonBottom,
        );
        expect(sizes[0].buttonWidth).toBe(sizes[1].buttonWidth);
      }
      expect(
        await page.evaluate(
          () =>
            document.documentElement.scrollWidth -
            document.documentElement.clientWidth,
        ),
      ).toBeLessThanOrEqual(0);
      await expect(page.locator(".problem-equation .katex")).toHaveCSS(
        "color",
        "rgb(17, 17, 17)",
      );
      const stageLabel = page
        .getByRole("list", { name: "개념별 문항과 이해 단계" })
        .getByText("아직 이해 못 함", { exact: true });
      expect(
        await stageLabel.evaluate(
          (label) => label.scrollWidth - label.clientWidth,
        ),
      ).toBeLessThanOrEqual(0);
      const flow = await page
        .getByRole("list", { name: "진단 흐름" })
        .getByRole("listitem")
        .evaluateAll((steps) => ({
          rows: new Set(steps.map((step) => step.getBoundingClientRect().top))
            .size,
          fontSizes: steps.map((step) =>
            parseFloat(getComputedStyle(step).fontSize),
          ),
        }));
      // Phones may wrap the flow onto two lines, never shrink it below 13px.
      expect(flow.rows).toBeLessThanOrEqual(width < 600 ? 2 : 1);
      for (const size of flow.fontSizes)
        expect(size).toBeGreaterThanOrEqual(13);

      const footerLinks = await page
        .getByRole("contentinfo")
        .getByRole("link")
        .evaluateAll((links) =>
          links.map((link) => link.getBoundingClientRect().height),
        );
      expect(footerLinks).toHaveLength(2);
      for (const height of footerLinks)
        expect(height).toBeGreaterThanOrEqual(44);

      // Concepts are numbered chips in one color; stage colors stay on stages.
      const chips = await page
        .locator(
          ".score-cell > .concept-chip, .comparison-concepts .concept-chip",
        )
        .evaluateAll(measureTextContrast);
      expect(chips).toHaveLength(14);
      expect(new Set(chips.map(({ text }) => text.join(","))).size).toBe(1);
      for (const chip of chips)
        expect(chip.contrast).toBeGreaterThanOrEqual(4.5);
      const pills = await page
        .locator(".landing-guide > span, .sample-unit")
        .evaluateAll(measureTextContrast);
      expect(pills).toHaveLength(4);
      for (const pill of pills)
        expect(pill.contrast).toBeGreaterThanOrEqual(4.5);
      await expect(page.locator(".score-link")).toBeVisible({
        visible: width < 600,
      });

      const bars = await page
        .locator(".landing .stage-progress .astryx-progress-bar-fill")
        .evaluateAll(measureIndicatorContrast);
      expect(bars).toHaveLength(5);
      for (const bar of bars) {
        expect(bar.backgroundContrast).toBeGreaterThanOrEqual(3);
        expect(bar.trackContrast).toBeGreaterThanOrEqual(3);
      }

      // Choice content sits in the middle of its box, and the number sits on
      // the first text line (user 2026-12-30: both rode high in the box).
      const choiceOffsets = await page
        .locator(".landing-problem .choice")
        .evaluateAll((nodes) =>
          nodes.map((node) => {
            const box = node.getBoundingClientRect();
            const style = getComputedStyle(node);
            const kids = [...node.children].map((kid) =>
              kid.getBoundingClientRect(),
            );
            const top = Math.min(...kids.map((kid) => kid.top));
            const bottom = Math.max(...kids.map((kid) => kid.bottom));
            const inner =
              box.top +
              parseFloat(style.borderTopWidth) +
              box.bottom -
              parseFloat(style.borderBottomWidth);
            const number = node
              .querySelector(".choice-number")!
              .getBoundingClientRect();
            const range = document.createRange();
            range.selectNodeContents(node.querySelector(".problem-text")!);
            const line = range.getClientRects()[0];
            return [
              Math.abs(inner - top - bottom) / 2,
              Math.abs(number.top + number.bottom - line.top - line.bottom) / 2,
            ];
          }),
        );
      expect(choiceOffsets).toHaveLength(3);
      for (const [box, line] of choiceOffsets) {
        expect(box).toBeLessThanOrEqual(1);
        expect(line).toBeLessThanOrEqual(1);
      }

      // 8·9·10 drop one line each; at 1280px the last one runs on into ④
      // alone, so ④ draws no line of its own (two lines there looked doubled).
      const drops = await page.locator(".score-missed").evaluateAll((nodes) =>
        nodes.map((node) => {
          const style = getComputedStyle(node, "::before");
          return style.content === "none"
            ? "none"
            : style.borderInlineStartWidth;
        }),
      );
      expect(drops).toEqual(Array(3).fill(width < 600 ? "none" : "2px"));
      expect(
        await page
          .locator(".comparison-concepts > li:last-child")
          .evaluate((node) => getComputedStyle(node, "::before").content),
      ).toBe("none");
      if (width < 600) {
        const separators = await page
          .locator(".landing-footer li + li")
          .evaluateAll((items) =>
            items.map((item) => getComputedStyle(item, "::before").content),
          );
        expect(separators).toEqual(["none", "none"]);
      }
    }
  });
}

test("로그아웃 상태에서 푸터의 개인정보 안내를 열 수 있다", async ({
  page,
}) => {
  await page.goto("/");
  const link = page
    .getByRole("contentinfo")
    .getByRole("link", { name: "개인정보 처리 안내" });
  await link.click();
  await expect(page).toHaveURL(/\/privacy$/);
  await expect(
    page.getByRole("heading", { level: 1, name: "개인정보 처리 안내" }),
  ).toBeVisible();
  await expect(page.getByText("동의를 거부할 수 있어요")).toBeVisible();
  await expect(page.getByRole("checkbox")).toHaveCount(0);
  await expect(
    page.getByRole("banner").getByRole("link", { name: "수학 개념 체커" }),
  ).toHaveAttribute("href", "/");
  // A short page shows no edge where the paper color ends.
  const colors = await page.evaluate(() => ({
    body: getComputedStyle(document.body).backgroundColor,
    shell: getComputedStyle(document.querySelector(".landing-shell")!)
      .backgroundColor,
  }));
  expect(colors.body).toBe(colors.shell);
  const back = page.getByRole("main").getByRole("link", {
    name: "처음 화면으로",
  });
  expect((await back.boundingBox())?.height).toBeGreaterThanOrEqual(44);
  await back.click();
  await expect(page).toHaveURL(/\/$/);
});

test("랜딩의 OG 설명과 이미지가 공개되어 있다", async ({ page, request }) => {
  await page.goto("/");
  await expect(page.locator('meta[property="og:title"]')).toHaveAttribute(
    "content",
    "점수 말고, 개념을 확인해요",
  );
  await expect(page.locator('meta[property="og:description"]')).toHaveAttribute(
    "content",
    /단원을 고르고 문제를 풀면/,
  );
  const source = await page
    .locator('meta[property="og:image"]')
    .getAttribute("content");
  expect(source).toBeTruthy();
  const url = new URL(source!);
  const image = await request.get(url.pathname + url.search, {
    maxRedirects: 0,
  });
  expect(image.status()).toBe(200);
  expect(image.headers()["content-type"]).toContain("image/png");
});

for (const route of ["/", "/login", "/signup"]) {
  test(`${route} 화면은 가로로 넘치지 않는다`, async ({ page }) => {
    await page.goto(route);
    await expect(page.locator("main")).toBeVisible();
    const overflow = await page.evaluate(
      () =>
        document.documentElement.scrollWidth -
        document.documentElement.clientWidth,
    );
    expect(overflow).toBeLessThanOrEqual(0);
    const controls = page.locator(
      "input:visible, button:visible, header .btn:visible",
    );
    for (let i = 0; i < (await controls.count()); i++) {
      const control = controls.nth(i);
      // A checkbox or radio is pressed through the label that wraps it, so
      // the touch target is that label row (user decision 2026-11-12).
      const toggle = await control.evaluate(
        (node) =>
          node instanceof HTMLInputElement &&
          (node.type === "checkbox" || node.type === "radio"),
      );
      const astryxToggle =
        toggle &&
        (await control
          .locator("xpath=ancestor::*[@data-astryx-pressable][1]")
          .count()) > 0;
      const target = astryxToggle
        ? control.locator("xpath=ancestor::*[@data-astryx-pressable][1]")
        : toggle
          ? control.locator("xpath=ancestor::label[1]")
          : control;
      const box = await target.boundingBox();
      expect(box?.height).toBeGreaterThanOrEqual(44);
    }
  });
}

test("/signup 동의 체크는 문구를 눌러도 켜진다", async ({ page }) => {
  await page.goto("/signup");
  const consent = page.getByRole("checkbox", {
    name: /개인정보 수집·이용에 동의합니다 \(필수\)/,
  });
  await expect(consent).not.toBeChecked();
  const touchTarget = consent.locator(
    "xpath=ancestor::*[@data-astryx-pressable][1]",
  );
  expect((await touchTarget.boundingBox())?.height).toBeGreaterThanOrEqual(44);
  await page.getByText("개인정보 수집·이용에 동의합니다 (필수)").click();
  await expect(consent).toBeChecked();
  await expect(page.getByRole("button", { name: "가입하기" })).toBeEnabled();
});

test("proxy 응답은 공유 캐시에 저장되지 않는다", async ({ request }) => {
  const page = await request.get("/login");
  expect(page.headers()["cache-control"]).toContain("no-store");
  const landing = await request.get("/", { maxRedirects: 0 });
  expect(landing.status()).toBe(200);
  expect(landing.headers()["cache-control"]).toContain("no-store");
  const redirect = await request.get("/history", { maxRedirects: 0 });
  expect(redirect.status()).toBeGreaterThanOrEqual(300);
  expect(redirect.status()).toBeLessThan(400);
  expect(redirect.headers()["cache-control"]).toContain("no-store");
});

test("로그아웃 사용자는 진단 화면에서 로그인으로 이동한다", async ({
  page,
}) => {
  await page.goto("/diagnoses/00000000-0000-4000-8000-000000000000");
  await expect(page).toHaveURL(/\/login$/);
});

test("로그아웃 사용자는 지난 기록에서 로그인으로 이동한다", async ({
  page,
}) => {
  await page.goto("/history");
  await expect(page).toHaveURL(/\/login$/);
});

// Before React runs, a native form submit would send the fields as a GET
// query (?email=…&password=…). With JavaScript off, the page must not let
// that happen: the submit button stays disabled and the form is POST.
for (const route of ["/login", "/signup"]) {
  test(`${route} 화면은 스크립트 실행 전에도 비밀번호를 주소로 보내지 않는다`, async ({
    browser,
  }) => {
    const context = await browser.newContext({ javaScriptEnabled: false });
    const page = await context.newPage();
    await page.goto(route);
    await expect(page.locator("form")).toHaveAttribute("method", "post");
    await expect(page.locator('button[type="submit"]')).toBeDisabled();
    await page.getByLabel("이메일").fill("leak-check@example.com");
    await page.getByLabel("비밀번호").fill("not-a-real-password");
    await page.getByLabel("비밀번호").press("Enter");
    await page.waitForTimeout(500);
    expect(page.url()).not.toContain("not-a-real-password");
    expect(page.url()).not.toContain("password=");
    await context.close();
  });
}

test("테마 선택은 새로고침 뒤에도 유지된다", async ({ page }) => {
  await page.goto("/");
  const button = page.getByRole("button", {
    name: /(?:다크|라이트) 모드로 바꾸기/,
  });
  await expect(button).toBeVisible();
  await button.click();
  const selected = await page.locator("html").getAttribute("data-theme");
  expect(["light", "dark"]).toContain(selected);
  await page.reload();
  await expect(page.locator("html")).toHaveAttribute("data-theme", selected!);
  // Astryx's root <Theme> mirrors the mode onto <html>; check both the
  // document and the theme wrapper inside <body>.
  await expect(page.locator("html")).toHaveCSS("color-scheme", selected!);
  await expect(
    page.locator('body [data-astryx-theme="concept"]').first(),
  ).toHaveCSS("color-scheme", selected!);
});

for (const scheme of ["light", "dark"] as const) {
  test(`랜딩 테마 버튼은 첫 클릭에 기기 테마(${scheme})의 반대로 바꾼다`, async ({
    page,
  }) => {
    // Re-critique F11: light ↔ dark only, from the theme on screen.
    await page.emulateMedia({ colorScheme: scheme });
    await page.goto("/");
    const other = scheme === "light" ? "dark" : "light";
    const button = page.getByRole("button", {
      name: other === "dark" ? "다크 모드로 바꾸기" : "라이트 모드로 바꾸기",
    });
    await expect(button).toBeEnabled();
    // Nothing stored yet: the device decides what is on screen.
    await expect(page.locator("html")).not.toHaveAttribute("data-theme", /./);
    await button.click();
    await expect(page.locator("html")).toHaveAttribute("data-theme", other);
    await expect(page.locator("html")).toHaveCSS("color-scheme", other);
    await page
      .getByRole("button", {
        name: scheme === "dark" ? "다크 모드로 바꾸기" : "라이트 모드로 바꾸기",
      })
      .click();
    await expect(page.locator("html")).toHaveAttribute("data-theme", scheme);
    await expect(
      page.getByRole("button", { name: "시스템 설정 따르기" }),
    ).toHaveCount(0);
  });
}

for (const route of ["/", "/login", "/signup"]) {
  test(`${route}에서 외부 Google 글꼴을 요청하지 않는다`, async ({ page }) => {
    const requests: string[] = [];
    page.on("request", (request) => {
      const url = new URL(request.url());
      if (
        url.hostname === "fonts.googleapis.com" ||
        url.hostname === "fonts.gstatic.com"
      )
        requests.push(url.hostname);
    });
    await page.goto(route);
    await page.evaluate(() => document.fonts.ready);
    expect(requests).toEqual([]);
  });
}

test("로그아웃 사용자는 내 정보에서 로그인으로 이동한다", async ({ page }) => {
  await page.goto("/account");
  await expect(page).toHaveURL(/\/login$/);
});

test("시스템 다크와 라이트 쿠키에서 첫 HTML은 라이트다", async ({
  browser,
  baseURL,
}) => {
  if (!baseURL) throw new Error("E2E baseURL이 필요해요");
  const context = await browser.newContext({ baseURL, colorScheme: "dark" });
  try {
    await context.addCookies([{ name: "theme", value: "light", url: baseURL }]);
    const page = await context.newPage();
    const response = await page.goto("/login");
    expect(response).not.toBeNull();
    const html = await response!.text();
    expect(html.match(/<html\b[^>]*>/i)?.[0]).toMatch(/data-theme="light"/);
    await expect(page.locator("html")).toHaveAttribute("data-theme", "light");
  } finally {
    await context.close();
  }
});

for (const route of ["/reports", "/admin/reports"]) {
  test(`로그아웃 사용자는 ${route}에서 로그인으로 이동한다`, async ({
    page,
  }) => {
    await page.goto(route);
    await expect(page).toHaveURL(/\/login$/);
  });
}
