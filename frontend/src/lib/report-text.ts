import type { Diagnosis, Item, Report } from "./diagnosis-api";
import { positionLabel } from "./report-format";
import { stageNames } from "./stage-names";

/**
 * Words of the report screen (plan #66, mockup experiments/report-mockups,
 * user "이대로 구현"). Everything here is computed from the report's
 * concept stages and the diagnosis items; the AI text is shown as written.
 */

export type Concept = Report["concepts"][number];
export type StageKey = "deep" | "basic" | "notyet";

export const stageKey = (stage: string | null): StageKey | null =>
  stage === stageNames.deep
    ? "deep"
    : stage === stageNames.basic
      ? "basic"
      : stage === stageNames.notYet
        ? "notyet"
        : null;

/** A concept that had no question this time ("이번엔 문제가 없었어요"). */
export const isUnmeasured = (concept: Concept) =>
  concept.not_measured || stageKey(concept.stage) === null;

/** The verdict, one sentence a title's size (F2). */
export function verdictText(unit: string, stage: string | null) {
  switch (stageKey(stage)) {
    case "deep":
      return `${unit}, 깊이 이해했어요`;
    case "basic":
      return `${unit}, 기본은 이해했어요`;
    case "notyet":
      return `${unit}, 아직 이해하지 못했어요`;
    default:
      return `${unit}, 이번엔 잴 문제가 없었어요`;
  }
}

/** 은/는, 을/를 by the last syllable (a digit or Latin letter: 은/을). */
function hasFinal(word: string) {
  const last = word.trim().at(-1) ?? "";
  const code = last.charCodeAt(0);
  if (code >= 0xac00 && code <= 0xd7a3) return (code - 0xac00) % 28 !== 0;
  return true;
}
export const topic = (word: string) => `${word}${hasFinal(word) ? "은" : "는"}`;

/** "a, b, c 외 2개" (F3: the list stays one line's worth). */
export function namesList(names: string[], cap = 3) {
  if (names.length <= cap) return names.join(", ");
  return `${names.slice(0, cap).join(", ")} 외 ${names.length - cap}개`;
}

export type ScopeSentence = {
  /** What was measured and how it went. */
  lead: string;
  /** "다시 볼 개념:" and the names (re-critique F15: one word for both). */
  focus: { label: string; names: string } | null;
  /** "3개 개념은 이번에 문제가 없었어요." */
  unmeasured: string | null;
};

/**
 * F3: says only what was measured. "측정한 4개 개념은 모두 깊이
 * 이해했어요. / 3개 개념은 이번에 문제가 없었어요."
 */
export function scopeSentence(concepts: Concept[]): ScopeSentence {
  const measured = concepts.filter((concept) => !isUnmeasured(concept));
  const none = concepts.length - measured.length;
  const of = (key: StageKey) =>
    measured.filter((concept) => stageKey(concept.stage) === key);
  const deep = of("deep");
  const basic = of("basic");
  const notyet = of("notyet");
  const unmeasured =
    none > 0 ? `${none}개 개념은 이번에 문제가 없었어요.` : null;
  if (measured.length === 0)
    return {
      lead: "이번 진단에서는 잴 수 있는 문제가 없었어요.",
      focus: null,
      unmeasured,
    };
  const total =
    none > 0 ? `측정한 ${measured.length}개 개념` : `${measured.length}개 개념`;
  const all = `${none > 0 ? `${total}은` : `${total}을`} 모두`;
  const said: Record<StageKey, string> = {
    deep: "깊이 이해했어요.",
    // Re-critique F7: "…은 기본은" doubled the topic marker.
    basic: "기본까지 이해했어요.",
    notyet: "다시 볼 부분이 있어요.",
  };
  let lead: string;
  if (measured.length === 1)
    lead = `${topic(measured[0].name)} ${said[stageKey(measured[0].stage) ?? "notyet"]}`;
  else if (deep.length === measured.length) lead = `${all} 깊이 이해했어요.`;
  else if (basic.length === measured.length) lead = `${all} ${said.basic}`;
  else if (deep.length > 1)
    lead = `${total} 중 ${deep.length}개는 깊이 이해했어요.`;
  else if (deep.length === 1)
    lead = `${total} 중 ${topic(deep[0].name)} 깊이 이해했어요.`;
  else if (basic.length > 0)
    lead = `${total} 중 ${basic.length}개는 ${said.basic}`;
  else lead = `${all} 다시 볼 부분이 있어요.`;
  const focus =
    notyet.length > 0
      ? {
          label: "다시 볼 개념:",
          names: namesList(notyet.map((concept) => concept.name)),
        }
      : basic.length > 0
        ? {
            label: "다시 볼 개념:",
            names: namesList(basic.map((concept) => concept.name)),
          }
        : null;
  return { lead, focus, unmeasured };
}

