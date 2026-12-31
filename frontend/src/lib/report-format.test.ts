import { afterEach, expect, test, vi } from "vitest";
import {
  byResolvedDesc,
  isStoppedWithoutResult,
  spokenMath,
  freshDays,
  isFresh,
  itemParam,
  positionLabel,
  readSeenAt,
  reportHref,
  seenStorageKey,
  writeSeenAt,
} from "./report-format";

afterEach(() => {
  vi.restoreAllMocks();
  localStorage.clear();
});

test("위치 표기는 기본 문제 3번 하나다", () => {
  expect(positionLabel(1, 3)).toBe("기본 문제 3번");
  expect(positionLabel(2, 1)).toBe("심화 문제 1번");
});

test("링크는 진단과 문항이 있을 때만", () => {
  const diagnosis = {
    id: "a b",
    status: "completed" as const,
    finished: true,
    started_at: "",
  };
  expect(reportHref({ diagnosis, diagnosis_item_id: 4 })).toBe(
    "/diagnoses/a%20b?item=4",
  );
  expect(reportHref({ diagnosis: null, diagnosis_item_id: null })).toBeNull();
  expect(itemParam("?item=12")).toBe(12);
  expect(itemParam("?item=x")).toBeNull();
  expect(itemParam("")).toBeNull();
});

test("새 결과 기준: 저장값 이후, 없으면 최근 7일", () => {
  const now = new Date("2026-12-31T12:00:00Z");
  const done = (resolved: string) => ({
    status: "fixed" as const,
    resolved_at: resolved,
  });
  expect(isFresh(done("2026-12-30T00:00:00Z"), null, now)).toBe(true);
  expect(
    isFresh(
      done(
        new Date(now.getTime() - (freshDays + 1) * 86_400_000).toISOString(),
      ),
      null,
      now,
    ),
  ).toBe(false);
  expect(
    isFresh(done("2026-12-30T00:00:00Z"), "2026-12-30T06:00:00Z", now),
  ).toBe(false);
  expect(isFresh({ status: "received", resolved_at: null }, null, now)).toBe(
    false,
  );
});

test("저장소가 막혀도 읽기·쓰기가 깨지지 않는다", () => {
  writeSeenAt("2026-12-31T00:00:00Z");
  expect(readSeenAt()).toBe("2026-12-31T00:00:00Z");
  localStorage.setItem(seenStorageKey, "nonsense");
  expect(readSeenAt()).toBeNull();
  vi.spyOn(Storage.prototype, "getItem").mockImplementation(() => {
    throw new Error("blocked");
  });
  vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
    throw new Error("blocked");
  });
  expect(readSeenAt()).toBeNull();
  expect(() => writeSeenAt("2026-12-31T00:00:00Z")).not.toThrow();
});

test("결과 없이 멈춘 진단은 링크가 없다 (서버의 finished와 같은 기준)", () => {
  const diagnosis = (status: "stage1" | "aborted", finished: boolean) => ({
    id: "d",
    status,
    finished,
    started_at: "",
  });
  const stopped = {
    diagnosis: diagnosis("aborted", false),
    diagnosis_item_id: 3,
  };
  expect(isStoppedWithoutResult(stopped)).toBe(true);
  expect(reportHref(stopped)).toBeNull();
  // Stopped in stage 2 has a report; one in progress opens the solving view.
  const half = { diagnosis: diagnosis("aborted", true), diagnosis_item_id: 3 };
  expect(isStoppedWithoutResult(half)).toBe(false);
  expect(reportHref(half)).toBe("/diagnoses/d?item=3");
  const solving = {
    diagnosis: diagnosis("stage1", false),
    diagnosis_item_id: 3,
  };
  expect(isStoppedWithoutResult(solving)).toBe(false);
  expect(reportHref(solving)).toBe("/diagnoses/d?item=3");
  expect(isStoppedWithoutResult({ diagnosis: null })).toBe(false);
});

test("처리된 신고는 처리 시각 최근 순", () => {
  const rows = [
    {
      id: "a",
      created_at: "2026-12-30T00:00:00Z",
      resolved_at: "2026-12-30T01:00:00Z",
    },
    {
      id: "b",
      created_at: "2026-12-01T00:00:00Z",
      resolved_at: "2026-12-31T01:00:00Z",
    },
    { id: "c", created_at: "2026-12-20T00:00:00Z", resolved_at: null },
  ];
  expect(rows.sort(byResolvedDesc).map((row) => row.id)).toEqual([
    "b",
    "a",
    "c",
  ]);
});

test("링크 이름용 수식은 글로 바꾼다", () => {
  expect(spokenMath("두 자연수 $2^3\\times 3^2\\times 5$와")).toBe(
    "두 자연수 2³×3²×5와",
  );
  expect(spokenMath("$\\angle ABC=73^\\circ$이다")).toBe("∠ABC=73°이다");
  expect(spokenMath("$\\frac{x^{2}}{4}$")).toBe("x²/4");
  expect(spokenMath("$y=0.4\\dot{2}$")).toBe("y=0.42\u0307");
  expect(spokenMath("$x$ cm")).toBe("x cm");
  // Unpaired "$": left as it is.
  expect(spokenMath("가격 $3")).toBe("가격 $3");
  expect(spokenMath("$x\\le 3$")).toBe("x≤3");
});
