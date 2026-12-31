import { afterEach, expect, test, vi } from "vitest";
import {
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
