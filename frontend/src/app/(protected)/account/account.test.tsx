import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import { renderToString } from "react-dom/server";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import Account from "./account";
import { PasswordRow } from "./account-view";
import PrivacyConsent from "@/app/privacy-consent";

const mock = vi.hoisted(() => ({
  getUser: vi.fn(),
  signIn: vi.fn(),
  update: vi.fn(),
  signOut: vi.fn(),
  remove: vi.fn(),
  push: vi.fn(),
  refresh: vi.fn(),
}));
vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: mock.push, refresh: mock.refresh }),
}));
vi.mock("@/lib/supabase/client", () => ({
  createClient: () => ({
    auth: {
      getUser: mock.getUser,
      signInWithPassword: mock.signIn,
      updateUser: mock.update,
      signOut: mock.signOut,
    },
  }),
}));
vi.mock("@/lib/diagnosis-api", () => ({ deleteAccount: mock.remove }));

const user = (provider: string) => ({
  data: {
    user: {
      email: "student@example.test",
      created_at: "2026-01-02T00:00:00Z",
      app_metadata: { provider },
    },
  },
  error: null,
});

beforeEach(() => {
  vi.resetAllMocks();
  mock.getUser.mockResolvedValue(user("email"));
  mock.signIn.mockResolvedValue({ error: null });
  mock.update.mockResolvedValue({ error: null });
  mock.signOut.mockResolvedValue({ error: null });
  mock.remove.mockResolvedValue(undefined);
  HTMLDialogElement.prototype.showModal = function () {
    this.open = true;
  };
  HTMLDialogElement.prototype.close = function () {
    this.open = false;
  };
});
afterEach(cleanup);
async function page() {
  render(<Account />);
  await screen.findByText("student@example.test");
}
const field = (name: string) =>
  screen.getByLabelText(name, { exact: true }) as HTMLInputElement;
const submit = () => screen.getByRole("button", { name: "변경" });
const describedBy = (element: HTMLElement) =>
  (element.getAttribute("aria-describedby") ?? "")
    .split(" ")
    .filter(Boolean)
    .map((id) => document.getElementById(id)?.textContent);
function openForm() {
  fireEvent.click(screen.getByRole("button", { name: "비밀번호 바꾸기" }));
}
function fill(repeat = "new-password") {
  fireEvent.change(field("현재 비밀번호"), {
    target: { value: "old-password" },
  });
  fireEvent.change(field("새 비밀번호"), {
    target: { value: "new-password" },
  });
  fireEvent.change(field("새 비밀번호 확인"), { target: { value: repeat } });
}

test("카카오 가입자는 비밀번호 변경 대신 안내를 보고, 탈퇴 범위에 카카오 연결이 있다", async () => {
  mock.getUser.mockResolvedValue(user("kakao"));
  await page();
  expect(screen.getByText("카카오")).toBeTruthy();
  expect(screen.queryByRole("button", { name: "비밀번호 바꾸기" })).toBeNull();
  expect(
    screen.getByText(/카카오로 가입해서 이 서비스의 비밀번호는 따로 없어요/),
  ).toBeTruthy();
  const leave = screen.getByRole("region", { name: "회원 탈퇴" });
  expect(leave.textContent).toContain("카카오 연결도 함께 끊어요.");
  fireEvent.click(within(leave).getByRole("button", { name: "탈퇴하기" }));
  const dialog = screen.getByRole("dialog", { name: "정말 탈퇴하시겠어요?" });
  expect(dialog.textContent).toContain("카카오 연결도 함께 끊어요.");
});

test("이메일 가입자의 탈퇴 범위에는 카카오 문구가 없다", async () => {
  await page();
  const leave = screen.getByRole("region", { name: "회원 탈퇴" });
  expect(leave.textContent).toContain(
    "계정과 지금까지의 진단 기록·리포트가 모두 지워지고 되돌릴 수 없어요.",
  );
  expect(leave.textContent).not.toContain("카카오");
});

test("비밀번호 바꾸기는 눌러야 펼쳐지고, 취소하면 접고 입력을 비운다", async () => {
  await page();
  const toggle = screen.getByRole("button", { name: "비밀번호 바꾸기" });
  expect(toggle.getAttribute("aria-expanded")).toBe("false");
  expect(screen.queryByLabelText("현재 비밀번호")).toBeNull();
  openForm();
  expect(toggle.getAttribute("aria-expanded")).toBe("true");
  expect(toggle.getAttribute("aria-controls")).toBe(
    screen.getByRole("form", { name: "비밀번호 바꾸기" }).id,
  );
  fill();
  fireEvent.click(screen.getByRole("button", { name: "취소" }));
  expect(toggle.getAttribute("aria-expanded")).toBe("false");
  expect(screen.queryByLabelText("현재 비밀번호")).toBeNull();
  expect(document.activeElement).toBe(toggle);
  openForm();
  expect(field("현재 비밀번호").value).toBe("");
  expect(field("새 비밀번호").value).toBe("");
  expect(field("새 비밀번호 확인").value).toBe("");
});

