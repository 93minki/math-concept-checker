import type { Figure } from "@/lib/figures";
import type { OpenReport } from "@/lib/reports-api";

import { publicEnv } from "@/lib/env";
import { createClient } from "@/lib/supabase/client";
import { quotaName } from "./stage-names";

export type Unit = {
  id: number;
  grade: "중1" | "중2" | "중3";
  number: number;
  name: string;
  publisher: string;
  aliases: string[];
  concepts: string[];
  status: "full" | "partial" | "unavailable";
  in_progress_diagnosis_id: string | null;
  latest_result: {
    diagnosis_id: string;
    unit_stage: string | null;
    completed_at: string;
  } | null;
};
export type Answer = {
  selected_choice: number | null;
  written_text: string | null;
  updated_at: string;
};
export type AnswerInput =
  { selected_choice: number } | { written_text: string };
export type ItemResult = {
  passed: boolean;
  explanation: string;
  correct_choice?: number;
  model_answer?: string | null;
  elements?: { description: string; met: boolean; reason: string }[];
};
export type Report = {
  unit_stage: string | null;
  concepts: {
    name: string;
    stage: string | null;
    not_measured: boolean;
    deep_not_attempted: boolean;
    deep_not_measured: boolean;
    misconceptions: string[];
    /** The questions this concept was measured by (plan #66 F4). */
    item_ids: number[];
  }[];
  text: {
    not_understood: string;
    misconception_explanations: string;
    next_steps: string;
  };
};
export type Item = {
  result?: ItemResult | null;
  id: number;
  stage: number;
  position: number;
  question_type: "multiple_choice" | "written";
  body: string;
  figure: Figure | null;
  choices: {
    no: number;
    text: string;
    figure: Figure | null;
  }[];
  answer: Answer | null;
  /** The user's unhandled report on this question, for "신고함" (plan #60). */
  open_report?: OpenReport | null;
};
export type Diagnosis = {
  id: string;
  status: "stage1" | "stage2" | "completed" | "aborted";
  abort_reason: "expired" | "restarted" | "stopped" | null;
  started_at: string;
  stage1_submitted_at: string | null;
  unit: Pick<Unit, "id" | "grade" | "number" | "name" | "publisher" | "status">;
  items: Item[];
};
export type HistoryItem = {
  id: string;
  status: Diagnosis["status"];
  abort_reason: Diagnosis["abort_reason"];
  started_at: string;
  stage1_submitted_at: string | null;
  completed_at: string | null;
  aborted_at: string | null;
  /** The stored report's stage word; null without a report. */
  unit_stage: string | null;
  unit: Pick<Unit, "id" | "grade" | "number" | "name" | "publisher">;
};
export type HistoryPage = { items: HistoryItem[]; next_before: string | null };
/** One card on the history page (`GET /diagnoses/units`). */
export type HistoryUnitSummary = {
  unit: HistoryItem["unit"];
  /** The latest try with a result or in progress, else the latest try. */
  latest: HistoryItem;
  /** Tries that are not "stopped before stage 1" (in progress counts). */
  attempt_count: number;
  no_result_count: number;
  no_result_first_at: string | null;
  no_result_last_at: string | null;
  /** Up to three finished results' stages, oldest first. */
  stage_trail: (string | null)[];
  /** The head's shown time (ended, else started); the cards' order. */
  latest_at: string;
};

export class ApiError extends Error {
  constructor(
    public status: number,
    public detail: unknown = null,
  ) {
    super(`API error ${status}`);
  }
}

export async function request<T>(
  path: string,
  init: RequestInit = {},
): Promise<T> {
  const {
    data: { session },
  } = await createClient().auth.getSession();
  if (!session) throw new ApiError(401);
  const response = await fetch(`${publicEnv.NEXT_PUBLIC_API_BASE_URL}${path}`, {
    ...init,
    headers: {
      Authorization: `Bearer ${session.access_token}`,
      ...(init.body ? { "Content-Type": "application/json" } : {}),
      ...init.headers,
    },
  });
  if (!response.ok) {
    const body: unknown = await response.json().catch(() => null);
    const detail =
      body && typeof body === "object" && "detail" in body ? body.detail : null;
    throw new ApiError(response.status, detail);
  }
  if (response.status === 204) return undefined as T;
  return response.json() as Promise<T>;
}
export const deleteAccount = () =>
  request<void>("/account", { method: "DELETE" });
export type Quota = {
  limit: number | null;
  used: number | null;
  remaining: number | null;
  unlimited: boolean;
  resets_at: string | null;
};
export const getQuota = () => request<Quota>("/diagnoses/quota");
export const stopStage2 = (id: string) =>
  request<{ status: "aborted" }>(
    `/diagnoses/${encodeURIComponent(id)}/stages/2/stop`,
    { method: "POST" },
  );
export const quotaMessage = (limit: number) =>
  `오늘 ${quotaName} ${limit}번을 모두 썼어요. 지금 풀어 두면 내일 0시부터 제출할 수 있어요.`;
export function isDailyLimit(error: unknown): error is ApiError {
  return (
    error instanceof ApiError &&
    error.status === 429 &&
    !!error.detail &&
    typeof error.detail === "object" &&
    "code" in error.detail &&
    error.detail.code === "daily_limit"
  );
}
export const getUnits = () => request<Unit[]>("/units");
export const getHistory = (
  limit = 20,
  before?: string,
  unitId?: number,
  withResult = false,
) => {
  const params = new URLSearchParams({ limit: String(limit) });
  if (before !== undefined) params.set("before", before);
  if (unitId !== undefined) params.set("unit_id", String(unitId));
  // Re-critique F8: leave out the tries stopped before stage 1.
  if (withResult) params.set("with_result", "true");
  return request<HistoryPage>(`/diagnoses?${params}`);
};
export const getHistoryUnits = () =>
  request<HistoryUnitSummary[]>("/diagnoses/units");
export const startDiagnosis = (display_unit_id: number, restart: boolean) =>
  request<{ diagnosis_id: string }>("/diagnoses", {
    method: "POST",
    body: JSON.stringify({ display_unit_id, restart }),
  });
export const getDiagnosis = (id: string) =>
  request<Diagnosis>(`/diagnoses/${encodeURIComponent(id)}`);
export const saveAnswer = (
  id: string,
  itemId: number,
  answer: AnswerInput,
  keepalive = false,
) =>
  request<Answer>(
    `/diagnoses/${encodeURIComponent(id)}/items/${itemId}/answer`,
    { method: "PUT", body: JSON.stringify(answer), keepalive },
  );
export const submitStage = (id: string, stage: 1 | 2, signal?: AbortSignal) =>
  request<{ status: "stage2" | "completed"; report_ready: boolean }>(
    `/diagnoses/${encodeURIComponent(id)}/stages/${stage}/submit`,
    { method: "POST", signal },
  );
export const getReport = (id: string) =>
  request<Report>(`/diagnoses/${encodeURIComponent(id)}/report`);
export function authRedirect(
  error: unknown,
  push: (path: string) => void,
): boolean {
  if (
    error instanceof ApiError &&
    (error.status === 401 || error.status === 403)
  ) {
    push(error.status === 401 ? "/login" : "/signup/complete");
    return true;
  }
  return false;
}
