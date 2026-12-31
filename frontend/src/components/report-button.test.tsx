import { afterEach, beforeEach, expect, test, vi } from "vitest";
import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import {
  ReportButton,
  ReportDialog,
  useReportDialog,
  type ReportPlace,
} from "./report-button";
import { ApiError } from "@/lib/diagnosis-api";
import type { OpenReport } from "@/lib/reports-api";
const mock = vi.hoisted(() => ({ send: vi.fn(), list: vi.fn() }));
vi.mock("@/lib/reports-api", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/reports-api")>()),
  reportQuestion: mock.send,
  getMyReports: mock.list,
}));
vi.mock("@/lib/supabase/client", () => ({ createClient: vi.fn() }));
beforeEach(() => {
  mock.send.mockReset();
  mock.list.mockReset();
  mock.list.mockResolvedValue([]);
  HTMLDialogElement.prototype.showModal = function () {
    this.open = true;
  };
  HTMLDialogElement.prototype.close = function () {
    this.open = false;
  };
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

/** A page with one question: its entry button and the page's one dialog. */
function Page({
  itemId = 42,
  openReport = null,
  place = "solve",
}: {
  itemId?: number;
  openReport?: OpenReport | null;
  place?: ReportPlace;
}) {
  const reports = useReportDialog();
  const current = reports.reportOf(itemId, openReport);
  return (
    <>
      <ReportButton
        reported={!!current}
        onClick={() =>
          reports.openFor({
            itemId,
            stage: 1,
            position: 3,
            openReport: current,
          })
        }
      />
      <ReportDialog place={place} {...reports.dialog} />
    </>
  );
}
const open = () =>
  fireEvent.click(screen.getByRole("button", { name: "오류 신고" }));
const description = () => screen.getByLabelText(/설명/);

test("유형 필수, 글자 제한과 요청 형태 및 정답 비노출", async () => {
  mock.send.mockResolvedValue({
    status: "received",
    created_at: "2026-12-31T07:40:00Z",
  });
  render(<Page />);
  open();
  expect(screen.getByRole("dialog", { name: "문제 오류 신고" })).toBeTruthy();
  // F12: the same place words as everywhere else.
  expect(screen.getByText("기본 문제 3번")).toBeTruthy();
  const send = screen.getByRole("button", { name: "보내기" });
  expect(send.getAttribute("aria-disabled")).toBe("true");
  // F22: why it does not send yet, tied to the button.
  const why = screen.getByText("유형을 먼저 골라 주세요");
  expect(send.getAttribute("aria-describedby")).toBe(why.id);
  expect(description().getAttribute("maxlength")).toBe("500");
  expect(screen.queryByText("정답", { exact: true })).toBeNull();
  fireEvent.click(screen.getByLabelText("문제 글 오류"));
  expect(screen.queryByText("유형을 먼저 골라 주세요")).toBeNull();
  fireEvent.change(description(), { target: { value: "오류" } });
  // F18: the count and the privacy note describe the box.
  const counter = screen.getByText("498자 남음");
  const privacy = screen.getByText(/개인정보는 쓰지 마세요/);
  expect(description().getAttribute("aria-describedby")).toBe(
    `${privacy.id} ${counter.id}`,
  );
  // Re-critique F17: the note above the box, the count under it.
  expect(
    privacy.compareDocumentPosition(description()) &
      Node.DOCUMENT_POSITION_FOLLOWING,
  ).toBeTruthy();
  expect(
    description().compareDocumentPosition(counter) &
      Node.DOCUMENT_POSITION_FOLLOWING,
  ).toBeTruthy();
  fireEvent.submit(description().closest("form")!);
  await waitFor(() =>
    expect(mock.send).toHaveBeenCalledWith(42, "text", "오류"),
  );
  expect(await screen.findByText("신고가 접수됐어요")).toBeTruthy();
  // Re-critique F11: focus moves to the notice's title, not the page.
  await waitFor(() =>
    expect(document.activeElement?.textContent).toBe("신고가 접수됐어요"),
  );
  // F9: it stays open with the way to "내 신고".
  expect(
    screen.getByRole("link", { name: "내 신고 보기" }).getAttribute("href"),
  ).toBe("/reports");
  expect(screen.queryByRole("button", { name: "보내기" })).toBeNull();
  // The entry button now says the question is reported.
  expect(screen.getByRole("button", { name: /신고함/ })).toBeTruthy();
  fireEvent.click(screen.getByRole("button", { name: "닫기" }));
});

test("접수 확인은 저절로 닫히지 않는다", async () => {
  mock.send.mockResolvedValue({});
  render(<Page />);
  open();
  fireEvent.click(screen.getByLabelText("기타"));
  fireEvent.submit(description().closest("form")!);
  expect(await screen.findByText("신고가 접수됐어요")).toBeTruthy();
  await act(() => new Promise((resolve) => setTimeout(resolve, 2000)));
  expect(screen.getByText("신고가 접수됐어요")).toBeTruthy();
});

test("경합으로 온 409도 중립 안내와 내 신고 링크를 보인다", async () => {
  mock.send.mockRejectedValue(
    new ApiError(409, {
      code: "already_reported",
      open_report: { status: "in_review", created_at: "2026-12-31T07:40:00Z" },
    }),
  );
  render(<Page />);
  open();
  fireEvent.click(screen.getByLabelText("기타"));
  fireEvent.submit(description().closest("form")!);
  expect(await screen.findByText("이미 신고한 문제예요")).toBeTruthy();
  expect(screen.queryByRole("alert")).toBeNull();
  expect(screen.getByRole("link", { name: "내 신고 보기" })).toBeTruthy();
  expect(screen.queryByRole("button", { name: "보내기" })).toBeNull();
  // Re-critique F4: its status, the button reads "신고함", focus on the
  // notice (F11). The server's answer was enough: no list read.
  expect(screen.getByText("처리 중")).toBeTruthy();
  expect(screen.getByRole("button", { name: /신고함/ })).toBeTruthy();
  await waitFor(() =>
    expect(document.activeElement?.textContent).toBe("이미 신고한 문제예요"),
  );
  expect(mock.list).not.toHaveBeenCalled();
  // Opened again: the notice at once, no form.
  fireEvent.click(screen.getByRole("button", { name: "닫기" }));
  fireEvent.click(screen.getByRole("button", { name: /신고함/ }));
  expect(screen.getByText("이미 신고한 문제예요")).toBeTruthy();
  expect(screen.queryByRole("radio")).toBeNull();
});

test("409에 상태가 없으면 내 신고를 다시 읽어 상태를 보인다", async () => {
  mock.send.mockRejectedValue(new ApiError(409, "Report already exists"));
  mock.list.mockResolvedValue([
    {
      id: "r",
      status: "received",
      created_at: "2026-12-31T07:40:00Z",
      diagnosis_item_id: 42,
    },
  ]);
  render(<Page />);
  open();
  fireEvent.click(screen.getByLabelText("기타"));
  fireEvent.submit(description().closest("form")!);
  expect(await screen.findByText("이미 신고한 문제예요")).toBeTruthy();
  expect(screen.getByText("접수")).toBeTruthy();
  expect(mock.list).toHaveBeenCalledTimes(1);
  expect(screen.getByRole("button", { name: /신고함/ })).toBeTruthy();
});

test("409 뒤 상태를 끝내 못 읽어도 버튼은 신고함이다", async () => {
  mock.send.mockRejectedValue(new ApiError(409));
  mock.list.mockRejectedValue(new Error("network"));
  render(<Page />);
  open();
  fireEvent.click(screen.getByLabelText("기타"));
  fireEvent.submit(description().closest("form")!);
  expect(await screen.findByText("이미 신고한 문제예요")).toBeTruthy();
  expect(screen.queryByText(/지금 상태/)).toBeNull();
  expect(screen.getByRole("button", { name: /신고함/ })).toBeTruthy();
});

test("기타를 고르면 설명 칸이 무엇이 틀렸는지 묻는다(막지는 않는다)", () => {
  render(<Page />);
  open();
  expect(
    screen.queryByText("문제의 어떤 부분이 틀렸는지 적어 주세요"),
  ).toBeNull();
  fireEvent.click(screen.getByLabelText("기타"));
  const ask = screen.getByText("문제의 어떤 부분이 틀렸는지 적어 주세요");
  expect(description().getAttribute("aria-describedby")).toContain(ask.id);
  // Still optional: "보내기" works with the box empty.
  expect(
    screen
      .getByRole("button", { name: "보내기" })
      .getAttribute("aria-disabled"),
  ).not.toBe("true");
  fireEvent.click(screen.getByLabelText("그림 오류"));
  expect(
    screen.queryByText("문제의 어떤 부분이 틀렸는지 적어 주세요"),
  ).toBeNull();
});

test("이미 신고한 문제는 열자마자 안내만 보인다", () => {
  render(
    <Page
      openReport={{ status: "in_review", created_at: "2026-12-31T07:40:00Z" }}
    />,
  );
  const entry = screen.getByRole("button", { name: /신고함/ });
  expect(entry.textContent).toContain("신고함");
  fireEvent.click(entry);
  expect(screen.getByText("이미 신고한 문제예요")).toBeTruthy();
  expect(screen.getByText("처리 중")).toBeTruthy();
  // The fixed 2026-12-31 date shows its time only while it is this year,
  // so match the day either way (failed on 2027-01-01).
  expect(screen.getByText(/12월 31일( 오후 4:40)? 신고/)).toBeTruthy();
  expect(screen.queryByRole("radio")).toBeNull();
  expect(screen.queryByRole("button", { name: "보내기" })).toBeNull();
  expect(screen.getByRole("button", { name: "닫기" })).toBeTruthy();
});

test("보내지 못하면 오류를 알리고 입력은 남는다", async () => {
  mock.send.mockRejectedValue(new ApiError(500));
  render(<Page />);
  open();
  fireEvent.click(screen.getByLabelText("그림 오류"));
  fireEvent.change(description(), { target: { value: "눈금" } });
  fireEvent.submit(description().closest("form")!);
  expect((await screen.findByRole("alert")).textContent).toContain(
    "신고하지 못했어요",
  );
  expect((description() as HTMLTextAreaElement).value).toBe("눈금");
});

test("결과 화면 안내에만 채점 질문 문장이 붙는다", () => {
  const { unmount } = render(<Page place="result" />);
  open();
  expect(screen.getByText(/채점 결과에 대한 질문은 받지 않아요/)).toBeTruthy();
  unmount();
  render(<Page place="solve" />);
  open();
  expect(screen.queryByText(/채점 결과에 대한 질문/)).toBeNull();
  expect(screen.getByText("문제 자체의 오류")).toBeTruthy();
});

test("신고 유형은 포커스 가능한 같은 라디오 그룹이다", () => {
  render(<Page itemId={7} />);
  open();
  const first = screen.getByRole("radio", {
    name: "문제 글 오류",
  }) as HTMLInputElement;
  const second = screen.getByRole("radio", {
    name: "보기·정답 오류",
  }) as HTMLInputElement;
  expect(first.type).toBe("radio");
  expect(first.name).toBe(second.name);
  first.focus();
  expect(document.activeElement).toBe(first);
  expect(fireEvent.keyDown(first, { key: "ArrowRight" })).toBe(true);
  fireEvent.click(second);
  expect(second.checked).toBe(true);
  expect(first.checked).toBe(false);
});
