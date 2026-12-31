from datetime import datetime
from functools import lru_cache
from typing import Annotated, Protocol, TypeVar, cast
from uuid import UUID

from fastapi import Depends
from postgrest.exceptions import APIError
from postgrest.types import CountMethod
from pydantic import TypeAdapter
from supabase import Client

from app.diagnoses.schemas import (
    Answer,
    AnswerInput,
    AnswerRow,
    Assessment,
    Choice,
    CompletedDiagnosis,
    Concept,
    Diagnosis,
    GradingRow,
    HistoryCursor,
    HistoryItem,
    HistoryRecord,
    Item,
    LatestResult,
    MisconceptionRow,
    OpenReport,
    Question,
    QuestionChoice,
    QuestionSlot,
    ReportRow,
    RubricRow,
    StandardLink,
    StartResult,
    Unit,
)
from app.profiles import _supabase_client
from app.settings import Settings, get_settings

T = TypeVar("T")
# History rows: the unit (with its display ID and number) and the stored
# report's stage word only, never scores (docs/SCORING.md 5).
HISTORY_COLUMNS = (
    "id,status,abort_reason,started_at,stage1_submitted_at,completed_at,aborted_at,"
    "unit:display_units(id,grade,number,name,publisher),reports(unit_stage)"
)


class AnswerConflict(Exception):
    pass


class DiagnosesRepository(Protocol):
    def expire(self, user_id: UUID) -> None: ...
    def is_limit_exempt(self, user_id: UUID) -> bool: ...
    def count_submissions(self, user_id: UUID, since: datetime) -> int: ...
    def stop_stage2(self, user_id: UUID, diagnosis_id: UUID) -> str: ...
    def units(self) -> list[Unit]: ...
    def standards(self) -> list[StandardLink]: ...
    def concepts(self) -> list[Concept]: ...
    def assessments(self) -> list[Assessment]: ...
    def question_slots(self) -> list[QuestionSlot]: ...
    def questions_by_ids(self, ids: list[UUID]) -> list[Question]: ...
    def history(self, user_id: UUID) -> dict[UUID, datetime]: ...
    def in_progress(self, user_id: UUID) -> list[Diagnosis]: ...
    def latest_results(self, user_id: UUID) -> dict[int, LatestResult]: ...
    def list_diagnoses(
        self,
        user_id: UUID,
        limit: int,
        before: HistoryCursor | None,
        unit_id: int | None = None,
        with_result: bool = False,
    ) -> list[HistoryItem]: ...
    def all_history(self, user_id: UUID) -> list[HistoryItem]: ...
    def start(
        self, user_id: UUID, unit_id: int, restart: bool, ids: list[UUID]
    ) -> StartResult: ...
    def diagnosis(self, user_id: UUID, diagnosis_id: UUID) -> Diagnosis | None: ...
    def items(self, user_id: UUID, diagnosis_id: UUID) -> list[Item]: ...
    def choices(self, question_id: UUID) -> list[Choice]: ...
    def answers(self, user_id: UUID, item_ids: list[int]) -> list[AnswerRow]: ...
    def save_answer(
        self, user_id: UUID, item_id: int, answer: AnswerInput
    ) -> Answer: ...
    def question_choices(self, question_id: UUID) -> list[QuestionChoice]: ...
    def rubric(self, question_id: UUID) -> list[RubricRow]: ...
    def misconceptions(self) -> list[MisconceptionRow]: ...
    def gradings(self, user_id: UUID, item_ids: list[int]) -> list[GradingRow]: ...
    def report(self, user_id: UUID, diagnosis_id: UUID) -> ReportRow | None: ...
    def open_reports(
        self, user_id: UUID, question_ids: list[UUID]
    ) -> dict[UUID, OpenReport]: ...
    def submit_stage(
        self,
        user_id: UUID,
        diagnosis_id: UUID,
        stage: int,
        gradings: list[dict[str, object]],
        question_ids: list[UUID],
        daily_limit: int | None = None,
    ) -> str: ...
    def create_report(
        self,
        user_id: UUID,
        diagnosis_id: UUID,
        gradings: list[dict[str, object]],
        report: dict[str, object],
    ) -> str: ...


