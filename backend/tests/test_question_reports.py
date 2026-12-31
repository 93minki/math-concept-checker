from uuid import UUID, uuid4

from cryptography.hazmat.primitives.asymmetric import ec
from fastapi.testclient import TestClient
from test_auth import USER_ID, token

from app.main import app
from app.question_reports import DuplicateReport, get_report_repository
from app.question_revision_ai import get_revision_engine

pytest_plugins = ["test_auth"]


class FakeReports:
    def __init__(self) -> None:
        self.question_id = uuid4()
        self.admin = False
        self.rev_id = uuid4()
        self.rev_status = "failed"
        self.replacement = uuid4()
        self.events: list[tuple[object, ...]] = []
        self.saved: list[dict[str, object]] = []
        # Every user's list rows, like the table: (owner, row).
        self.listed: list[tuple[UUID, dict[str, object]]] = []

    def is_admin(self, user_id: UUID) -> bool:
        return self.admin and user_id == USER_ID

    def grouped_reports(self, report_status: str | None) -> list[dict[str, object]]:
        return [
            {
                "question_id": str(self.question_id),
                "report_count": 1,
                "status": report_status,
            }
        ]

    def question_details(self, question_id: UUID) -> dict[str, object] | None:
        return (
            {"question": {"id": str(question_id)}}
            if question_id == self.question_id
            else None
        )

    def save_revision(self, row: dict[str, object]) -> dict[str, object]:
        self.events.append(("save", row))
        return row

    def revision(self, revision_id: UUID) -> dict[str, object] | None:
        return (
            {"id": str(revision_id), "status": self.rev_status}
            if revision_id == self.rev_id
            else None
        )

    def replace_question(self, revision_id: UUID, admin_id: UUID) -> UUID:
        self.events.append(("replace", revision_id, admin_id))
        return self.replacement

    def update_reports(self, question_id: UUID, target: str, note: str | None) -> int:
        self.events.append(("update", question_id, target, note))
        return 1

    def question_for_item(self, user_id: UUID, item_id: int) -> UUID | None:
        return self.question_id if user_id == USER_ID and item_id == 1 else None

    def create(
        self,
        user_id: UUID,
        item_id: int,
        question_id: UUID,
        kind: str,
        description: str,
    ) -> dict[str, object]:
        if self.saved:
            raise DuplicateReport(
                {"status": "in_review", "created_at": "2026-12-31T07:40:00+00:00"}
            )
        row: dict[str, object] = {
            "id": str(uuid4()),
            "status": "received",
            "kind": kind,
            "description": description,
        }
        self.saved.append(row)
        self.listed.append((user_id, row))
        return row

    def list_own(self, user_id: UUID) -> list[dict[str, object]]:
        return [row for owner, row in self.listed if owner == user_id]


def test_student_reports_are_authenticated_and_own_only(
    client: tuple[TestClient, ec.EllipticCurvePrivateKey],
) -> None:
    tc, key = client
    repo = FakeReports()
    app.dependency_overrides[get_report_repository] = lambda: repo
    payload = {"diagnosis_item_id": 1, "kind": "text", "description": "글 오류"}
    assert tc.post("/question-reports", json=payload).status_code == 401
    assert tc.get("/question-reports").status_code == 401
    headers = {"Authorization": f"Bearer {token(key)}"}
    assert (
        tc.post(
            "/question-reports",
            json={**payload, "diagnosis_item_id": 2},
            headers=headers,
        ).status_code
        == 404
    )
    assert (
        tc.post(
            "/question-reports",
            json={**payload, "description": "가" * 501},
            headers=headers,
        ).status_code
        == 422
    )
    assert (
        tc.post("/question-reports", json=payload, headers=headers).status_code == 201
    )
    duplicate = tc.post("/question-reports", json=payload, headers=headers)
    assert duplicate.status_code == 409
    # Re-critique F4: the open report comes back, so the page can say it.
    assert duplicate.json()["detail"] == {
        "code": "already_reported",
        "message": "Report already exists",
        "open_report": {
            "status": "in_review",
            "created_at": "2026-12-31T07:40:00+00:00",
        },
    }
    response = tc.get("/question-reports", headers=headers)
    assert response.status_code == 200
    assert len(response.json()) == 1
    assert "explanation" not in response.text and "is_correct" not in response.text


