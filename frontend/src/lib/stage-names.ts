/**
 * Understanding stage names (docs/SCORING.md). The report, the landing
 * preview and the learning map all read them from here so one stage is never
 * called two things (plan #56 decision 1).
 */
export const stageNames = {
  deep: "깊이 이해",
  basic: "기본 이해",
  notYet: "아직 이해 못 함",
} as const;

/** F-14's name for one AI-graded stage-1 submission. */
export const quotaName = "개념 체크";
