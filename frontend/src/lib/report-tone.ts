/**
 * 오개념 말투 (plan #66 decision 5, F10): the bank's misconception text is
 * written as a plain statement ("…라고 생각한다."). The report shows it as
 * a guess about the student ("…라고 생각했을 수 있어요."), on screen only —
 * the bank data is not changed.
 *
 * Each sentence's last word is conjugated by the table below (irregular
 * verbs by the whole word). A text with any sentence the table cannot turn
 * (a description such as "…경우가 많다.", a note ending in a verb) is shown
 * as written, so one item never mixes two tones.
 */

/** Whole words first (irregular: 르, ㄹ, 하다 alone). */
const words: Record<string, string> = {
  한다: "했을",
  안다: "알았을",
  고른다: "골랐을",
  모른다: "몰랐을",
  만든다: "만들었을",
  짝짓는다: "짝지었을",
};
/** Word endings, the longest that fits. */
const endings: [string, string][] = [
  ["한다", "했을"],
  ["않는다", "않았을"],
  ["읽는다", "읽었을"],
  ["넣는다", "넣었을"],
  ["놓는다", "놓았을"],
  ["잃는다", "잃었을"],
  ["잡는다", "잡았을"],
  ["찾는다", "찾았을"],
  ["본다", "봤을"],
  ["쓴다", "썼을"],
  ["친다", "쳤을"],
  ["꾼다", "꿨을"],
  ["낸다", "냈을"],
  ["둔다", "뒀을"],
  ["센다", "셌을"],
  ["린다", "렸을"],
  ["운다", "웠을"],
  ["뀐다", "뀌었을"],
  ["긴다", "겼을"],
  ["눈다", "눴을"],
  ["인다", "였을"],
  ["춘다", "췄을"],
];
/** Plain statements that describe, not what the student did. */
const descriptions = ["많다", "관련된다"];

/**
 * "([9수02-01] M1과 같은 오류)": a note naming another misconception by
 * its internal ID, which students never see (DESIGN.md 리포트 응답).
 */
const crossReference = /\s*\(\[9수\d{2}-\d{2}\][^()]*\)/g;

function turnWord(word: string): string | null {
  if (descriptions.includes(word)) return null;
  if (word in words) return words[word];
  const ending = endings.find(([from]) => word.endsWith(from));
  if (!ending) return null;
  return word.slice(0, -ending[0].length) + ending[1];
}

/** One sentence without its final period, or null when it cannot turn. */
function turnSentence(sentence: string): string | null {
  // A note at the end, "(바른 값은 …)": kept as is when it is not a
  // statement of its own (one ending in "…다" cannot be read either way).
  const note = /\s*\((?:[^()]|\([^()]*\))*\)$/.exec(sentence);
  const body = note ? sentence.slice(0, note.index) : sentence;
  const tail = note ? note[0] : "";
  if (/다\)$/.test(tail)) return null;
  const match = /(\S+)$/.exec(body);
  if (!match) return null;
  const turned = turnWord(match[1]);
  if (!turned) return null;
  return `${body.slice(0, match.index)}${turned} 수 있어요${tail}`;
}

/**
 * The text as the report shows it, and whether it changed. Already in the
 * "…요" tone (older data, test fixtures): left alone.
 */
export function misconceptionTone(text: string): {
  text: string;
  changed: boolean;
} {
  const cleaned = text.replace(crossReference, "").trim();
  const withStop = cleaned.endsWith(".") ? cleaned : `${cleaned}.`;
  if (!/다(?: \(.*\))?\.$/.test(withStop)) return { text, changed: false };
  // Sentences end at ". " (a decimal point like "0.\dot{3}" has no space).
  const sentences = withStop.split(/(?<=\.)\s+/);
  const turned: string[] = [];
  for (const sentence of sentences) {
    const one = turnSentence(sentence.replace(/\.$/, ""));
    if (one === null) return { text, changed: false };
    turned.push(`${one}.`);
  }
  return { text: turned.join(" "), changed: true };
}

export const shownMisconception = (text: string) =>
  misconceptionTone(text).text;