def test_admin_endpoints_reject_non_admin(
    client: tuple[TestClient, ec.EllipticCurvePrivateKey],
) -> None:
    tc, key = client
    repo = FakeReports()
    app.dependency_overrides[get_report_repository] = lambda: repo
    headers = {"Authorization": f"Bearer {token(key)}"}
    q = str(uuid4())
    paths: list[tuple[str, str, dict[str, object] | None]] = [
        ("GET", "/admin/me", None),
        ("GET", "/admin/reports", None),
        ("GET", f"/admin/questions/{q}", None),
        ("POST", f"/admin/questions/{q}/revisions/ai", None),
        ("POST", f"/admin/questions/{q}/revisions", {"payload": {}}),
        ("POST", f"/admin/revisions/{q}/approve", None),
        ("POST", f"/admin/questions/{q}/no-issue", {"note": "확인"}),
        ("POST", f"/admin/questions/{q}/in-review", None),
    ]
    for method, path, data in paths:
        assert tc.request(method, path, headers=headers, json=data).status_code == 403
        assert tc.request(method, path, json=data).status_code == 401


class FakeRevisionEngine:
    def generate(self, details: dict[str, object]) -> dict[str, object]:
        return {
            "payload": {"body": "수정안"},
            "status": "passed",
            "checks": [],
            "ai_cost": "0",
        }

    def check_manual(
        self, details: dict[str, object], payload: dict[str, object]
    ) -> dict[str, object]:
        return {
            "payload": payload,
            "status": "failed",
            "checks": [{"issues": ["오류"]}],
            "ai_cost": "0",
        }


def test_admin_me(client: tuple[TestClient, ec.EllipticCurvePrivateKey]) -> None:
    tc, key = client
    repo = FakeReports()
    app.dependency_overrides[get_report_repository] = lambda: repo
    assert tc.get("/admin/me").status_code == 401
    headers = {"Authorization": f"Bearer {token(key)}"}
    assert tc.get("/admin/me", headers=headers).status_code == 403
    repo.admin = True
    assert tc.get("/admin/me", headers=headers).json() == {"admin": True}


def test_my_role(client: tuple[TestClient, ec.EllipticCurvePrivateKey]) -> None:
    tc, key = client
    repo = FakeReports()
    app.dependency_overrides[get_report_repository] = lambda: repo
    assert tc.get("/me/role").status_code == 401
    headers = {"Authorization": f"Bearer {token(key)}"}
    student = tc.get("/me/role", headers=headers)
    assert student.status_code == 200
    assert student.json() == {"admin": False}
    # The role answer never opens the admin APIs to a student.
    assert tc.get("/admin/me", headers=headers).status_code == 403
    assert tc.get("/admin/reports", headers=headers).status_code == 403
    repo.admin = True
    assert tc.get("/me/role", headers=headers).json() == {"admin": True}


