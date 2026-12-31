from datetime import datetime
from typing import Literal
from uuid import UUID

from pydantic import AwareDatetime, BaseModel, ConfigDict, Field, model_validator

from app.ai.schemas import Figure

UnitStatus = Literal["full", "partial", "unavailable"]
QuestionType = Literal["multiple_choice", "written"]


class Unit(BaseModel):
    id: int
    grade: str
    number: int
    name: str
    publisher: str
    aliases: list[str]


class LatestResult(BaseModel):
    diagnosis_id: UUID
    unit_stage: str | None
    completed_at: datetime


class UnitResponse(Unit):
    status: UnitStatus
    in_progress_diagnosis_id: UUID | None
    latest_result: LatestResult | None
    concepts: list[str]


class CompletedReport(BaseModel):
    unit_stage: str | None


class CompletedDiagnosis(BaseModel):
    id: UUID
    display_unit_id: int
    completed_at: datetime
    reports: list[CompletedReport]


class StandardLink(BaseModel):
    display_unit_id: int
    standard_code: str


class Concept(BaseModel):
    id: str
    standard_code: str
    name: str = ""


class Assessment(BaseModel):
    id: str
    concept_id: str
    level: str
    question_type: QuestionType


class QuestionSlot(BaseModel):
    id: UUID
    assessment_item_id: str
    variant: int
    question_type: QuestionType
    difficulty: str
    status: str


class Question(QuestionSlot):
    figure: Figure | None = None
    body: str
    explanation: str = ""
    model_answer: str | None = None
    hard_condition: str | None = None
    hard_condition_reason: str | None = None


class OpenReport(BaseModel):
    """The user's own report on a question that is not handled yet (the
    same rule as the 409 on a second report)."""

    status: Literal["received", "in_review"]
    created_at: datetime


class Diagnosis(BaseModel):
    id: UUID
    user_id: UUID
    display_unit_id: int
    status: Literal["stage1", "stage2", "completed", "aborted"]
    abort_reason: Literal["expired", "restarted", "stopped"] | None
    started_at: datetime
    stage1_submitted_at: datetime | None
    stage2_submitted_at: datetime | None = None


class HistoryCursor(BaseModel):
    started_at: AwareDatetime
    id: UUID


class HistoryUnit(BaseModel):
    id: int
    grade: str
    number: int
    name: str
    publisher: str


class HistoryItem(BaseModel):
    id: UUID
    status: Literal["stage1", "stage2", "completed", "aborted"]
    abort_reason: Literal["expired", "restarted", "stopped"] | None
    started_at: AwareDatetime
    stage1_submitted_at: AwareDatetime | None
    completed_at: AwareDatetime | None
    aborted_at: AwareDatetime | None
    # The stored report's stage word; None without a report (AI failure,
    # still in progress, stopped before stage 1).
    unit_stage: str | None = None
    unit: HistoryUnit


class HistoryRecord(HistoryItem):
    """One `diagnoses` row with its embedded report, as PostgREST returns it."""

    reports: list[CompletedReport] | CompletedReport | None = None

    def item(self) -> HistoryItem:
        reports = self.reports
        report = (
            (reports[0] if reports else None) if isinstance(reports, list) else reports
        )
        return HistoryItem.model_validate(
            {
                **self.model_dump(exclude={"reports", "unit_stage"}),
                "unit_stage": report.unit_stage if report else None,
            }
        )


class HistoryUnitSummary(BaseModel):
    """One unit on the history page (plan #58 A): the unit's latest try and
    counts. No scores, understanding numbers or concept IDs."""

    unit: HistoryUnit
    latest: HistoryItem
    attempt_count: int
    no_result_count: int
    no_result_first_at: AwareDatetime | None
    no_result_last_at: AwareDatetime | None
    stage_trail: list[str | None]
    # The head row's shown time (when it ended, else when it started); the
    # cards are ordered by it (re-critique F3).
    latest_at: AwareDatetime


class Item(BaseModel):
    id: int
    diagnosis_id: UUID
    user_id: UUID
    stage: int
    position: int
    question_id: UUID
    assessment_item_id: str


class Choice(BaseModel):
    figure: Figure | None = None
    no: int
    text: str


class Answer(BaseModel):
    selected_choice: int | None
    written_text: str | None
    updated_at: datetime


class AnswerRow(Answer):
    diagnosis_item_id: int


class AnswerInput(BaseModel):
    model_config = ConfigDict(extra="forbid")
    selected_choice: int | None = Field(default=None, ge=1, le=5, strict=True)
    written_text: str | None = Field(default=None, max_length=1000, strict=True)

    @model_validator(mode="after")
    def exactly_one(self) -> "AnswerInput":
        if len(self.model_fields_set) != 1 or (
            (self.selected_choice is None) == (self.written_text is None)
        ):
            raise ValueError("Exactly one answer is required")
        return self


class StartInput(BaseModel):
    display_unit_id: int
    restart: bool = False


class StartResult(BaseModel):
    result: Literal["created", "in_progress", "unit_not_found"]
    diagnosis_id: UUID | None = None


class QuestionChoice(Choice):
    is_correct: bool
    misconception_id: str | None


class RubricRow(BaseModel):
    id: int
    no: int
    description: str
    points: float
    required: bool
    related_misconception_ids: list[str] = []


class MisconceptionRow(BaseModel):
    id: str
    standard_code: str
    local_id: str
    content: str
    concept_ids: list[str] = []


class GradingRow(BaseModel):
    diagnosis_item_id: int
    score: float
    passed: bool
    selected_misconception_id: str | None = None
    element_results: list[dict[str, object]] | None = None
    detected_misconception_ids: list[str] = []
    ai_model: str | None = None
    prompt_version: str | None = None


class ReportRow(BaseModel):
    unit_score: float | None
    unit_stage: str | None
    concepts: list[dict[str, object]]
    misconception_ids: list[str]
    text: dict[str, str]
    ai_model: str
    prompt_version: str
