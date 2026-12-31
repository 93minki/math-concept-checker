import type { Unit } from "./diagnosis-api";
import { stageNames } from "./stage-names";

export type Progress =
  | "deep"
  | "basic"
  | "not_yet"
  | "in_progress"
  | "not_started"
  | "unavailable"
  | "done_unknown";
export function unitProgress(unit: Unit): Progress {
  if (unit.in_progress_diagnosis_id) return "in_progress";
  if (unit.latest_result) return resultStage(unit) ?? "done_unknown";
  return unit.status === "unavailable" ? "unavailable" : "not_started";
}
/** The latest finished result's stage, ignoring a diagnosis in progress. */
function resultStage(unit: Unit): "deep" | "basic" | "not_yet" | null {
  const stage = unit.latest_result?.unit_stage;
  if (stage === stageNames.deep) return "deep";
  if (stage === stageNames.basic) return "basic";
  if (stage === stageNames.notYet) return "not_yet";
  return null;
}
export const progressLabels: Record<Progress, string> = {
  deep: stageNames.deep,
  basic: stageNames.basic,
  not_yet: stageNames.notYet,
  in_progress: "진행 중",
  not_started: "시작 전",
  unavailable: "준비 중",
  done_unknown: "완료",
};
export type DiagnosedStage = "deep" | "basic" | "not_yet" | "done_unknown";
/**
 * A grade's progress (plan #56 decision 1): units with a finished diagnosis,
 * split by their latest stage. A unit being solved again still counts by its
 * last finished result.
 */
export function gradeProgress(units: Unit[], grade: string) {
  const group = units.filter((unit) => unit.grade === grade);
  const counts: Record<DiagnosedStage, number> = {
    deep: 0,
    basic: 0,
    not_yet: 0,
    done_unknown: 0,
  };
  for (const unit of group)
    if (unit.latest_result) counts[resultStage(unit) ?? "done_unknown"]++;
  const order: DiagnosedStage[] = ["deep", "basic", "not_yet", "done_unknown"];
  return {
    total: group.length,
    diagnosed: order.reduce((sum, stage) => sum + counts[stage], 0),
    counts,
    /** One entry per diagnosed unit, best stage first, for the stage bar. */
    cells: order.flatMap((stage) =>
      Array<DiagnosedStage>(counts[stage]).fill(stage),
    ),
  };
}

export const grades = ["중1", "중2", "중3"] as const;
export type Grade = (typeof grades)[number];
export const gradeStorageKey = "home-grade";
/**
 * The grade shown first (plan #56 decision 4, changed 2026-12-31 by
 * re-critique F15): the grade the student last chose on this device, then
 * the grade of a diagnosis in progress, then 중1.
 */
export function initialGrade(units: Unit[], stored: string | null): Grade {
  const remembered = grades.find((grade) => grade === stored);
  if (remembered) return remembered;
  return units.find((unit) => unit.in_progress_diagnosis_id)?.grade ?? "중1";
}

export type UnitMatch = { unit: Unit; concept: string | null };
const normalize = (text: string) => text.replace(/\s+/g, "").toLowerCase();
/**
 * Search by unit name, aliases and concept names (F-04). `concept` names the
 * concept that matched when the name and aliases did not, so the result can
 * say why it was found.
 */
export function searchUnits(units: Unit[], query: string): UnitMatch[] {
  const needle = normalize(query);
  if (!needle) return units.map((unit) => ({ unit, concept: null }));
  return units.flatMap((unit): UnitMatch[] => {
    if (
      [unit.name, ...unit.aliases].some((name) =>
        normalize(name).includes(needle),
      )
    )
      return [{ unit, concept: null }];
    const concept = unit.concepts.find((name) =>
      normalize(name).includes(needle),
    );
    return concept ? [{ unit, concept }] : [];
  });
}