def test_admin_workflow(client: tuple[TestClient, ec.EllipticCurvePrivateKey]) -> None:
    tc, key = client
    repo = FakeReports()
    repo.admin = True
    app.dependency_overrides[get_report_repository] = lambda: repo
    app.dependency_overrides[get_revision_engine] = lambda: FakeRevisionEngine()
    headers = {"Authorization": f"Bearer {token(key)}"}
    qid = repo.question_id
    assert (
        tc.get("/admin/reports?status=received", headers=headers).json()[0][
            "report_count"
        ]
        == 1
    )
    assert tc.get(f"/admin/questions/{qid}", headers=headers).status_code == 200
    assert tc.get(f"/admin/questions/{uuid4()}", headers=headers).status_code == 404
    ai = tc.post(f"/admin/questions/{qid}/revisions/ai", headers=headers)
    assert ai.status_code == 201 and ai.json()["status"] == "passed"
    manual = tc.post(
        f"/admin/questions/{qid}/revisions",
        headers=headers,
        json={"payload": {"body": "수정"}},
    )
    assert manual.status_code == 201 and manual.json()["status"] == "failed"
    assert (
        tc.post(f"/admin/revisions/{repo.rev_id}/approve", headers=headers).status_code
        == 409
    )
    repo.rev_status = "passed"
    approved = tc.post(f"/admin/revisions/{repo.rev_id}/approve", headers=headers)
    assert approved.json() == {
        "replacement_question_id": str(repo.replacement),
        "export_needed": True,
    }
    assert ("replace", repo.rev_id, USER_ID) in repo.events
    assert (
        tc.post(f"/admin/questions/{qid}/in-review", headers=headers).json()["updated"]
        == 1
    )
    assert (
        tc.post(
            f"/admin/questions/{qid}/no-issue", headers=headers, json={"note": "정상"}
        ).json()["updated"]
        == 1
    )
    assert ("update", qid, "in_review", None) in repo.events
    assert ("update", qid, "no_issue", "정상") in repo.events


def test_repository_enriches_admin_responses_without_leaking_answers_in_list() -> None:
    from types import SimpleNamespace
    from typing import cast
    from unittest.mock import MagicMock

    from supabase import Client

    from app.question_reports import SupabaseReports

    qid = str(uuid4())
    rows: dict[str, list[dict[str, object]]] = {
        "question_reports": [
            {"question_id": qid, "status": "received", "created_at": "2026-01-01"}
        ],
        "questions": [
            {
                "id": qid,
                "assessment_item_id": "a",
                "body": "가" * 90,
                "explanation": "관리자만",
            }
        ],
        "assessment_items": [
            {
                "id": "a",
                "level": "정의 이해",
                "concepts": {"name": "문자", "standard_code": "9수02-03"},
            }
        ],
        "display_unit_standards": [
            {"display_units": {"grade": "중1", "number": 3, "name": "문자의 사용과 식"}}
        ],
        "question_choices": [],
        "rubric_elements": [],
        "question_revisions": [],
    }
    client = MagicMock()

    def table(name: str) -> MagicMock:
        query = MagicMock()
        query.select.return_value = query
        query.eq.return_value = query
        query.order.return_value = query
        query.range.return_value = query
        query.execute.return_value = SimpleNamespace(data=rows[name])
        return query

    client.table.side_effect = table
    repo = SupabaseReports(cast(Client, client))
    result = repo.grouped_reports(None)[0]
    assert result["unit"] == {"grade": "중1", "number": 3, "name": "문자의 사용과 식"}
    assert result["assessment_item"] == {"id": "a", "name": "문자 · 정의 이해"}
    assert result["body_summary"] == "가" * 80
    assert "explanation" not in result
    detail = repo.question_details(UUID(qid))
    assert detail is not None
    assert detail["unit"] == result["unit"]
    assert detail["assessment_item"] == result["assessment_item"]
    assert cast(dict[str, object], detail["question"])["explanation"] == "관리자만"


def test_own_reports_do_not_include_other_students(
    client: tuple[TestClient, ec.EllipticCurvePrivateKey],
) -> None:
    tc, key = client
    repo = FakeReports()
    repo.listed.append((uuid4(), {"id": "someone-else", "kind": "text"}))
    app.dependency_overrides[get_report_repository] = lambda: repo
    headers = {"Authorization": f"Bearer {token(key)}"}
    assert tc.get("/question-reports", headers=headers).json() == []
    payload = {"diagnosis_item_id": 1, "kind": "text", "description": ""}
    assert (
        tc.post("/question-reports", json=payload, headers=headers).status_code == 201
    )
    rows = tc.get("/question-reports", headers=headers).json()
    assert len(rows) == 1 and rows[0]["id"] != "someone-else"