/** Measured concepts first, then the ones without questions (user "맨 아래로"). */
export function orderedConcepts(concepts: Concept[]) {
  return [
    ...concepts.filter((concept) => !isUnmeasured(concept)),
    ...concepts.filter(isUnmeasured),
  ];
}

/**
 * F8: a section is shown when the numbers say it has something to say
 * (a concept 아직 이해 못 함 / a misconception) and the AI wrote it, so the
 * AI's "…없어요" sentences never show.
 */
export function shownSections(report: Report) {
  return {
    notUnderstood:
      report.concepts.some((concept) => stageKey(concept.stage) === "notyet") &&
      report.text.not_understood.trim().length > 0,
    misconceptions:
      report.concepts.some((concept) => concept.misconceptions.length > 0) &&
      report.text.misconception_explanations.trim().length > 0,
    nextSteps: report.text.next_steps.trim().length > 0,
  };
}

/**
 * F9: "다음 학습 방향" split into sentences. A sentence ends at ". "
 * outside a formula ("$0.5$" keeps its point).
 */
export function sentencesOf(text: string) {
  const sentences: string[] = [];
  let current = "";
  let inMath = false;
  for (let i = 0; i < text.length; i++) {
    const char = text[i];
    current += char;
    if (char === "$") inMath = !inMath;
    if (
      !inMath &&
      /[.!?]/.test(char) &&
      (i === text.length - 1 || /\s/.test(text[i + 1]))
    ) {
      if (current.trim()) sentences.push(current.trim());
      current = "";
    }
  }
  if (current.trim()) sentences.push(current.trim());
  return sentences;
}

/** A sentence that asks the student to do something ("…해 보세요."). */
const isAction = (sentence: string) =>
  /(?:세요|봐요|해요|봅시다|하자)[.!?]?$/.test(sentence);

/**
 * Re-critique F8: only what to do is numbered; a sentence that is not an
 * action ("…은 이번에 측정하지 않았어요.") is a plain note above the steps.
 */
export function nextSteps(text: string) {
  const sentences = sentencesOf(text);
  return {
    notes: sentences.filter((sentence) => !isAction(sentence)),
    steps: sentences.filter(isAction),
  };
}

/** A question's result, by shape and words (F4). */
export type ResultKind = "ok" | "bad" | "none";
export const resultOf = (item: Item): ResultKind =>
  !item.result ? "none" : item.result.passed ? "ok" : "bad";
export const resultWords: Record<ResultKind, string> = {
  ok: "맞음",
  bad: "틀림",
  none: "풀지 않음",
};
/** The opened question's tag: red only here (user "더 조용한 색으로"). */
export const resultTag: Record<ResultKind, string> = {
  ok: "맞았어요",
  bad: "틀렸어요",
  none: "풀지 않은 문제",
};
/** Said when another question opens (F19): "기본 문제 2번, 틀렸어요". */
export const spokenQuestion = (item: Item) =>
  `${positionLabel(item.stage, item.position)}, ${resultTag[resultOf(item)]}`;
/** Short place on a concept's link: "기본 3번". */
export const shortPosition = (item: Pick<Item, "stage" | "position">) =>
  `${item.stage === 1 ? "기본" : "심화"} ${item.position}번`;

/** The questions in the order the results show them (기본 → 심화). */
export const resultOrder = (items: Item[]) =>
  [...items].sort((a, b) => a.stage - b.stage || a.position - b.position);

/** A concept's questions, by the report's `item_ids`. */
export function conceptItems(concept: Concept, items: Item[]) {
  const byId = new Map(items.map((item) => [item.id, item]));
  return resultOrder(
    (concept.item_ids ?? []).flatMap((id) => {
      const item = byId.get(id);
      return item ? [item] : [];
    }),
  );
}

/** Where the student came from, for the way back and the closing (F1, F24). */
export type ReportFrom = "submit" | "history" | "reports";
export const backLabels: Record<ReportFrom, { href: string; label: string }> = {
  submit: { href: "/", label: "단원 선택으로" },
  history: { href: "/history", label: "지난 기록" },
  reports: { href: "/reports", label: "내 신고" },
};
/** The closing's way back, after its first one or two buttons. */
export const closingSecond: Record<
  ReportFrom,
  { href: string; label: string }
