import { readdirSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { expect, test } from "vitest";
import { misconceptionTone } from "./report-tone";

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
  // A description, not what the student did: the whole text as written.
  "낱말 순서대로 옮긴다. 그래서 생기는 경우가 많다.",
  // A note that is a statement of its own.
  "폭이 넓어진다고 본다 (실제로는 좁아진다).",
  // Already in the report's tone, or not a sentence.
  "한쪽에만 $x$를 더했을 수 있어요",
  "한쪽에만 연산",
])("바꿀 수 없으면 원문 그대로: %s", (text) => {
  expect(misconceptionTone(text)).toEqual({ text, changed: false });
});

/**
 * Every misconception of the bank (backend/data/concepts, the data the DB
 * was filled from): each turned text ends every sentence in "…수 있어요",
 * leaves no plain "…다." and breaks no word. Texts that cannot turn stay
 * exactly as written.
 */
test("문제 은행 오개념 전부를 바꿔 봐도 어색한 결과가 없다", () => {
  const dir = resolve(process.cwd(), "../backend/data/concepts");
  const texts = readdirSync(dir)
    .filter((name) => name.endsWith(".json"))
    .flatMap((name) =>
      (
        JSON.parse(readFileSync(resolve(dir, name), "utf8")) as {
          misconceptions: { text: string }[];
        }
      ).misconceptions.map((m) => m.text),
    );
  expect(texts.length).toBeGreaterThanOrEqual(231);
  let changed = 0;
  const kept: string[] = [];
  for (const text of texts) {
    const result = misconceptionTone(text);
    if (!result.changed) {
      expect(result.text).toBe(text);
      kept.push(text);
      continue;
    }
    changed++;
    const sentences = result.text.split(/(?<=\.)\s+/);
    for (const sentence of sentences)
      expect(sentence).toMatch(/[가-힣]을 수 있어요(?: \([^]*\))?\.$/);
    // No plain ending left, no doubled or broken endings.
    expect(result.text).not.toMatch(/[가-힣]다\.(?:\s|$)/);
    expect(result.text).not.toMatch(/수 있어요 수 있어요|을을|었었/);
    expect(result.text).not.toMatch(/\[9수\d{2}-\d{2}\]/);
  }
  // 2027-01-01: 220 turned, 11 kept (descriptions and notes that are
  // statements of their own).
  expect(changed).toBeGreaterThanOrEqual(220);
  for (const text of kept)
    expect(text).toMatch(/(?:많다|관련된다)[ .(]|다\)\.?$/);
});