def test_body_excerpt_never_cuts_math() -> None:
    from app.question_reports import body_excerpt

    assert body_excerpt("짧은 $x$ 문제") == "짧은 $x$ 문제"
    assert body_excerpt("줄\n바꿈   공백") == "줄 바꿈 공백"
    long_text = "가" * 100
    assert body_excerpt(long_text) == "가" * 80 + "…"
    # The formula that would cross 80 characters is left out whole.
    math = "가" * 70 + " $2^3\\times 3^2\\times 5$와 나머지"
    cut = body_excerpt(math)
    assert cut == "가" * 70 + "…"
    assert cut.count("$") % 2 == 0
    # A formula at the very start is kept whole.
    first = "$" + "x+" * 50 + "1$ 뒤 글"
    assert body_excerpt(first) == "$" + "x+" * 50 + "1$…"
    # Text after a closed formula is cut as text.
    after = "$x$" + "나" * 100
    assert body_excerpt(after) == "$x$" + "나" * 77 + "…"
    for sample in (math, first, after, "$a$ " * 40):
        assert body_excerpt(sample).count("$") % 2 == 0
    # Unpaired "$" is plain text.
    assert body_excerpt("$" + "다" * 100) == "$" + "다" * 79 + "…"


def test_repository_student_list_has_link_and_excerpt_but_no_answers() -> None:
    from types import SimpleNamespace
    from typing import cast
    from unittest.mock import MagicMock

    from supabase import Client

    from app.question_reports import SupabaseReports

    qid = str(uuid4())
    did = str(uuid4())
    secret = "정답은 ②번이고 해설은 비밀"
    report_rows = [
        {
            "id": "r1",
            "kind": "text",
            "description": "글이 이상해요",
            "status": "received",
            "created_at": "2026-12-31T07:40:00+00:00",
            "resolved_at": None,
            "question_id": qid,
            "resolution_note": "관리자 메모",
            "diagnosis_items": {
                "id": 7,
                "stage": 1,
                "position": 3,
                "diagnoses": {
                    "id": did,
                    "status": "completed",
                    "stage1_submitted_at": "2026-12-31T07:00:00+00:00",
                    "started_at": "2026-12-31T06:00:00+00:00",
                    "display_units": {"grade": "중1", "number": 3, "name": "식"},
                },
            },
        },
        {
            "id": "r3",
            "kind": "text",
            "description": "",
            "status": "received",
            "created_at": "2026-12-31T07:30:00+00:00",
            "resolved_at": None,
            "question_id": qid,
            "diagnosis_items": {
                "id": 9,
                "stage": 1,
                "position": 2,
                "diagnoses": {
                    "id": did,
                    "status": "aborted",
                    "stage1_submitted_at": None,
                    "started_at": "2026-12-31T06:00:00+00:00",
                    "display_units": {"grade": "중1", "number": 3, "name": "식"},
                },
            },
        },
        {
            "id": "r2",
            "kind": "other",
            "description": "",
            "status": "fixed",
            "created_at": "2026-12-30T07:40:00+00:00",
            "resolved_at": "2026-12-31T01:00:00+00:00",
            "question_id": qid,
            "diagnosis_items": None,
        },
    ]
    question_rows = [
        {
            "id": qid,
            "body": "다음 식 $x+1$의 값은?",
            "explanation": secret,
            "model_answer": secret,
        }
    ]
    calls: dict[str, MagicMock] = {}

    def table(name: str) -> MagicMock:
        query = MagicMock()
        for method in ("select", "eq", "order", "range", "in_"):
            getattr(query, method).return_value = query
        data = report_rows if name == "question_reports" else question_rows
        query.execute.return_value = SimpleNamespace(data=data)
        calls[name] = query
        return query

    client = MagicMock()
    client.table.side_effect = table
    repo = SupabaseReports(cast(Client, client))
    rows = repo.list_own(USER_ID)
    calls["question_reports"].eq.assert_called_once_with("user_id", str(USER_ID))
    selected = calls["question_reports"].select.call_args.args[0]
    assert "resolution_note" not in selected
    assert calls["questions"].select.call_args.args[0] == "id,body"
    first, stopped, gone = rows
    # Stopped before stage 1 was sent: no result to open (re-critique F1).
    assert stopped["diagnosis"] == {
        "id": did,
        "status": "aborted",
        "finished": False,
        "started_at": "2026-12-31T06:00:00+00:00",
    }
    assert first["body_excerpt"] == "다음 식 $x+1$의 값은?"
    assert first["diagnosis_item_id"] == 7
    assert first["diagnosis"] == {
        "id": did,
        "status": "completed",
        "finished": True,
        "started_at": "2026-12-31T06:00:00+00:00",
    }
    assert (first["stage"], first["position"]) == (1, 3)
    assert first["unit"] == {"grade": "중1", "number": 3, "name": "식"}
    # A deleted diagnosis: no link, but the report and its words stay.
    assert gone["diagnosis"] is None and gone["diagnosis_item_id"] is None
    assert gone["unit"] is None and gone["stage"] is None
    text = repr(rows)
    assert secret not in text and "관리자 메모" not in text
    assert "resolution_note" not in first


