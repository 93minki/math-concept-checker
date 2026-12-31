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
import {
  PasswordRow,
  daysSinceJoined,
  helloText,
  joinedText,
} from "./account-view";
import PrivacyConsent from "@/app/privacy-consent";

const mock = vi.hoisted(() => ({
  getUser: vi.fn(),
  signIn: vi.fn(),
  update: vi.fn(),
  signOut: vi.fn(),
  remove: vi.fn(),
  units: vi.fn(),
  push: vi.fn(),
  replace: vi.fn(),
  refresh: vi.fn(),
}));
vi.mock("next/navigation", () => ({
  useRouter: () => ({
    push: mock.push,
    replace: mock.replace,
    refresh: mock.refresh,
  }),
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
vi.mock("@/lib/diagnosis-api", () => ({
  deleteAccount: mock.remove,
  getHistoryUnits: mock.units,
}));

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
  mock.units.mockResolvedValue([
    { attempt_count: 3, no_result_count: 1 },
    { attempt_count: 2, no_result_count: 0 },
  ]);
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

test("카카오 가입자는 가입 방식 줄에 로그인 방법을 보고, 비밀번호 줄이 없으며 탈퇴 범위에 카카오 연결이 있다", async () => {
  mock.getUser.mockResolvedValue(user("kakao"));
  await page();
  const method = screen.getByText("가입 방식").nextElementSibling!;
  expect(method.textContent).toBe("카카오 · 카카오 계정으로 로그인해요");
  expect(screen.queryByRole("button", { name: "비밀번호 바꾸기" })).toBeNull();
  expect(screen.queryByText(/비밀번호는 따로 없어요/)).toBeNull();
  // Only sign-out is left, so the group is named for it (F5, F8).
  const group = screen.getByRole("region", { name: "로그아웃" });
  expect(group.classList.contains("ac-phone-only")).toBe(true);
  const leave = screen.getByRole("region", { name: "회원 탈퇴" });
  expect(leave.textContent).toContain("카카오 연결도 함께 끊어요.");
  fireEvent.click(within(leave).getByRole("button", { name: "탈퇴하기" }));
  const dialog = screen.getByRole("dialog", { name: "정말 탈퇴하시겠어요?" });
  expect(
    within(dialog)
      .getAllByRole("listitem")
      .map((item) => item.textContent),
  ).toContain("카카오 연결");
});

test("묶음 이름은 내용대로이고, 회원 탈퇴는 두 칸 아래 맨 끝에 있다", async () => {
  const { container } = render(<Account />);
  await screen.findByText("student@example.test");
  expect(
    screen
      .getAllByRole("heading", { level: 2 })
      .map((node) => node.textContent),
  ).toEqual(["가입 정보", "비밀번호·로그아웃", "화면", "회원 탈퇴"]);
  // "·로그아웃" hides with the phone-only row on wide screens.
  expect(
    screen
      .getByRole("heading", { name: "비밀번호·로그아웃" })
      .querySelector(".ac-phone-only")?.textContent,
  ).toBe("·로그아웃");
  const cols = container.querySelector(".ac-cols")!;
  expect(cols.nextElementSibling?.classList.contains("ac-leave")).toBe(true);
  expect(cols.querySelector(".ac-leave")).toBeNull();
});

test("가입 정보 머리에 개념이와 가입한 날을 사실대로 말하는 인사가 있다", async () => {
  await page();
  const hello = document.querySelector(".ac-hello")!;
  expect(hello.querySelector(".mascot")?.getAttribute("aria-hidden")).toBe(
    "true",
  );
  expect(hello.querySelector("img")?.getAttribute("src")).toContain(
    "gaenyeom-cheer",
  );
  expect(hello.textContent).toBe(helloText("2026-01-02T00:00:00Z"));
});

test("가입한 날은 한국 시간으로 세고, 0일은 오늘 가입했다고 한다", () => {
  // 2026-01-01 15:30 UTC is 1월 2일 00:30 in Korea.
  const joined = "2026-01-01T15:30:00Z";
  expect(joinedText(joined)).toBe("2026년 1월 2일");
  expect(daysSinceJoined(joined, new Date("2026-01-02T14:59:00Z"))).toBe(0);
  expect(helloText(joined, new Date("2026-01-02T14:59:00Z"))).toBe(
    "반가워요. 오늘 가입했어요.",
  );
  expect(helloText(joined, new Date("2026-01-02T15:00:00Z"))).toBe(
    "반가워요. 가입한 지 1일 지났어요.",
  );
  // 1월 2일 → 2월 1일 (Korea) is 30 days.
  expect(helloText(joined, new Date("2026-02-01T03:00:00Z"))).toBe(
    "반가워요. 가입한 지 30일 지났어요.",
  );
});

test("이메일은 @ 뒤에서만 줄이 바뀐다", async () => {
  await page();
  const email = screen.getByText("student@example.test");
  expect(email.innerHTML).toBe("student@<wbr>example.test");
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

test("규칙은 늘 보이고, 두 칸이 다르면 바로 이유를 말한다", async () => {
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
  // "변경" is never greyed out; pressing it says why (re-critique F7).
  expect(submit().getAttribute("aria-disabled")).toBeNull();
  expect(submit().getAttribute("type")).toBe("submit");

  fill("다름");
  const repeat = field("새 비밀번호 확인");
  expect(repeat.getAttribute("aria-invalid")).toBe("true");
  expect(describedBy(repeat)).toEqual(["새 비밀번호가 서로 달라요"]);
  fireEvent.click(submit());
  expect(document.activeElement).toBe(repeat);
  expect(mock.signIn).not.toHaveBeenCalled();

  fireEvent.change(repeat, { target: { value: "new-password" } });
  expect(repeat.getAttribute("aria-invalid")).toBeNull();
  expect(screen.queryByText("새 비밀번호가 서로 달라요")).toBeNull();
});

test("빈 칸에서 변경을 누르면 칸마다 이유를 말하고 첫 칸으로 포커스한다", async () => {
  await page();
  openForm();
  fireEvent.click(submit());
  const current = field("현재 비밀번호");
  expect(document.activeElement).toBe(current);
  expect(current.getAttribute("aria-invalid")).toBe("true");
  expect(describedBy(current)).toEqual(["현재 비밀번호를 넣어 주세요"]);
  expect(describedBy(field("새 비밀번호"))).toEqual([
    "6자 이상",
    "6자 이상 넣어 주세요",
  ]);
  expect(describedBy(field("새 비밀번호 확인"))).toEqual([
    "새 비밀번호를 한 번 더 넣어 주세요",
  ]);
  expect(mock.signIn).not.toHaveBeenCalled();
  // Each reason goes once its field is right.
  fireEvent.change(current, { target: { value: "old" } });
  expect(current.getAttribute("aria-invalid")).toBeNull();
  expect(screen.queryByText("현재 비밀번호를 넣어 주세요")).toBeNull();
  // Cancel forgets them.
  fireEvent.click(screen.getByRole("button", { name: "취소" }));
  openForm();
  expect(screen.queryByText("6자 이상 넣어 주세요")).toBeNull();
});

test("6자보다 짧은 새 비밀번호에서는 그 칸에 이유를 말하고 변경하지 않는다", async () => {
  await page();
  openForm();
  fireEvent.change(field("현재 비밀번호"), { target: { value: "old" } });
  fireEvent.change(field("새 비밀번호"), { target: { value: "short" } });
  fireEvent.change(field("새 비밀번호 확인"), { target: { value: "short" } });
  fireEvent.submit(screen.getByRole("form", { name: "비밀번호 바꾸기" }));
  const password = field("새 비밀번호");
  expect(document.activeElement).toBe(password);
  expect(password.getAttribute("aria-invalid")).toBe("true");
  expect(describedBy(password)).toEqual(["6자 이상", "6자 이상 넣어 주세요"]);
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

const offlineText = "인터넷 연결을 확인하고 다시 시도해 주세요.";
const limitText = "너무 자주 시도했어요. 잠시 뒤 다시 시도해 주세요.";
const failedText = "비밀번호를 바꾸지 못했어요. 잠시 뒤 다시 시도해 주세요.";
for (const [name, setup, text] of [
  [
    "확인 요청이 통신 오류로 실패",
    () =>
      mock.signIn.mockResolvedValue({
        error: { name: "AuthRetryableFetchError", status: 0 },
      }),
    offlineText,
  ],
  [
    "확인 요청이 던져짐",
    () => mock.signIn.mockRejectedValue(new TypeError("Failed to fetch")),
    offlineText,
  ],
  [
    "확인 요청이 너무 잦음",
    () =>
      mock.signIn.mockResolvedValue({
        error: { code: "over_request_rate_limit", status: 429 },
      }),
    limitText,
  ],
  [
    "변경 요청이 429로 실패",
    () => mock.update.mockResolvedValue({ error: { status: 429 } }),
    limitText,
  ],
  [
    "확인 요청이 서버 오류",
    () =>
      mock.signIn.mockResolvedValue({
        error: { name: "AuthRetryableFetchError", status: 503 },
      }),
    failedText,
  ],
  [
    "변경 요청이 실패",
    () => mock.update.mockResolvedValue({ error: { code: "same_password" } }),
    failedText,
  ],
] as const)
  test(`${name}하면 틀렸다고 하지 않고 그 이유대로 다시 시도하라고 한다`, async () => {
    setup();
    await page();
    openForm();
    fill();
    fireEvent.click(submit());
    const alert = await screen.findByRole("alert");
    expect(alert.textContent).toBe(text);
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

for (const [name, failure, text] of [
  [
    "인터넷이 끊겨",
    { name: "AuthRetryableFetchError", status: 0 },
    "인터넷 연결을 확인하고 다시 불러와 주세요. 테마와 개인정보 안내는 그대로 쓸 수 있어요.",
  ],
  [
    "서버 오류로",
    { name: "AuthRetryableFetchError", status: 503 },
    "잠시 뒤 다시 불러와 주세요. 테마와 개인정보 안내는 그대로 쓸 수 있어요.",
  ],
] as const)
  test(`${name} 불러오지 못하면 다시 불러올 수 있고, 테마·안내·로그아웃은 그대로다`, async () => {
    mock.getUser.mockResolvedValueOnce({
      data: { user: null },
      error: failure,
    });
    render(<Account />);
    const alert = await screen.findByRole("alert");
    expect(
      within(alert).getByRole("heading", {
        name: "계정 정보를 불러오지 못했어요",
      }),
    ).toBeTruthy();
    expect(within(alert).getByText(text)).toBeTruthy();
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
    fireEvent.click(
      within(alert).getByRole("button", { name: "다시 불러오기" }),
    );
    expect(await screen.findByText("student@example.test")).toBeTruthy();
    expect(mock.getUser).toHaveBeenCalledTimes(2);
    expect(screen.queryByRole("alert")).toBeNull();
  });

for (const [name, failure] of [
  ["서버 세션이 끝남", { name: "AuthSessionMissingError", status: 400 }],
  ["토큰이 거부됨", { name: "AuthApiError", status: 403, code: "bad_jwt" }],
  ["401", { name: "AuthApiError", status: 401 }],
] as const)
  test(`${name}이면 인터넷 문제라 하지 않고 다시 로그인하게 한다`, async () => {
    mock.getUser.mockResolvedValue({ data: { user: null }, error: failure });
    render(<Account />);
    const alert = await screen.findByRole("alert");
    expect(
      within(alert).getByRole("heading", { name: "로그인이 끝났어요" }),
    ).toBeTruthy();
    expect(alert.textContent).toContain("다시 로그인해 주세요.");
    expect(alert.textContent).not.toContain("인터넷");
    expect(
      within(alert).queryByRole("button", { name: "다시 불러오기" }),
    ).toBeNull();
    fireEvent.click(within(alert).getByRole("button", { name: "다시 로그인" }));
    await waitFor(() => expect(mock.replace).toHaveBeenCalledWith("/login"));
    expect(mock.signOut).toHaveBeenCalledWith({ scope: "local" });
    expect(mock.signOut.mock.invocationCallOrder[0]).toBeLessThan(
      mock.replace.mock.invocationCallOrder[0],
    );
  });

test("다시 로그인에서 로그아웃 처리가 실패해도 로그인 화면으로 간다", async () => {
  mock.getUser.mockResolvedValue({
    data: { user: null },
    error: { name: "AuthSessionMissingError", status: 400 },
  });
  mock.signOut.mockRejectedValue(new TypeError("Failed to fetch"));
  render(<Account />);
  fireEvent.click(await screen.findByRole("button", { name: "다시 로그인" }));
  await waitFor(() => expect(mock.replace).toHaveBeenCalledWith("/login"));
});

test("탈퇴 확인 창은 지워지는 것을 진단 기록 개수로 구체적으로 보인다", async () => {
  await page();
  const leave = screen.getByRole("region", { name: "회원 탈퇴" });
  fireEvent.click(within(leave).getByRole("button", { name: "탈퇴하기" }));
  const dialog = screen.getByRole("dialog", { name: "정말 탈퇴하시겠어요?" });
  // 3 + 1 + 2 + 0 diagnoses from GET /diagnoses/units.
  await within(dialog).findByText("진단 기록 6개와 그 리포트");
  expect(
    within(dialog)
      .getAllByRole("listitem")
      .map((item) => item.textContent),
  ).toEqual(["계정 (로그인 정보와 가입 정보)", "진단 기록 6개와 그 리포트"]);
  // Not the page's sentence again (re-critique F15).
  expect(dialog.textContent).not.toContain(
    "계정과 지금까지의 진단 기록·리포트가 모두 지워지고",
  );
  expect(dialog.textContent).toContain("지운 뒤에는 되돌릴 수 없어요.");
});

test("진단 기록 개수를 못 읽으면 탈퇴 확인 창은 모든 기록이라고 말한다", async () => {
  mock.units.mockRejectedValue(new Error("offline"));
  await page();
  fireEvent.click(screen.getByRole("button", { name: "탈퇴하기" }));
  const dialog = screen.getByRole("dialog", { name: "정말 탈퇴하시겠어요?" });
  await waitFor(() => expect(mock.units).toHaveBeenCalled());
  expect(within(dialog).getByText("모든 진단 기록과 리포트")).toBeTruthy();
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
  expect(dialog.textContent).toContain(
    "가입할 때 본 ‘개인정보 수집·이용 동의’와 같은 내용이에요.",
  );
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
test("내 정보에서 ‘기기 설정대로’를 고를 수 있다", async () => {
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
      within(group).getByRole("button", { name: "기기 설정대로" }),
    );
    expect(document.cookie).not.toContain("theme=");
    expect(
      within(group)
        .getByRole("button", { name: "기기 설정대로" })
        .getAttribute("aria-pressed"),
    ).toBe("true");
  } finally {
    document.cookie = "theme=; path=/; max-age=0";
    localStorage.clear();
    delete document.documentElement.dataset.theme;
  }
});

test("화면 테마 세 칸은 Tab 하나로 들어가 화살표로 옮겨 다닌다", async () => {
  try {
    render(<Account />);
    const group = await screen.findByRole("group", { name: "화면 테마" });
    const button = (name: string) =>
      within(group).getByRole("button", { name });
    const stops = () =>
      within(group)
        .getAllByRole("button")
        .filter((node) => node.tabIndex === 0);
    expect(stops()).toEqual([button("기기 설정대로")]);
    button("기기 설정대로").focus();
    fireEvent.keyDown(button("기기 설정대로"), { key: "ArrowRight" });
    expect(document.activeElement).toBe(button("라이트"));
    expect(stops()).toEqual([button("라이트")]);
    fireEvent.keyDown(button("라이트"), { key: "End" });
    expect(document.activeElement).toBe(button("다크"));
    fireEvent.keyDown(button("다크"), { key: "ArrowRight" });
    expect(document.activeElement).toBe(button("기기 설정대로"));
    // Moving focus does not choose.
    expect(document.cookie).not.toContain("theme=");
    fireEvent.keyDown(button("기기 설정대로"), { key: "ArrowLeft" });
    fireEvent.click(button("다크"));
    expect(document.cookie).toContain("theme=dark");
    expect(stops()).toEqual([button("다크")]);
  } finally {
    document.cookie = "theme=; path=/; max-age=0";
    localStorage.clear();
    delete document.documentElement.dataset.theme;
  }
});
