"use client";
import { Button } from "@astryxdesign/core/Button";
import { HStack } from "@astryxdesign/core/HStack";
import { InternationalizationProvider } from "@astryxdesign/core/i18n";
import koKR from "@astryxdesign/core/locales/ko-KR.generated.js";
import { useRouter } from "next/navigation";
import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import {
  ApiError,
  authRedirect,
  getDiagnosis,
  getQuota,
  stopStage2,
  isDailyLimit,
  quotaMessage,
  type Quota,
  saveAnswer,
  submitStage,
  type AnswerInput,
  type Diagnosis,
  type Item,
} from "@/lib/diagnosis-api";
import { publicEnv } from "@/lib/env";
import { createClient } from "@/lib/supabase/client";
import StatusScreen from "@/components/status-screen";
import ReportView from "./report-view";
import SolveHeader, { SolveContext } from "./solve-header";
import {
  BackLink,
  ClosedAlert,
  GradingDialog,
  InlineError,
  LoadFailureScreen,
  PassCard,
  QuestionSheet,
  QuotaLine,
  ReloadScreen,
  SaveAlert,
  SaveStatus,
  SolveActions,
  StopDialog,
  SubmitDialog,
  hintText,
  type AfterSend,
  type Chip,
  type LoadFailure,
  type SaveFailure,
  type SaveState,
} from "./solve-parts";
import { reachable } from "./step-bar";
import {
  ReportButton,
  ReportDialog,
  useReportDialog,
} from "@/components/report-button";
import { itemParam } from "@/lib/report-format";
import { reportHeadLine } from "@/lib/history-format";
import { siteName } from "@/lib/site";
import { setNavSection } from "@/lib/nav-section";
import { cameFromHistory, cameFromReports } from "@/lib/history-return";

const initialAnswer = (item: Item): AnswerInput =>
  item.question_type === "multiple_choice"
    ? { selected_choice: item.answer?.selected_choice ?? 0 }
    : { written_text: item.answer?.written_text ?? "" };
const answered = (answer: AnswerInput | undefined) =>
  !!answer &&
  ("selected_choice" in answer
    ? answer.selected_choice > 0
    : answer.written_text.trim().length > 0);
const failureOf = (error: unknown): SaveFailure =>
  error instanceof ApiError ? "server" : "offline";
/** 409 on a save: "Stage is not accepting answers" (router.py save_answer). */
const isClosedSave = (error: unknown) =>
  error instanceof ApiError && error.status === 409;
const codeOf = (error: unknown) =>
  error instanceof ApiError &&
  error.detail &&
  typeof error.detail === "object" &&
  "code" in error.detail
    ? String(error.detail.code)
    : null;

// Astryx strings in Korean: a loading button reads "로드 중" instead of
// "Loading" (plan #64 F18), with the app's own word.
const messages = { "ko-KR": koKR };
const overrides = {
  "ko-KR": { "@astryx.button.loading": "처리하고 있어요" },
};

/** Submit errors, by what the server said (router.py `_submit`). */
function submitErrorText(error: unknown, limit: number) {
  if (isDailyLimit(error)) return quotaMessage(limit);
  if (!(error instanceof ApiError))
    return "인터넷 연결이 끊겨 제출하지 못했어요. 연결을 확인하고 다시 제출해 주세요.";
  if (error.status === 503)
    return "채점을 하지 못했어요. 답은 그대로 있으니 잠시 뒤 다시 제출해 주세요.";
  if (codeOf(error) === "unanswered")
    return "답하지 않은 문제가 있어요. 문제 번호에서 확인하고 다시 제출해 주세요.";
  return "제출하지 못했어요. 답은 그대로 있으니 잠시 뒤 다시 제출해 주세요.";
}
const changedText = "다른 창에서 답이 바뀌었어요. 확인하고 다시 제출해 주세요.";
/** "3번·5번 답이 바뀌었어요. …" (re-critique F7). */
const changedListText = (positions: number[]) =>
  positions.length
    ? `${positions.map((position) => `${position}번`).join("·")} 답이 바뀌었어요. 확인하고 다시 제출해 주세요.`
    : changedText;
const timeoutText =
  "채점이 오래 걸려 기다리기를 멈췄어요. 답은 그대로 있어요. 잠시 뒤 다시 제출해 주세요.";