test("규칙은 늘 보이고, 두 칸이 다르면 이유를 말하고 변경을 끈다", async () => {
  await page();
  openForm();
  const form = screen.getByRole("form", { name: "비밀번호 바꾸기" });
  expect(form.getAttribute("method")).toBe("post");
  // A hidden username field lets password managers pair it (F15).
  const username = form.querySelector(
    'input[autocomplete="username"]',
  ) as HTMLInputElement;
  expect(username.value).toBe("student@example.test");
  expect(username.readOnly).toBe(true);
  expect(username.hidden).toBe(true);
  expect(field("현재 비밀번호").autocomplete).toBe("current-password");
  expect(field("새 비밀번호").autocomplete).toBe("new-password");
  expect(describedBy(field("새 비밀번호"))).toEqual(["6자 이상"]);
  expect(submit().getAttribute("aria-disabled")).toBe("true");

  fill("다름");
  const repeat = field("새 비밀번호 확인");
  expect(repeat.getAttribute("aria-invalid")).toBe("true");
  expect(describedBy(repeat)).toEqual(["새 비밀번호가 서로 달라요"]);
  expect(submit().getAttribute("aria-disabled")).toBe("true");

  fireEvent.change(repeat, { target: { value: "new-password" } });
  expect(repeat.getAttribute("aria-invalid")).toBeNull();
  expect(screen.queryByText("새 비밀번호가 서로 달라요")).toBeNull();
  expect(submit().getAttribute("aria-disabled")).toBeNull();
  expect(submit().getAttribute("type")).toBe("submit");
});

test("6자보다 짧은 새 비밀번호에서는 변경하지 않는다", async () => {
  await page();
  openForm();
  fireEvent.change(field("현재 비밀번호"), { target: { value: "old" } });
  fireEvent.change(field("새 비밀번호"), { target: { value: "short" } });
  fireEvent.change(field("새 비밀번호 확인"), { target: { value: "short" } });
  expect(submit().getAttribute("aria-disabled")).toBe("true");
  fireEvent.submit(screen.getByRole("form", { name: "비밀번호 바꾸기" }));
  expect(mock.signIn).not.toHaveBeenCalled();
});

test("현재 비밀번호가 틀리면 그 칸에 알리고 포커스를 옮기며 바꾸지 않는다", async () => {
  mock.signIn.mockResolvedValue({
    error: { code: "invalid_credentials", status: 400 },
  });
  await page();
  openForm();
  fill();
  fireEvent.click(submit());
  expect(await screen.findByText("현재 비밀번호가 맞지 않아요")).toBeTruthy();
  const current = field("현재 비밀번호");
  expect(current.getAttribute("aria-invalid")).toBe("true");
  expect(describedBy(current)).toEqual(["현재 비밀번호가 맞지 않아요"]);
  expect(document.activeElement).toBe(current);
  expect(screen.queryByText(/비밀번호를 바꾸지 못했어요/)).toBeNull();
  expect(mock.update).not.toHaveBeenCalled();
  // Typing again clears it.
  fireEvent.change(current, { target: { value: "old-password2" } });
  expect(current.getAttribute("aria-invalid")).toBeNull();
});

for (const [name, setup] of [
  [
    "확인 요청이 통신 오류로 실패",
    () =>
      mock.signIn.mockResolvedValue({
        error: { name: "AuthRetryableFetchError", status: 0 },
      }),
  ],
  [
    "확인 요청이 던져짐",
    () => mock.signIn.mockRejectedValue(new TypeError("Failed to fetch")),
  ],
  [
    "변경 요청이 실패",
    () => mock.update.mockResolvedValue({ error: { code: "same_password" } }),
  ],
] as const)
  test(`${name}하면 틀렸다고 하지 않고 다시 시도하라고 한다`, async () => {
    setup();
    await page();
    openForm();
    fill();
    fireEvent.click(submit());
    const alert = await screen.findByRole("alert");
    expect(alert.textContent).toBe(
      "비밀번호를 바꾸지 못했어요. 잠시 뒤 다시 시도해 주세요.",
    );
    expect(submit().getAttribute("aria-describedby")).toBe(alert.id);
    expect(screen.queryByText("현재 비밀번호가 맞지 않아요")).toBeNull();
    expect(field("현재 비밀번호").getAttribute("aria-invalid")).toBeNull();
    // The values stay so the student can press 변경 again.
    expect(field("새 비밀번호").value).toBe("new-password");
  });

