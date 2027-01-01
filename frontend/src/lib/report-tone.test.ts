import { readdirSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { expect, test } from "vitest";
import { misconceptionTone, shownMisconceptions } from "./report-tone";

test.each([
  [
    "1이 아닌 홀수는 모두 소수라고 생각한다. 9, 15, 21 같은 홀수를 소수로 본다.",
    "1이 아닌 홀수는 모두 소수라고 생각했을 수 있어요. 9, 15, 21 같은 홀수를 소수로 봤을 수 있어요.",
  ],
  [
    "공배수를 고른다. 뜻을 모른다. 바꿔 안다. 분수를 만든다.",
    "공배수를 골랐을 수 있어요. 뜻을 몰랐을 수 있어요. 바꿔 알았을 수 있어요. 분수를 만들었을 수 있어요.",
  ],
  [
    "2\\sqrt{3}을 \\sqrt{6}으로 쓴다 (바른 값은 \\sqrt{12}).",
    "2\\sqrt{3}을 \\sqrt{6}으로 썼을 수 있어요 (바른 값은 \\sqrt{12}).",
  ],
  // The internal cross reference is not for students (DESIGN.md 리포트 응답).
  [
    "-2x < 6에서 x < -3으로 쓴다. ([9수02-11] M3과 같은 오류)",
    "-2x < 6에서 x < -3으로 썼을 수 있어요.",
  ],
])("말투를 바꾼다: %s", (text, shown) => {
  expect(misconceptionTone(text)).toEqual({ text: shown, changed: true });
});

test.each([
  // Re-critique F3: a description says why, in the report's tone.
  [
    "낱말 순서대로 옮긴다. 그래서 생기는 경우가 많다.",
    "낱말 순서대로 옮겼을 수 있어요. 그래서 생기기 쉬워요.",
  ],
  [
    "2a + 3b를 5ab로 쓴다. 답으로 끝내려는 경향과 관련된다.",
    "2a + 3b를 5ab로 썼을 수 있어요. 답으로 끝내려는 경향과 관련될 수 있어요.",
  ],
  // A note that is a fact, and one that is a way of thinking.
  [
    "폭이 넓어진다고 본다 (실제로는 좁아진다).",
    "폭이 넓어진다고 봤을 수 있어요 (실제로는 좁아져요).",
  ],
  [
    "두 대각선이 수직이라고 본다 (마름모의 성질과 혼동한다).",
    "두 대각선이 수직이라고 봤을 수 있어요 (마름모의 성질과 혼동했을 수 있어요).",
  ],
  // The internal reference goes with a description too.
  [
    "식을 옮겨서 생기는 경우가 많다 ([9수02-01] M1과 같은 오류).",
    "식을 옮겨서 생기기 쉬워요.",
  ],
])("설명과 끝 메모도 바꾼다: %s", (text, shown) => {
  expect(misconceptionTone(text)).toEqual({ text: shown, changed: true });
});

test.each([
  // Already in the report's tone, or not a sentence.
  ["한쪽에만 $x$를 더했을 수 있어요", "한쪽에만 $x$를 더했을 수 있어요"],
  ["한쪽에만 연산", "한쪽에만 연산"],
  // Re-critique F3: what cannot turn still loses the internal reference.
  ["한쪽에만 연산 ([9수02-04] M1과 같은 유형)", "한쪽에만 연산"],
  ["값이 크다 ([9수02-04] M1과 같은 유형)", "값이 크다"],
])("바꿀 수 없으면 내부 참조만 뺀다: %s", (text, shown) => {
  expect(misconceptionTone(text)).toEqual({ text: shown, changed: false });
});

test("한 개념의 오개념은 한 말투로만 보인다 (재크리틱 F3)", () => {
  expect(
    shownMisconceptions([
      "공배수를 고른다.",
      "한쪽에만 $x$를 더했을 수 있어요",
    ]),
  ).toEqual(["공배수를 골랐을 수 있어요.", "한쪽에만 $x$를 더했을 수 있어요"]);
  // One cannot turn: all as written, without internal references.
  expect(
    shownMisconceptions([
      "공배수를 고른다. ([9수02-04] M1과 같은 유형)",
      "값이 크다",
    ]),
  ).toEqual(["공배수를 고른다.", "값이 크다"]);
});

/**
 * Every misconception of the bank (backend/data/concepts, the data the DB
 * was filled from): each text turns, ends every sentence in "…요." (notes
 * included), leaves no plain "…다", no internal ID and no broken ending.
 */
test("문제 은행 오개념 전부를 바꿔 봐도 어색한 결과가 없다", () => {
  const dir = resolve(process.cwd(), "../backend/data/concepts");
  const concepts = readdirSync(dir)
    .filter((name) => name.endsWith(".json"))
    .map(
      (name) =>
        JSON.parse(readFileSync(resolve(dir, name), "utf8")) as {
          misconceptions: { text: string }[];
        },
    );
  const texts = concepts.flatMap((concept) =>
    concept.misconceptions.map((m) => m.text),
  );
  expect(texts.length).toBeGreaterThanOrEqual(231);
  const kept: string[] = [];
  for (const text of texts) {
    const result = misconceptionTone(text);
    if (!result.changed) {
      kept.push(text);
      continue;
    }
    for (const sentence of result.text.split(/(?<=\.)\s+/))
      expect(sentence).toMatch(
        /(?:[가-힣][을될] 수 있어요|쉬워요)(?: \([^]*(?:요|[^다])\))?\.$/,
      );
    // No plain ending left (notes too), no doubled or broken endings.
    expect(result.text).not.toMatch(/[가-힣]다[.)](?:\s|\.|$)/);
    expect(result.text).not.toMatch(
      /수 있어요 수 있어요|을을|었었|는기 쉬워요|는기/,
    );
    expect(result.text).not.toMatch(/\[9수\d{2}-\d{2}\]|\bM\d+[과와]/);
  }
  // 2027-01-01 (re-critique F3): 231 turned, 0 kept (before: 220 / 11).
  expect(kept).toEqual([]);
  // One tone per concept: every concept's list turns as a whole.
  for (const concept of concepts) {
    const shown = shownMisconceptions(
      concept.misconceptions.map((m) => m.text),
    );
    for (const text of shown) expect(text).toMatch(/요(?: \([^]*\))?\.$/);
  }
});