def test_body_excerpt_never_cuts_inside_quotes() -> None:
    from app.question_reports import body_excerpt

    # Re-critique F14: a quoted span that would cross 80 characters is left
    # out whole, like a formula.
    for left, right in (("“", "”"), ("‘", "’"), ('"', '"')):
        text = "가" * 70 + f" {left}빨간 리본이 4배{right}라는 말"
        cut = body_excerpt(text)
        assert cut == "가" * 70 + "…"
        assert cut.count(left) == cut.count(right) or left == right
    # A quote that fits is kept, and the text after it is cut as text.
    fits = "“짧은 말”" + "나" * 100
    assert body_excerpt(fits) == "“짧은 말”" + "나" * 74 + "…"
    # A formula inside quotes stays whole with them.
    inner = "다" * 70 + " “$x+1$ 은 식”이다"
    assert body_excerpt(inner) == "다" * 70 + "…"
    # An opening quote without its pair is plain text.
    lone = "“" + "라" * 100
    assert body_excerpt(lone) == "“" + "라" * 79 + "…"
    # Straight quotes: every excerpt keeps an even number.
    for sample in ('"a" ' * 40, "마" * 78 + ' "끝까지"'):
        assert body_excerpt(sample).count('"') % 2 == 0


def test_repository_duplicate_report_carries_own_open_report() -> None:
    from types import SimpleNamespace
    from typing import cast
    from unittest.mock import MagicMock

    import pytest
    from postgrest.exceptions import APIError
    from supabase import Client

    from app.question_reports import SupabaseReports

    qid = uuid4()
    query = MagicMock()
    for method in ("select", "eq", "in_", "limit", "insert"):
        getattr(query, method).return_value = query
    query.execute.side_effect = [
        APIError({"code": "23505", "message": "duplicate"}),
        SimpleNamespace(
            data=[{"status": "received", "created_at": "2026-12-31T07:40:00+00:00"}]
        ),
    ]
    client = MagicMock()
    client.table.return_value = query
    repo = SupabaseReports(cast(Client, client))
    with pytest.raises(DuplicateReport) as caught:
        repo.create(USER_ID, 1, qid, "text", "")
    assert caught.value.open_report == {
        "status": "received",
        "created_at": "2026-12-31T07:40:00+00:00",
    }
    # Only the caller's own open report on that question is read.
    query.eq.assert_any_call("user_id", str(USER_ID))
    query.eq.assert_any_call("question_id", str(qid))
    query.in_.assert_called_with("status", ["received", "in_review"])