test("현재 비밀번호 확인 뒤 바꾸고, 폼을 접고 성공을 알린다", async () => {
  await page();
  openForm();
  fill();
  fireEvent.click(submit());
  const notice = await screen.findByText(
    "비밀번호를 바꿨어요. 다음 로그인부터 새 비밀번호를 써요.",
  );
  expect(notice.closest('[role="status"]')).toBeTruthy();
  expect(mock.signIn).toHaveBeenCalledWith({
    email: "student@example.test",
    password: "old-password",
  });
  expect(mock.update).toHaveBeenCalledWith({
    password: "new-password",
    current_password: "old-password",
  });
  expect(mock.signIn.mock.invocationCallOrder[0]).toBeLessThan(
    mock.update.mock.invocationCallOrder[0],
  );
  const toggle = screen.getByRole("button", { name: "비밀번호 바꾸기" });
  expect(toggle.getAttribute("aria-expanded")).toBe("false");
  expect(screen.queryByLabelText("현재 비밀번호")).toBeNull();
  expect(document.activeElement).toBe(toggle);
  openForm();
  expect(field("현재 비밀번호").value).toBe("");
  expect(
    screen.queryByText(
      "비밀번호를 바꿨어요. 다음 로그인부터 새 비밀번호를 써요.",
    ),
  ).toBeNull();
});

test("화면이 준비되기 전에는 변경 버튼이 진짜로 꺼져 있다", () => {
  const html = renderToString(
    <PasswordRow
      email="student@example.test"
      open
      values={{
        current: "old-password",
        password: "new-password",
        repeat: "new-password",
      }}
      error={null}
      done={false}
    />,
  );
  const doc = new DOMParser().parseFromString(html, "text/html");
  const form = doc.querySelector("form")!;
  expect(form.getAttribute("method")).toBe("post");
  const button = [...form.querySelectorAll("button")].find(
    (node) => node.textContent === "변경",
  )!;
  // A disabled button never submits the form, even with type="submit".
  expect(button.hasAttribute("disabled")).toBe(true);
});

test("불러오는 동안 개념이와 한 줄을 보이고, 테마·안내·로그아웃은 바로 쓴다", async () => {
  mock.getUser.mockReturnValue(new Promise(() => {}));
  render(<Account />);
  expect(
    screen.getByText("계정 정보를 불러오고 있어요").closest('[role="status"]'),
  ).toBeTruthy();
  expect(screen.getByRole("group", { name: "화면 테마" })).toBeTruthy();
  expect(
    screen.getByRole("button", { name: "개인정보 처리 안내 보기" }),
  ).toBeTruthy();
  expect(screen.getByRole("button", { name: "로그아웃" })).toBeTruthy();
  expect(screen.queryByRole("button", { name: "탈퇴하기" })).toBeNull();
});

test("불러오지 못하면 다시 불러올 수 있고, 테마·안내·로그아웃은 그대로다", async () => {
  mock.getUser.mockResolvedValueOnce({
    data: { user: null },
    error: new Error("network"),
  });
  render(<Account />);
  const alert = await screen.findByRole("alert");
  expect(
    within(alert).getByRole("heading", {
      name: "계정 정보를 불러오지 못했어요",
    }),
  ).toBeTruthy();
  expect(screen.getByRole("group", { name: "화면 테마" })).toBeTruthy();
  expect(
    screen.getByRole("button", { name: "개인정보 처리 안내 보기" }),
  ).toBeTruthy();
  expect(screen.getByRole("button", { name: "로그아웃" })).toBeTruthy();
  expect(
    screen.getByText(
      "비밀번호 바꾸기와 회원 탈퇴는 계정 정보를 불러오면 보여요.",
    ),
  ).toBeTruthy();
  expect(screen.queryByRole("button", { name: "탈퇴하기" })).toBeNull();
  fireEvent.click(within(alert).getByRole("button", { name: "다시 불러오기" }));
  expect(await screen.findByText("student@example.test")).toBeTruthy();
  expect(mock.getUser).toHaveBeenCalledTimes(2);
  expect(screen.queryByRole("alert")).toBeNull();
});

