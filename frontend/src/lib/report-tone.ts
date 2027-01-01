/**
 * 오개념 말투 (plan #66 decision 5, F10): the bank's misconception text is
 * written as a plain statement ("…라고 생각한다."). The report shows it as
 * a guess about the student ("…라고 생각했을 수 있어요."), on screen only —
 * the bank data is not changed.
 *
 * Each sentence's last word is conjugated by the tables below (irregular
 * verbs by the whole word). A description of why it happens ("…생기는
 * 경우가 많다.") becomes "…생기기 쉬워요."; a note at the end, "(실제로는
 * 좁아진다)", is a fact ("좁아져요") unless its verb is a way of thinking
 * ("…같다고 본다" → "봤을 수 있어요"). Re-critique F3: a text that still
 * cannot turn is shown without its internal reference, and one concept's
 * misconceptions are shown in one tone (`shownMisconceptions`).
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
/**
 * Descriptions, not what the student did: the whole ending. "생기는 경우가
 * 많다" → "생기기 쉬워요" (the verb before "는" takes "기").
 */
const descriptions: [RegExp, (match: RegExpExecArray) => string][] = [
  [/(\S+)는 경우가 많다$/, (match) => `${match[1]}기 쉬워요`],
  [/관련된다$/, () => "관련될 수 있어요"],
];
/** A note's verb that is a way of thinking: a guess about the student. */
const thinking = /(?:본다|생각한다|혼동한다|인정한다|여긴다|착각한다)$/;
/** A note that states a fact, in the plain polite tone. */
const facts: [string, string][] = [
  ["한다", "해요"],
  ["낸다", "내요"],
  ["진다", "져요"],
  ["된다", "돼요"],
  ["많다", "많아요"],
];

function turnWord(word: string): string | null {
  if (word in words) return words[word];
  const ending = endings.find(([from]) => word.endsWith(from));
  if (!ending) return null;
  return word.slice(0, -ending[0].length) + ending[1];
}

/** "…한다" as a guess: "…했을 수 있어요", or null. */
function guess(body: string): string | null {
  for (const [pattern, turn] of descriptions) {
    const match = pattern.exec(body);
    if (match) return body.slice(0, match.index) + turn(match);
  }
  const match = /(\S+)$/.exec(body);
  if (!match) return null;
  const turned = turnWord(match[1]);
  if (!turned) return null;
  return `${body.slice(0, match.index)}${turned} 수 있어요`;
}

/** A note's text "(…다)" in the report's tone, or null. */
function turnNote(note: string): string | null {
  if (thinking.test(note)) return guess(note);
  const fact = facts.find(([from]) => note.endsWith(from));
  return fact ? note.slice(0, -fact[0].length) + fact[1] : null;
}

/** One sentence without its final period, or null when it cannot turn. */
function turnSentence(sentence: string): string | null {
  // A note at the end, "(바른 값은 …)": kept as is unless it is a statement
  // of its own ("(실제로는 좁아진다)"), which is turned too.
  const note = /\s*\(((?:[^()]|\([^()]*\))*)\)$/.exec(sentence);
  const body = note ? sentence.slice(0, note.index) : sentence;
  let tail = note ? note[0] : "";
  if (note && /다$/.test(note[1])) {
    const turned = turnNote(note[1]);
    if (!turned) return null;
    tail = `${note[0].slice(0, note[0].indexOf("("))}(${turned})`;
  }
  const turned = guess(body);
  return turned === null ? null : `${turned}${tail}`;
}

/**
 * "([9수02-01] M1과 같은 오류)": a note naming another misconception by
 * its internal ID, which students never see (DESIGN.md 리포트 응답).
 */
const crossReference = /\s*\(\[9수\d{2}-\d{2}\][^()]*\)/g;

/** The text without internal references ("([9수02-01] M1과 같은 오류)"). */
export const withoutReferences = (text: string) =>
  text.replace(crossReference, "").trim();

/**
 * The text as the report shows it, and whether its tone was turned.
 * Already in the "…요" tone (older data, test fixtures) or not a sentence:
 * only the internal references go.
 */
export function misconceptionTone(text: string): {
  text: string;
  changed: boolean;
} {
  const cleaned = withoutReferences(text);
  const withStop = cleaned.endsWith(".") ? cleaned : `${cleaned}.`;
  if (!/다(?: \(.*\))?\.$/.test(withStop))
    return { text: cleaned, changed: false };
  // Sentences end at ". " (a decimal point like "0.\dot{3}" has no space).
  const sentences = withStop.split(/(?<=\.)\s+/);
  const turned: string[] = [];
  for (const sentence of sentences) {
    const one = turnSentence(sentence.replace(/\.$/, ""));
    if (one === null) return { text: cleaned, changed: false };
    turned.push(`${one}.`);
  }
  return { text: turned.join(" "), changed: true };
}

/** Whether a text reads in the report's tone already ("…요."). */
const polite = (text: string) => /요[.!?]?(?: \(.*\))?\.?$/.test(text);

/**
 * One concept's misconceptions as shown: all turned, or — when one of
 * them cannot turn — all as written (without internal references), so a
 * concept never mixes two tones.
 */
export function shownMisconceptions(texts: string[]): string[] {
  const results = texts.map(misconceptionTone);
  if (results.every((result) => result.changed || polite(result.text)))
    return results.map((result) => result.text);
  return texts.map(withoutReferences);
}

export const shownMisconception = (text: string) =>
  misconceptionTone(text).text;