> = {
  submit: { href: "/history", label: "지난 기록 보기" },
  history: { href: "/history", label: "지난 기록으로" },
  reports: { href: "/reports", label: "내 신고로" },
};

/**
 * The report's end (re-critique F2, F14): one line and the main thing to
 * do, matched. 아직 이해 못 함 / 기본 이해 with a wrong question: "틀린
 * 문제부터 다시 보기" opens the first one on this page, "다음 단원 고르기"
 * is second. 깊이 이해, or nothing wrong to look at: "다음 단원 고르기".
 */
export type ClosingKey = StageKey | "none";
export type ClosingPlan = {
  key: ClosingKey;
  line: string;
  /** "review": 틀린 문제부터 다시 보기 first; "next": 다음 단원 고르기. */
  first: "review" | "next";
};
export function closingPlan(stage: string | null, wrong: number): ClosingPlan {
  const key = stageKey(stage) ?? "none";
  if (key === "none")
    return {
      key,
      line: "이번엔 잴 문제가 없었어요. 다른 단원을 골라 볼까요?",
      first: "next",
    };
  if (key === "deep")
    return {
      key,
      line: "잘 이해하고 있어요. 다른 단원도 확인해 볼까요?",
      first: "next",
    };
  if (wrong > 0)
    return {
      key,
      line:
        key === "basic"
          ? "기본은 탄탄해요. 틀린 문제부터 다시 보며 다져 봐요."
          : "괜찮아요. 틀린 문제부터 하나씩 다시 봐요.",
      first: "review",
    };
  // 기본 이해 with nothing wrong: 심화 was not solved or not ready yet.
  return {
    key,
    line:
      key === "basic"
        ? "기본은 탄탄해요. 다른 단원도 확인해 볼까요?"
        : "괜찮아요. 위의 개념부터 하나씩 다시 봐요.",
    first: "next",
  };
}
export const reviewLabel = "틀린 문제부터 다시 보기";

/** The note under the verdict for a diagnosis that ended early. */
export function endedNote(
  diagnosis: Pick<Diagnosis, "status" | "abort_reason">,
) {
  if (diagnosis.status !== "aborted") return null;
  if (diagnosis.abort_reason === "expired")
    return "심화 문제를 다 풀기 전에 3일이 지나 진단이 끝났어요. 답한 문제까지로 만든 리포트예요.";
  if (diagnosis.abort_reason === "stopped")
    return "심화 문제를 일부만 풀고 끝냈어요. 답한 문제까지로 만든 리포트예요.";
  return "심화 문제를 다 풀기 전에 진단이 끝났어요. 답한 문제까지로 만든 리포트예요.";
}

/** F12: what a failed report says, by the server's code. */
export type ReportFailure = "failed" | "answers_changed" | "no_report";
export type FailureWords = { title: string; body: string; action: string };
export const failureWords: Record<ReportFailure, FailureWords> = {
  failed: {
    title: "리포트를 만들지 못했어요",
    body: "답과 채점 결과는 저장돼 있어요. 잠시 뒤 다시 시도해 주세요. 문제별 결과는 아래에서 지금 볼 수 있어요.",
    action: "다시 시도",
  },
  answers_changed: {
    title: "다른 창에서 답이 바뀌었어요",
    body: "바뀐 답으로 리포트를 다시 만들어야 해요. 다시 시도하면 지금 답으로 만들어요.",
    action: "다시 시도",
  },
  no_report: {
    title: "이 진단은 아직 리포트를 만들 수 없어요",
    body: "다른 창에서 진단 상태가 바뀌었을 수 있어요. 새로 고침하면 지금 상태를 볼 수 있어요.",
    action: "새로 고침",
  },
};
/**
 * Re-critique F10: a retry that fails again says so, so the words (and
 * what the alert reads out) change.
 */
export function failureText(
  failure: ReportFailure,
  retried: boolean,
): FailureWords {
  const words = failureWords[failure];
  if (!retried || failure === "no_report") return words;
  return failure === "failed"
    ? {
        title: "다시 시도했지만 또 만들지 못했어요",
        body: "답과 채점 결과는 저장돼 있어요. 조금 더 기다렸다가 다시 시도해 주세요. 문제별 결과는 아래에서 지금 볼 수 있어요.",
        action: "다시 시도",
      }
    : {
        title: "다시 시도했지만 답이 또 바뀌었어요",
        body: "다른 창에서 아직 답을 고치고 있을 수 있어요. 그 창을 닫고 다시 시도해 주세요.",
        action: "다시 시도",
      };
}