test("탈퇴 취소는 API를 부르지 않는다", async () => {
  await page();
  fireEvent.click(screen.getByRole("button", { name: "탈퇴하기" }));
  const dialog = screen.getByRole("dialog", { name: "정말 탈퇴하시겠어요?" });
  fireEvent.click(within(dialog).getByRole("button", { name: "취소" }));
  expect(mock.remove).not.toHaveBeenCalled();
});
test("탈퇴 성공 시 로그아웃하고 이동한다", async () => {
  await page();
  fireEvent.click(screen.getByRole("button", { name: "탈퇴하기" }));
  fireEvent.click(
    within(
      screen.getByRole("dialog", { name: "정말 탈퇴하시겠어요?" }),
    ).getByRole("button", { name: "탈퇴" }),
  );
  await waitFor(() => expect(mock.push).toHaveBeenCalledWith("/"));
  expect(mock.remove.mock.invocationCallOrder[0]).toBeLessThan(
    mock.signOut.mock.invocationCallOrder[0],
  );
});
test("탈퇴 실패 시 오류를 보여주고 로그아웃하지 않는다", async () => {
  mock.remove.mockRejectedValue(new Error("failed"));
  await page();
  fireEvent.click(screen.getByRole("button", { name: "탈퇴하기" }));
  const dialog = screen.getByRole("dialog", { name: "정말 탈퇴하시겠어요?" });
  fireEvent.click(within(dialog).getByRole("button", { name: "탈퇴" }));
  expect((await within(dialog).findByRole("alert")).textContent).toBe(
    "탈퇴하지 못했어요. 다시 시도해 주세요.",
  );
  expect(mock.signOut).not.toHaveBeenCalled();
});

test("개인정보 처리 안내는 한 이름이고, 가입 동의와 같은 문구를 안쪽 스크롤 칸 없이 보인다", async () => {
  const signup = render(<PrivacyConsent checked={false} onChange={() => {}} />);
  const text = screen.getByRole("region", {
    name: "개인정보 수집·이용 동의 내용",
  }).textContent;
  signup.unmount();
  await page();
  expect(screen.queryByText(/약관/)).toBeNull();
  expect(screen.queryByText("동의 내용 보기")).toBeNull();
  fireEvent.click(
    screen.getByRole("button", { name: "개인정보 처리 안내 보기" }),
  );
  const dialog = screen.getByRole("dialog", { name: "개인정보 처리 안내" });
  const content = dialog.querySelector(".privacy-consent-content")!;
  expect(content.textContent).toBe(text);
  expect(content.classList.contains("privacy-consent-full")).toBe(true);
  // The dialog body scrolls; the text is no focusable box of its own.
  expect(content.getAttribute("tabindex")).toBeNull();
  expect(within(dialog).queryByRole("region")).toBeNull();
  expect(within(dialog).queryByRole("checkbox")).toBeNull();
  fireEvent.click(within(dialog).getByRole("button", { name: "닫기" }));
  await waitFor(() =>
    expect(
      screen.queryByRole("dialog", { name: "개인정보 처리 안내" }),
    ).toBeNull(),
  );
});

test("내 정보에서 로그아웃하면 첫 화면으로 간다", async () => {
  await page();
  fireEvent.click(screen.getByRole("button", { name: "로그아웃" }));
  await waitFor(() => expect(mock.signOut).toHaveBeenCalledTimes(1));
  expect(mock.push).toHaveBeenCalledWith("/");
  expect(mock.refresh).toHaveBeenCalled();
});
test("로그아웃에 실패하면 내 정보에 오류를 보인다", async () => {
  mock.signOut.mockResolvedValue({ error: new Error("network") });
  await page();
  fireEvent.click(screen.getByRole("button", { name: "로그아웃" }));
  expect((await screen.findByRole("alert")).textContent).toBe(
    "로그아웃하지 못했어요. 다시 시도해 주세요.",
  );
  expect(mock.push).not.toHaveBeenCalled();
});
test("내 정보에서 시스템 설정 따르기를 고를 수 있다", async () => {
  document.cookie = "theme=dark; path=/";
  try {
    render(<Account />);
    const group = await screen.findByRole("group", { name: "화면 테마" });
    expect(group.getAttribute("aria-describedby")).toBe("ac-theme-help");
    expect(
      within(group)
        .getByRole("button", { name: "다크" })
        .getAttribute("aria-pressed"),
    ).toBe("true");
    fireEvent.click(
      within(group).getByRole("button", { name: "시스템 설정 따르기" }),
    );
    expect(document.cookie).not.toContain("theme=");
    expect(
      within(group)
        .getByRole("button", { name: "시스템 설정 따르기" })
        .getAttribute("aria-pressed"),
    ).toBe("true");
  } finally {
    document.cookie = "theme=; path=/; max-age=0";
    localStorage.clear();
    delete document.documentElement.dataset.theme;
  }
});