class SupabaseDiagnoses:
    def __init__(self, client: Client) -> None:
        self.client = client

    def _pages(
        self,
        table: str,
        columns: str,
        adapter: TypeAdapter[list[T]],
        user_id: UUID | None = None,
    ) -> list[T]:
        result: list[T] = []
        offset = 0
        while True:
            query = self.client.table(table).select(columns)
            if user_id is not None:
                query = query.eq("user_id", str(user_id))
            rows = adapter.validate_python(
                query.order("id").range(offset, offset + 499).execute().data
            )
            result.extend(rows)
            if len(rows) < 500:
                return result
            offset += len(rows)

    def is_limit_exempt(self, user_id: UUID) -> bool:
        return bool(
            self.client.table("diagnosis_limit_exempt")
            .select("user_id")
            .eq("user_id", str(user_id))
            .limit(1)
            .execute()
            .data
        )

    def count_submissions(self, user_id: UUID, since: datetime) -> int:
        response = (
            self.client.table("diagnoses")
            .select("id", count=CountMethod.exact)
            .eq("user_id", str(user_id))
            .gte("stage1_submitted_at", since.isoformat())
            .limit(1)
            .execute()
        )
        if response.count is None:
            raise RuntimeError("Diagnosis count missing")
        return response.count

    def stop_stage2(self, user_id: UUID, diagnosis_id: UUID) -> str:
        response = self.client.rpc(
            "diagnosis_stop_stage2",
            {"p_user_id": str(user_id), "p_diagnosis_id": str(diagnosis_id)},
        ).execute()
        return TypeAdapter(str).validate_python(response.data)

    def expire(self, user_id: UUID) -> None:
        self.client.rpc("diagnosis_expire", {"p_user_id": str(user_id)}).execute()

    def list_diagnoses(
        self,
        user_id: UUID,
        limit: int,
        before: HistoryCursor | None,
        unit_id: int | None = None,
        with_result: bool = False,
    ) -> list[HistoryItem]:
        query = (
            self.client.table("diagnoses")
            .select(HISTORY_COLUMNS)
            .eq("user_id", str(user_id))
        )
        if unit_id is not None:
            query = query.eq("display_unit_id", unit_id)
        if with_result:
            # Leave out the tries stopped before stage 1 (no result, F-10).
            # `not.and` keeps the cursor's `or` the only `or` parameter.
            query.request.params = query.request.params.add(
                "not.and", "(status.eq.aborted,stage1_submitted_at.is.null)"
            )
        if before is not None:
            timestamp = before.started_at.isoformat()
            query = query.or_(
                f"started_at.lt.{timestamp},and(started_at.eq.{timestamp},id.lt.{before.id})"
            )
        rows = TypeAdapter(list[HistoryRecord]).validate_python(
            query.order("started_at", desc=True)
            .order("id", desc=True)
            .limit(limit)
            .execute()
            .data
        )
        return [row.item() for row in rows]

    def all_history(self, user_id: UUID) -> list[HistoryItem]:
        result: list[HistoryItem] = []
        offset = 0
        while True:
            rows = TypeAdapter(list[HistoryRecord]).validate_python(
                self.client.table("diagnoses")
                .select(HISTORY_COLUMNS)
                .eq("user_id", str(user_id))
                .order("started_at", desc=True)
                .order("id", desc=True)
                .range(offset, offset + 499)
                .execute()
                .data
            )
            result.extend(row.item() for row in rows)
            if len(rows) < 500:
                return result
            offset += len(rows)

    def units(self) -> list[Unit]:
        return TypeAdapter(list[Unit]).validate_python(
            self.client.table("display_units")
            .select("id,grade,number,name,publisher,aliases")
            .execute()
            .data
        )

    def standards(self) -> list[StandardLink]:
        return TypeAdapter(list[StandardLink]).validate_python(
            self.client.table("display_unit_standards")
            .select("display_unit_id,standard_code")
            .execute()
            .data
        )

    def concepts(self) -> list[Concept]:
        return self._pages(
            "concepts", "id,standard_code,name", TypeAdapter(list[Concept])
        )

    def assessments(self) -> list[Assessment]:
        return self._pages(
            "assessment_items",
            "id,concept_id,level,question_type",
            TypeAdapter(list[Assessment]),
        )

    def question_slots(self) -> list[QuestionSlot]:
        return self._pages(
            "questions",
            "id,assessment_item_id,variant,question_type,difficulty,status",
            TypeAdapter(list[QuestionSlot]),
        )

    def questions_by_ids(self, ids: list[UUID]) -> list[Question]:
        if not ids:
            return []
        return TypeAdapter(list[Question]).validate_python(
            self.client.table("questions")
            .select(
                "id,assessment_item_id,variant,question_type,body,figure,explanation,"
                "model_answer,hard_condition,hard_condition_reason,difficulty,status"
            )
            .in_("id", [str(question_id) for question_id in dict.fromkeys(ids)])
            .execute()
            .data
        )

    def history(self, user_id: UUID) -> dict[UUID, datetime]:
        items = self._pages(
            "diagnosis_items",
            "id,diagnosis_id,user_id,stage,position,question_id,assessment_item_id",
            TypeAdapter(list[Item]),
            user_id,
        )
        diagnoses = self._pages(
            "diagnoses",
            "id,user_id,display_unit_id,status,abort_reason,started_at,stage1_submitted_at",
            TypeAdapter(list[Diagnosis]),
            user_id,
        )
        times = {d.id: d.started_at for d in diagnoses}
        result: dict[UUID, datetime] = {}
        for item in items:
            time = times[item.diagnosis_id]
            if item.question_id not in result or time > result[item.question_id]:
                result[item.question_id] = time
        return result

    def in_progress(self, user_id: UUID) -> list[Diagnosis]:
        return TypeAdapter(list[Diagnosis]).validate_python(
            self.client.table("diagnoses")
            .select(
                "id,user_id,display_unit_id,status,abort_reason,started_at,stage1_submitted_at"
            )
            .eq("user_id", str(user_id))
            .in_("status", ["stage1", "stage2"])
            .execute()
            .data
        )

    def latest_results(self, user_id: UUID) -> dict[int, LatestResult]:
        result: dict[int, LatestResult] = {}
        offset = 0
        while True:
            data = (
                self.client.table("diagnoses")
                .select("id,display_unit_id,completed_at,reports(unit_stage)")
                .eq("user_id", str(user_id))
                .eq("status", "completed")
                .order("completed_at", desc=True)
                .order("id", desc=True)
                .range(offset, offset + 499)
                .execute()
                .data
            )
            rows = TypeAdapter(list[CompletedDiagnosis]).validate_python(data)
            for row in rows:
                if row.display_unit_id not in result:
                    result[row.display_unit_id] = LatestResult(
                        diagnosis_id=row.id,
                        completed_at=row.completed_at,
                        unit_stage=row.reports[0].unit_stage if row.reports else None,
                    )
            if len(rows) < 500:
                return result
            offset += len(rows)

    def start(
        self, user_id: UUID, unit_id: int, restart: bool, ids: list[UUID]
    ) -> StartResult:
        try:
            response = self.client.rpc(
                "diagnosis_start",
                {
                    "p_user_id": str(user_id),
                    "p_display_unit_id": unit_id,
                    "p_restart": restart,
                    "p_question_ids": [str(i) for i in ids],
                },
            ).execute()
        except APIError as exc:
            if exc.code != "23505" or "diagnoses_one_in_progress" not in str(
                exc.message
            ):
                raise
            rows = TypeAdapter(list[dict[str, UUID]]).validate_python(
                self.client.table("diagnoses")
                .select("id")
                .eq("user_id", str(user_id))
                .eq("display_unit_id", unit_id)
                .in_("status", ["stage1", "stage2"])
                .limit(1)
                .execute()
                .data
            )
            return StartResult(
                result="in_progress", diagnosis_id=rows[0]["id"] if rows else None
            )
        return StartResult.model_validate(response.data)

    def diagnosis(self, user_id: UUID, diagnosis_id: UUID) -> Diagnosis | None:
        rows = TypeAdapter(list[Diagnosis]).validate_python(
            self.client.table("diagnoses")
            .select(
                "id,user_id,display_unit_id,status,abort_reason,started_at,stage1_submitted_at"
            )
            .eq("id", str(diagnosis_id))
            .eq("user_id", str(user_id))
            .execute()
            .data
        )
        return rows[0] if rows else None

    def items(self, user_id: UUID, diagnosis_id: UUID) -> list[Item]:
        return TypeAdapter(list[Item]).validate_python(
            self.client.table("diagnosis_items")
            .select(
                "id,diagnosis_id,user_id,stage,position,question_id,assessment_item_id"
            )
            .eq("diagnosis_id", str(diagnosis_id))
            .eq("user_id", str(user_id))
            .execute()
            .data
        )

    def choices(self, question_id: UUID) -> list[Choice]:
        return TypeAdapter(list[Choice]).validate_python(
            self.client.table("question_choices")
            .select("no,text,figure")
            .eq("question_id", str(question_id))
            .order("no")
            .execute()
            .data
        )

    def open_reports(
        self, user_id: UUID, question_ids: list[UUID]
    ) -> dict[UUID, OpenReport]:
        """The user's own unhandled reports on these questions. Filtered by
        user_id here: the Secret key skips RLS."""
        if not question_ids:
            return {}
        rows = (
            self.client.table("question_reports")
            .select("question_id,status,created_at")
            .eq("user_id", str(user_id))
            .in_("question_id", sorted({str(q) for q in question_ids}))
            .in_("status", ["received", "in_review"])
            .execute()
            .data
        )
        return {
            UUID(str(row["question_id"])): OpenReport.model_validate(row)
            for row in cast(list[dict[str, object]], rows)
        }

    def answers(self, user_id: UUID, item_ids: list[int]) -> list[AnswerRow]:
        if not item_ids:
            return []
        return TypeAdapter(list[AnswerRow]).validate_python(
            self.client.table("answers")
            .select("diagnosis_item_id,selected_choice,written_text,updated_at")
            .eq("user_id", str(user_id))
            .in_("diagnosis_item_id", item_ids)
            .execute()
            .data
        )

    def save_answer(self, user_id: UUID, item_id: int, answer: AnswerInput) -> Answer:
        try:
            response = (
                self.client.table("answers")
                .upsert(
                    {
                        "diagnosis_item_id": item_id,
                        "user_id": str(user_id),
                        **answer.model_dump(),
                    },
                    on_conflict="diagnosis_item_id",
                )
                .execute()
            )
        except APIError as exc:
            # Trigger exceptions are raised for concurrent state changes.
            if exc.code == "P0001":
                raise AnswerConflict from exc
            raise
        return Answer.model_validate(response.data[0])

    def question_choices(self, question_id: UUID) -> list[QuestionChoice]:
        response = (
            self.client.table("question_choices")
            .select("no,text,figure,is_correct,misconception_id")
            .eq("question_id", str(question_id))
            .order("no")
            .execute()
        )
        return TypeAdapter(list[QuestionChoice]).validate_python(response.data)

    def rubric(self, question_id: UUID) -> list[RubricRow]:
        rows = TypeAdapter(list[RubricRow]).validate_python(
            self.client.table("rubric_elements")
            .select("id,no,description,points,required")
            .eq("question_id", str(question_id))
            .order("no")
            .execute()
            .data
        )
        if rows:
            links = TypeAdapter(list[dict[str, object]]).validate_python(
                self.client.table("rubric_element_misconceptions")
                .select("rubric_element_id,misconception_id")
                .in_("rubric_element_id", [r.id for r in rows])
                .execute()
                .data
            )
            for row in rows:
                row.related_misconception_ids = [
                    str(link["misconception_id"])
                    for link in links
                    if link["rubric_element_id"] == row.id
                ]
        return rows

    def misconceptions(self) -> list[MisconceptionRow]:
        rows = self._pages(
            "misconceptions",
            "id,standard_code,local_id,content",
            TypeAdapter(list[MisconceptionRow]),
        )
        links = TypeAdapter(list[dict[str, str]]).validate_python(
            self.client.table("misconception_concepts")
            .select("misconception_id,concept_id")
            .execute()
            .data
        )
        for row in rows:
            row.concept_ids = [
                link["concept_id"]
                for link in links
                if link["misconception_id"] == row.id
            ]
        return rows

    def gradings(self, user_id: UUID, item_ids: list[int]) -> list[GradingRow]:
        if not item_ids:
            return []
        response = (
            self.client.table("gradings")
            .select(
                "diagnosis_item_id,score,passed,selected_misconception_id,element_results,detected_misconception_ids,ai_model,prompt_version"
            )
            .eq("user_id", str(user_id))
            .in_("diagnosis_item_id", item_ids)
            .execute()
        )
        return TypeAdapter(list[GradingRow]).validate_python(response.data)

    def report(self, user_id: UUID, diagnosis_id: UUID) -> ReportRow | None:
        response = (
            self.client.table("reports")
            .select(
                "unit_score,unit_stage,concepts,misconception_ids,text,ai_model,prompt_version"
            )
            .eq("user_id", str(user_id))
            .eq("diagnosis_id", str(diagnosis_id))
            .execute()
        )
        rows = TypeAdapter(list[ReportRow]).validate_python(response.data)
        return rows[0] if rows else None

    def submit_stage(
        self,
        user_id: UUID,
        diagnosis_id: UUID,
        stage: int,
        gradings: list[dict[str, object]],
        question_ids: list[UUID],
        daily_limit: int | None = None,
    ) -> str:
        params: dict[str, object] = {
            "p_user_id": str(user_id),
            "p_diagnosis_id": str(diagnosis_id),
            "p_gradings": gradings,
        }
        if stage == 1:
            params["p_stage2_question_ids"] = [str(q) for q in question_ids]
            params["p_daily_limit"] = daily_limit
        response = self.client.rpc(f"diagnosis_submit_stage{stage}", params).execute()
        return TypeAdapter(str).validate_python(response.data)

    def create_report(
        self,
        user_id: UUID,
        diagnosis_id: UUID,
        gradings: list[dict[str, object]],
        report: dict[str, object],
    ) -> str:
        response = self.client.rpc(
            "report_create",
            {
                "p_user_id": str(user_id),
                "p_diagnosis_id": str(diagnosis_id),
                "p_gradings": gradings,
                "p_report": report,
            },
        ).execute()
        return TypeAdapter(str).validate_python(response.data)


@lru_cache
def _repository(url: str, secret: str) -> SupabaseDiagnoses:
    return SupabaseDiagnoses(_supabase_client(url, secret))


def get_diagnoses(
    settings: Annotated[Settings, Depends(get_settings)],
) -> DiagnosesRepository:
    return _repository(
        str(settings.supabase_url).rstrip("/"),
        settings.supabase_secret_key.get_secret_value(),
    )