/**
 * How long the grading wait lasts before it stops waiting (re-critique
 * F4). AI grading takes about 4 seconds (DESIGN.md "채점·2단계·리포트 >
 * 구현하며 정한 것"); a stage-2 submit also writes the report, so the wait
 * takes the upper end of 30-45 seconds.
 */
export const submitTimeoutMs = 45_000;
/** Multiple choice saves the last pick after this pause (re-critique F16). */
const choiceSaveDelayMs = 300;
const serialize = (input: AnswerInput | undefined) => JSON.stringify(input);

export default function DiagnosisView({ id }: { id: string }) {
  const router = useRouter();
  const [diagnosis, setDiagnosis] = useState<Diagnosis | null>(null);
  const [answers, setAnswers] = useState<Record<number, AnswerInput>>({});
  const latest = useRef<Record<number, AnswerInput>>({});
  const saved = useRef<Record<number, string>>({});
  const queues = useRef<Record<number, Promise<boolean>>>({});
  const timers = useRef<Record<number, ReturnType<typeof setTimeout>>>({});
  const token = useRef<string | null>(null);
  const [index, setIndex] = useState(0);
  const [states, setStates] = useState<Record<number, SaveState>>({});
  const [failures, setFailures] = useState<Record<number, SaveFailure>>({});
  const [loadFailure, setLoadFailure] = useState<LoadFailure | null>(null);
  const [loadAttempt, setLoadAttempt] = useState(0);
  const [quota, setQuota] = useState<Quota | null>(null);
  const [quotaError, setQuotaError] = useState(false);
  const [confirm, setConfirm] = useState(false);
  const [submitError, setSubmitError] = useState("");
  const [grading, setGrading] = useState(false);
  const [stopConfirm, setStopConfirm] = useState(false);
  const [stopBusy, setStopBusy] = useState(false);
  const [stopError, setStopError] = useState("");
  /** "다른 창에서 답이 바뀌었어요" above the submit button (F4). */
  const [pageError, setPageError] = useState("");
  /** Saving got 409: the stage takes no more answers (F5). */
  const [closed, setClosed] = useState(false);
  const closedRef = useRef(false);
  const [reloading, setReloading] = useState(false);
  /** Stage 1 passed: the card before the first stage-2 question (F10). */
  const [passed, setPassed] = useState(false);
  /** The column's height when stage 1 passed, so nothing moves (F10). */
  const [reserve, setReserve] = useState<number | null>(null);
  /** Sent, but the diagnosis did not load again (re-critique F3, F4). */
  const [afterSend, setAfterSend] = useState<AfterSend | null>(null);
  const [afterSendError, setAfterSendError] = useState(false);
  const afterSendStage = useRef(1);
  /** Questions another window changed, marked in the list (F7). */
  const [changed, setChanged] = useState<ReadonlySet<number>>(new Set());
  /** The question the half-way line shows on, once (re-critique F18). */
  const [cheerItem, setCheerItem] = useState<number | null>(null);
  const cheered = useRef(false);
  const lastAnswered = useRef<number | null>(null);
  const [listOpen, setListOpen] = useState(false);
  const busy = grading || stopBusy;
  const submitButtonRef = useRef<HTMLButtonElement>(null);
  const cancelRef = useRef<HTMLButtonElement>(null);
  const submitErrorRef = useRef<HTMLParagraphElement>(null);
  const pageErrorRef = useRef<HTMLParagraphElement>(null);
  const closedAlertRef = useRef<HTMLDivElement>(null);
  const mainRef = useRef<HTMLElement>(null);
  const rootRef = useRef<HTMLDivElement>(null);
  /** Set when the shown question changes; an effect then focuses it (F3). */
  const focusQuestion = useRef(false);
  const readonly =
    !!diagnosis &&
    diagnosis.status !== "stage1" &&
    diagnosis.status !== "stage2";
  const stage = diagnosis?.status === "stage2" ? 2 : 1;
  const stageItems =
    diagnosis?.items.filter((item) => item.stage === stage) ?? [];
  const finished =
    !!diagnosis &&
    (diagnosis.status === "completed" ||
      (diagnosis.status === "aborted" &&
        diagnosis.stage1_submitted_at !== null));
  const reports = useReportDialog();
  /**
   * Solved in this page (a stage was open when it loaded): once finished,
   * the report belongs to 학습하기 and its way back is 단원 선택으로 (plan
   * #66 F1).
   */
  const [solvedHere, setSolvedHere] = useState(false);
  /** The `?item=` question ("내 신고" links to it), shown once (plan #60). */
  const [focusItem, setFocusItem] = useState<number | null>(null);
  const writable = useRef(false);
  /**
   * Shows `data`. `wanted`: the question to show (an item id), else the
   * first one not answered. `keepStates`: keep the save states (F5).
   */
  const applyDiagnosis = useCallback(
    (data: Diagnosis, wanted?: number | null) => {
      const values = Object.fromEntries(
        data.items.map((item) => [item.id, initialAnswer(item)]),
      );
      latest.current = values;
      saved.current = Object.fromEntries(
        data.items.map((item) => [item.id, JSON.stringify(values[item.id])]),
      );
      setAnswers(values);
      setDiagnosis(data);
      setStates({});
      setFailures({});
      setChanged(new Set());
      lastAnswered.current = null;
      closedRef.current = false;
      setClosed(false);
      writable.current = data.status === "stage1" || data.status === "stage2";
      if (writable.current) setSolvedHere(true);
      const activeItems = data.items.filter(
        (item) => item.stage === (data.status === "stage2" ? 2 : 1),
      );
      const first = activeItems.findIndex((item) => !answered(values[item.id]));
      const asked = wanted
        ? activeItems.findIndex((item) => item.id === wanted)
        : -1;
      // Re-critique F9: all answered, so it opens where 제출하기 is.
      setIndex(
        asked >= 0
          ? asked
          : first < 0
            ? Math.max(activeItems.length - 1, 0)
            : first,
      );
    },
    [],
  );
  // The page opens at its top with focus on its title, once per diagnosis
  // and again when it turns into a report (F6: a finished diagnosis used to
  // stay where the submit button was).
  const shownFor = useRef<string | null>(null);
  useEffect(() => {
    if (!diagnosis) return;
    const key = `${diagnosis.id}:${readonly ? "report" : "solve"}`;
    if (shownFor.current === key) return;
    shownFor.current = key;
    window.scrollTo(0, 0);
    rootRef.current
      ?.querySelector<HTMLElement>("h1")
      ?.focus({ preventScroll: true });
  }, [diagnosis, readonly]);
  // A new question (이전·다음, a number, 심화 시작) or the passed card:
  // its head comes into view and its title takes focus, so a screen reader
  // says which question this is (F3, F20).
  useEffect(() => {
    if (!focusQuestion.current) return;
    focusQuestion.current = false;
    const title =
      rootRef.current?.querySelector<HTMLElement>("#sv-question-title");
    if (!title) return;
    const head = title.closest(".sv-head, .sv-pass") ?? title;
    const top = head.getBoundingClientRect().top;
    if (top < 0) window.scrollBy(0, top - 16);
    title.focus({ preventScroll: true });
  }, [index, stage, passed, diagnosis]);
  // Re-critique F14: the loading screen starts at the top too.
  useLayoutEffect(() => {
    window.scrollTo(0, 0);
  }, [id]);
  // F17, re-critique F13: the tab names the unit ("… 리포트" once it is
  // finished), put back when leaving.
  const tabTitle = diagnosis
    ? readonly
      ? `${diagnosis.unit.name} 리포트 · ${siteName}`
      : `${diagnosis.unit.name} · ${siteName}`
    : null;
  useEffect(() => {
    if (!tabTitle) return;
    const previous = document.title;
    document.title = tabTitle;
    return () => {
      document.title = previous;
    };
  }, [tabTitle]);
  // Re-critique F5: the menu shows where this page belongs.
  const past = diagnosis ? readonly && !solvedHere : cameFromHistory(id);
  const fromReports = cameFromReports(id);
  const section = fromReports
    ? "reports"
    : diagnosis || past
      ? past
        ? "history"
        : "learn"
      : null;
  useEffect(() => {
    setNavSection(section);
  }, [section]);
  useEffect(() => () => setNavSection(null), []);
  const loadQuota = useCallback(
    () =>
      getQuota()
        .then((data) => {
          setQuota(data);
          setQuotaError(false);
        })
        .catch((e) => {
          if (!authRedirect(e, router.push)) setQuotaError(true);
        }),
    [router],
  );
  // Re-critique F19: the save on leaving needs the token at that moment
  // and cannot wait, so the token here follows every refresh (never logged
  // or put in an address).
  useEffect(() => {
    const auth = createClient().auth;
    void auth.getSession().then(({ data }) => {
      token.current = data.session?.access_token ?? null;
    });
    const {
      data: { subscription },
    } = auth.onAuthStateChange((_event, session) => {
      token.current = session?.access_token ?? null;
    });
    return () => subscription.unsubscribe();
  }, []);
  useEffect(() => {
    const timer = window.setTimeout(() => void loadQuota(), 0);
    return () => window.clearTimeout(timer);
  }, [loadQuota]);
  useEffect(() => {
    let active = true;
    getDiagnosis(id)
      .then((data) => {
        if (!active) return;
        const wanted = itemParam(window.location.search);
        setFocusItem(wanted);
        applyDiagnosis(data, wanted);
      })
      .catch((e) => {
        if (!active || authRedirect(e, router.push)) return;
        setLoadFailure(
          e instanceof ApiError
            ? e.status === 404
              ? "missing"
              : "server"
            : "offline",
        );
      });
    return () => {
      active = false;
    };
  }, [id, router, applyDiagnosis, loadAttempt]);
  /**
   * The stage takes no more answers (F5). Re-critique F8: what did not
   * save goes back to the last saved answer, so the count and the sheet
   * show only what the server has.
   */
  const markClosed = useCallback(() => {
    if (closedRef.current) return;
    closedRef.current = true;
    writable.current = false;
    Object.values(timers.current).forEach(clearTimeout);
    const kept = { ...latest.current };
    for (const [key, value] of Object.entries(saved.current))
      if (serialize(kept[Number(key)]) !== value)
        kept[Number(key)] = JSON.parse(value) as AnswerInput;
    latest.current = kept;
    setAnswers(kept);
    setStates({});
    setFailures({});
    setClosed(true);
  }, []);
  const save = useCallback(
    (itemId: number): Promise<boolean> => {
      clearTimeout(timers.current[itemId]);
      if (closedRef.current) return Promise.resolve(false);
      const input = latest.current[itemId];
      if (!input || ("selected_choice" in input && !input.selected_choice))
        return Promise.resolve(true);
      const serialized = JSON.stringify(input);
      if (saved.current[itemId] === serialized && !queues.current[itemId])
        return Promise.resolve(true);
      setStates((prev) => ({ ...prev, [itemId]: "saving" }));
      const previous = queues.current[itemId] ?? Promise.resolve(true);
      const task = previous
        .catch(() => false)
        .then(async () => {
          if (closedRef.current) return false;
          try {
            await saveAnswer(id, itemId, input);
            saved.current[itemId] = serialized;
            if (JSON.stringify(latest.current[itemId]) === serialized)
              setStates((prev) => ({ ...prev, [itemId]: "saved" }));
            return true;
          } catch (e) {
            if (authRedirect(e, router.push)) return false;
            // F5: a closed stage is told once; retrying cannot help.
            if (isClosedSave(e)) {
              markClosed();
              return false;
            }
            setStates((prev) => ({ ...prev, [itemId]: "error" }));
            setFailures((prev) => ({ ...prev, [itemId]: failureOf(e) }));
            return false;
          }
        });
      queues.current[itemId] = task;
      void task.then(() => {
        if (queues.current[itemId] === task) delete queues.current[itemId];
      });
      return task;
    },
    [id, router, markClosed],
  );
  useEffect(() => {
    const currentTimers = timers.current;
    const flush = () => {
      if (!writable.current || !token.current) return;
      for (const [key, input] of Object.entries(latest.current)) {
        if (
          saved.current[Number(key)] === JSON.stringify(input) ||
          ("selected_choice" in input && !input.selected_choice)
        )
          continue;
        void fetch(
          `${publicEnv.NEXT_PUBLIC_API_BASE_URL}/diagnoses/${encodeURIComponent(id)}/items/${key}/answer`,
          {
            method: "PUT",
            keepalive: true,
            headers: {
              Authorization: `Bearer ${token.current}`,
              "Content-Type": "application/json",
            },
            body: JSON.stringify(input),
          },
        ).catch(() => {});
      }
    };
    window.addEventListener("pagehide", flush);
    return () => {
      window.removeEventListener("pagehide", flush);
      flush();
      Object.values(currentTimers).forEach(clearTimeout);
    };
  }, [id]);
  // Focus moves to what needs reading: the closed notice (F5), the
  // "answers changed" line above the submit button (F4), and an error in
  // the submit dialog (F1; Astryx also focuses its data-autofocus target).
  useEffect(() => {
    if (closed) closedAlertRef.current?.focus();
  }, [closed]);
  useEffect(() => {
    if (pageError) pageErrorRef.current?.focus();
  }, [pageError]);
  useEffect(() => {
    if (!confirm) return;
    const timer = window.setTimeout(
      () =>
        (submitErrorRef.current ?? cancelRef.current)?.focus({
          preventScroll: true,
        }),
      0,
    );
    return () => window.clearTimeout(timer);
  }, [confirm, submitError]);
  function update(item: Item, input: AnswerInput) {
    latest.current = { ...latest.current, [item.id]: input };
    setAnswers(latest.current);
    // Re-critique F16: arrow keys move the pick on every press, so a pick
    // is saved (and "저장됨" read out) once it rests for a moment. Leaving
    // or moving on saves at once.
    clearTimeout(timers.current[item.id]);
    setStates((prev) => ({ ...prev, [item.id]: "idle" }));
    timers.current[item.id] = setTimeout(
      () => void save(item.id),
      item.question_type === "multiple_choice" ? choiceSaveDelayMs : 1000,
    );
  }
  function show(next: number) {
    focusQuestion.current = true;
    setPageError("");
    setCheerItem(null);
    const shown = stageItems[next]?.id;
    if (shown !== undefined && changed.has(shown))
      setChanged((prev) => new Set([...prev].filter((key) => key !== shown)));
    setIndex(next);
  }
  async function move(next: number) {
    if (!diagnosis || next === index) return;
    const current = stageItems[index];
    // A failed save stays on the bar as "저장 안 됨" (F5); the number panel
    // opens where the bar is grouped (phones) so it is seen.
    if (!readonly && current && !(await save(current.id)) && !closedRef.current)
      setListOpen(true);
    show(next);
  }
  function startStage2() {
    setPassed(false);
    setReserve(null);
    show(0);
  }
  function openConfirm() {
    setSubmitError("");
    setPageError("");
    setConfirm(true);
    if (stage === 1) void loadQuota();
  }
  function closeConfirm() {
    setConfirm(false);
    setSubmitError("");
    queueMicrotask(() => submitButtonRef.current?.focus());
  }
  /** Shows the diagnosis after a submit or stop went through. */
  function enterUpdated(
    updated: Diagnosis,
    fromStage: number,
    height: number | null,
  ) {
    if (fromStage === 1 && updated.status === "stage2") {
      setReserve(height);
      setPassed(true);
      focusQuestion.current = true;
    }
    applyDiagnosis(updated);
    if (fromStage === 1) void loadQuota();
  }
  /**
   * Re-critique F3: the request went through, so a failed reload is not a
   * failed submit; it says so and offers 다시 불러오기.
   */
  async function showAfterSend(kind: AfterSend, fromStage: number) {
    writable.current = false;
    const height = mainRef.current?.offsetHeight ?? null;
    try {
      enterUpdated(await getDiagnosis(id), fromStage, height);
    } catch (e) {
      if (authRedirect(e, router.push)) return;
      afterSendStage.current = fromStage;
      setAfterSendError(false);
      setAfterSend(kind);
    }
  }
  /**
   * Re-critique F4: the wait stopped, but the server may have taken the
   * submit. Reads the diagnosis: still open means not submitted (answers
   * kept, back to the dialog); otherwise it went through.
   */
  async function checkAfterTimeout(fromStage: number): Promise<string> {
    const height = mainRef.current?.offsetHeight ?? null;
    try {
      const updated = await getDiagnosis(id);
      const open =
        updated.status === `stage${fromStage}` &&
        (fromStage === 2 || updated.stage1_submitted_at === null);
      if (open) return timeoutText;
      writable.current = false;
      enterUpdated(updated, fromStage, height);
    } catch (e) {
      if (authRedirect(e, router.push)) return "";
      writable.current = false;
      afterSendStage.current = fromStage;
      setAfterSendError(false);
      setAfterSend("unknown");
    }
    return "";
  }
  async function submit() {
    if (!diagnosis) return;
    const current = stageItems[index];
    const fromStage = stage;
    setConfirm(false);
    setGrading(true);
    setSubmitError("");
    setPageError("");
    let failed = "";
    const controller = new AbortController();
    let timedOut = false;
    const timer = window.setTimeout(() => {
      timedOut = true;
      controller.abort();
    }, submitTimeoutMs);
    try {
      const results = await Promise.all(
        stageItems.map((item) => save(item.id)),
      );
      if (closedRef.current) return;
      if (results.some((result) => !result)) {
        failed =
          "답을 저장하지 못해 제출하지 않았어요. 연결을 확인하고 다시 제출해 주세요.";
        return;
      }
      try {
        await submitStage(id, fromStage === 2 ? 2 : 1, controller.signal);
      } catch (e) {
        if (!timedOut) throw e;
        failed = await checkAfterTimeout(fromStage);
        return;
      }
      window.clearTimeout(timer);
      await showAfterSend("submitted", fromStage);
    } catch (e) {
      if (authRedirect(e, router.push)) return;
      const code = codeOf(e);
      if (isDailyLimit(e)) {
        // Re-critique F5: the dialog turns into "오늘은 제출할 수 없어요".
        const info = e.detail as { limit?: number };
        const limit = info.limit ?? quota?.limit ?? 3;
        setQuota({
          limit,
          used: limit,
          remaining: 0,
          unlimited: false,
          resets_at: null,
        });
        setConfirm(true);
      } else if (code === "answers_changed") {
        // F4: the changed answers come in where the student is; F7: which
        // ones, in the words and on the list.
        const before = latest.current;
        try {
          const updated = await getDiagnosis(id);
          applyDiagnosis(updated, current?.id);
          const moved = updated.items.filter(
            (value) =>
              value.stage === fromStage &&
              serialize(before[value.id]) !== serialize(initialAnswer(value)),
          );
          setChanged(new Set(moved.map((value) => value.id)));
          if (moved.length) setListOpen(true);
          setPageError(changedListText(moved.map((value) => value.position)));
        } catch (reloadError) {
          if (!authRedirect(reloadError, router.push))
            failed =
              "바뀐 답을 불러오지 못했어요. 새로고침해 주세요. 답은 그대로 있어요.";
        }
      } else if (code === "not_in_progress" || code === "already_submitted")
        markClosed();
      else failed = submitErrorText(e, quota?.limit ?? 3);
    } finally {
      window.clearTimeout(timer);
      setGrading(false);
      if (failed) {
        setSubmitError(failed);
        setConfirm(true);
      }
    }
  }
  async function stop() {
    setStopBusy(true);
    setStopError("");
    try {
      const results = await Promise.all(
        stageItems.map((item) => save(item.id)),
      );
      if (closedRef.current) {
        setStopConfirm(false);
        return;
      }
      if (results.some((result) => !result)) {
        setStopError(
          "답을 저장하지 못했어요. 연결을 확인하고 다시 시도해 주세요.",
        );
        return;
      }
      await stopStage2(id);
      setStopConfirm(false);
      await showAfterSend("stopped", 2);
    } catch (e) {
      if (authRedirect(e, router.push)) return;
      const code = codeOf(e);
      if (code === "not_in_progress" || code === "already_submitted") {
        setStopConfirm(false);
        markClosed();
      } else
        setStopError(
          e instanceof ApiError
            ? "진단을 끝내지 못했어요. 잠시 뒤 다시 시도해 주세요."
            : "인터넷 연결이 끊겨 진단을 끝내지 못했어요. 연결을 확인하고 다시 시도해 주세요.",
        );
    } finally {
      setStopBusy(false);
    }
  }
  async function reloadAfterSend() {
    setReloading(true);
    try {
      const updated = await getDiagnosis(id);
      setAfterSend(null);
      enterUpdated(updated, afterSendStage.current, null);
    } catch (e) {
      if (!authRedirect(e, router.push)) setAfterSendError(true);
    } finally {
      setReloading(false);
    }
  }
  async function reload() {
    setReloading(true);
    try {
      const current = stageItems[index];
      applyDiagnosis(await getDiagnosis(id), current?.id);
    } catch (e) {
      if (!authRedirect(e, router.push))
        setLoadFailure(e instanceof ApiError ? "server" : "offline");
    } finally {
      setReloading(false);
    }
  }
  function retryLoad() {
    setLoadFailure(null);
    setLoadAttempt((count) => count + 1);
  }

  const item = stageItems[index];
  const answer = item ? answers[item.id] : undefined;
  const canSubmit =
    stageItems.length > 0 &&
    stageItems.every((value) => answered(answers[value.id])) &&
    !readonly;
  const isLast = index === stageItems.length - 1;
  const currentAnswered = answered(answer);
  const chips: Chip[] = stageItems.map((value) => ({
    id: value.id,
    position: value.position,
    state:
      states[value.id] === "error"
        ? "error"
        : answered(answers[value.id])
          ? "answered"
          : "empty",
    changed: changed.has(value.id),
  }));
  const answeredCount = chips.filter(
    (chip) => chip.state === "answered",
  ).length;
  /**
   * A number on the bar or the panel (decision 2): only an answered
   * question, the current one, or the first one not answered. The screen
   * checks it here too, not only by what it draws.
   */
  function pick(at: number) {
    if (!reachable(chips, index)[at]) return;
    void move(at);
  }
  const quotaZero =
    stage === 1 && !!quota && !quota.unlimited && quota.remaining === 0;
  const solving = !!diagnosis && !readonly && !loadFailure && !afterSend;
  // Re-critique F18: past half of the stage, once, on the question where
  // it happened (not when the page opens already past half).
  const total = stageItems.length;
  const cheerCandidate = item?.id ?? null;
  useEffect(() => {
    const before = lastAnswered.current;
    lastAnswered.current = answeredCount;
    if (
      before === null ||
      cheered.current ||
      cheerCandidate === null ||
      total < 2
    )
      return;
    if (
      before * 2 <= total &&
      answeredCount * 2 > total &&
      answeredCount < total
    ) {
      cheered.current = true;
      setCheerItem(cheerCandidate);
    }
  }, [answeredCount, total, cheerCandidate]);
  // Re-critique F22: on phones the loading screen keeps the solve
  // screen's top room, so nothing moves when the questions come.
  const tight =
    solving ||
    !!afterSend ||
    (!diagnosis && !loadFailure && !past && !fromReports);
  // F24: loading with no known origin, the link waits instead of saying
  // "단원 선택으로" and then changing.
  const originKnown = !!diagnosis || past || fromReports || !!loadFailure;
  const from = fromReports ? "reports" : past ? "history" : "submit";
  const back = !originKnown ? (
    <span className="sv-back-pending" aria-hidden="true" />
  ) : fromReports ? (
    <BackLink
      href="/reports"
      label="내 신고"
      onClick={(event) => {
        if (!cameFromReports(id) || window.history.length < 2) return;
        event.preventDefault();
        router.back();
      }}
    />
  ) : past ? (
    <BackLink
      href="/history"
      label="지난 기록"
      onClick={(event) => {
        if (!cameFromHistory(id) || window.history.length < 2) return;
        event.preventDefault();
        router.back();
      }}
    />
  ) : (
    <BackLink href="/" label="단원 선택으로" />
  );
  return (
    <InternationalizationProvider
      locale="ko-KR"
      messages={messages}
      overrides={overrides}
    >
      <div
        className={`sv${solving ? " sv-solving" : ""}${tight ? " sv-tight" : ""}`}
        ref={rootRef}
      >
        {solving ? (
          <SolveContext unit={diagnosis.unit.name}>{back}</SolveContext>
        ) : (
          back
        )}
        {afterSend && (
          <ReloadScreen
            kind={afterSend}
            busy={reloading}
            error={afterSendError}
            onReload={() => void reloadAfterSend()}
          />
        )}
        {loadFailure && (
          <LoadFailureScreen failure={loadFailure} onRetry={retryLoad} />
        )}
        {!diagnosis && !loadFailure && (
          <StatusScreen mood="waiting" title="진단을 불러오고 있어요." live />
        )}
        {diagnosis && !loadFailure && (
          <>
            {readonly && !finished && (
              <div className="report-head">
                <h1 tabIndex={-1}>
                  {diagnosis.unit.number}. {diagnosis.unit.name}
                </h1>
                <p>{reportHeadLine(diagnosis)}</p>
              </div>
            )}
            {/* Stopped in stage 1: nothing was graded, so there is no
                report (F-06). A full mascot screen instead of a notice. */}
            {diagnosis.status === "aborted" && !finished && (
              <StatusScreen
                mood="resting"
                title={
                  diagnosis.abort_reason === "expired"
                    ? "기간이 지나 중단된 진단이에요"
                    : "새로 시작해서 중단된 진단이에요"
                }
                description={
                  diagnosis.abort_reason === "expired"
                    ? "시작하고 3일 안에 제출하지 않아 진단이 멈췄어요. 기본 문제를 제출하기 전에 멈춰서 결과는 없어요. 단원을 다시 골라 새로 시작해 보세요."
                    : "같은 단원을 새로 시작해서 이 진단은 멈췄어요. 기본 문제를 제출하기 전이라 결과는 없어요. 새 진단은 단원 선택에서 이어서 풀 수 있어요."
                }
                actions={
                  <HStack gap={2} wrap="wrap" hAlign="center">
                    <Button label="단원 선택으로" href="/" variant="primary" />
                    <Button
                      label="지난 기록"
                      href="/history"
                      variant="secondary"
                    />
                  </HStack>
                }
              />
            )}
            {finished && (
              <ReportView
                diagnosis={diagnosis}
                focusItem={focusItem}
                from={from}
              />
            )}
            {solving && (passed || (item && answer)) && (
              <div className="sv-cols">
                <section
                  className={passed ? "sv-main sv-main-pass" : "sv-main"}
                  aria-labelledby="sv-question-title"
                  ref={mainRef}
                  style={passed && reserve ? { minHeight: reserve } : undefined}
                >
                  {passed ? (
                    <PassCard count={stageItems.length} onStart={startStage2} />
                  ) : (
                    item &&
                    answer && (
                      <>
                        <SolveHeader
                          stage={stage}
                          position={item.position}
                          chips={chips}
                          current={index}
                          open={listOpen}
                          onToggle={() => setListOpen((open) => !open)}
                          onPick={pick}
                          quotaZero={quotaZero}
                          status={<SaveStatus state={states[item.id]} />}
                          action={
                            <ReportButton
                              reported={
                                !!reports.reportOf(item.id, item.open_report)
                              }
                              onClick={() =>
                                reports.openFor({
                                  itemId: item.id,
                                  stage: item.stage,
                                  position: item.position,
                                  openReport: reports.reportOf(
                                    item.id,
                                    item.open_report,
                                  ),
                                })
                              }
                            />
                          }
                        />
                        <QuestionSheet
                          item={item}
                          answer={answer}
                          disabled={busy || closed}
                          onChoose={(choice) =>
                            update(item, { selected_choice: choice })
                          }
                          onWrite={(text) =>
                            update(item, { written_text: text })
                          }
                        />
                        {closed ? (
                          <ClosedAlert
                            alertRef={closedAlertRef}
                            busy={reloading}
                            onReload={() => void reload()}
                          />
                        ) : (
                          <>
                            {states[item.id] === "error" && (
                              <SaveAlert
                                position={item.position}
                                failure={failures[item.id] ?? "offline"}
                                busy={busy}
                                onRetry={() => void save(item.id)}
                              />
                            )}
                            <SolveActions
                              isFirst={index === 0}
                              isLast={isLast}
                              canGo={isLast ? canSubmit : currentAnswered}
                              busy={busy}
                              hint={
                                currentAnswered ? null : hintText(item, isLast)
                              }
                              cheer={cheerItem === item.id}
                              above={
                                pageError && (
                                  <InlineError
                                    text={pageError}
                                    errorRef={pageErrorRef}
                                  />
                                )
                              }
                              submitRef={submitButtonRef}
                              onPrev={() => void move(index - 1)}
                              onNext={() =>
                                isLast ? openConfirm() : void move(index + 1)
                              }
                              onStop={
                                stage === 2
                                  ? () => {
                                      setStopError("");
                                      setStopConfirm(true);
                                    }
                                  : undefined
                              }
                            />
                          </>
                        )}
                        {/* The 개념 체크 line from the number card, under
                            the buttons. */}
                        <QuotaLine
                          stage={stage}
                          quota={quota}
                          quotaError={quotaError}
                        />
                      </>
                    )
                  )}
                </section>
              </div>
            )}
            {solving && <ReportDialog place="solve" {...reports.dialog} />}
            {solving && stage === 2 && (
              <StopDialog
                isOpen={stopConfirm}
                unanswered={
                  stageItems.filter((value) => !answered(answers[value.id]))
                    .length
                }
                busy={stopBusy}
                error={stopError}
                onCancel={() => setStopConfirm(false)}
                onStop={() => void stop()}
              />
            )}
            {solving && (
              <>
                <SubmitDialog
                  isOpen={confirm && !grading}
                  stage={stage}
                  count={stageItems.length}
                  quota={quota}
                  quotaError={quotaError}
                  error={submitError}
                  errorRef={submitErrorRef}
                  cancelRef={cancelRef}
                  onCancel={closeConfirm}
                  onSubmit={() => void submit()}
                />
                <GradingDialog isOpen={grading} />
              </>
            )}
          </>
        )}
      </div>
    </InternationalizationProvider>
  );
}
