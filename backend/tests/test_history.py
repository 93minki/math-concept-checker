from datetime import UTC, datetime, timedelta
from unittest.mock import MagicMock, call
from uuid import UUID, uuid4

from cryptography.hazmat.primitives.asymmetric import ec
from fastapi.testclient import TestClient
from test_auth import USER_ID, FakeProfiles, token
from test_diagnoses import FakeDiagnoses

from app.diagnoses.history import no_result, shown_at, unit_summaries
from app.diagnoses.repository import SupabaseDiagnoses, get_diagnoses
from app.diagnoses.schemas import (
    HistoryCursor,
    HistoryItem,
    HistoryRecord,
    HistoryUnit,
)
from app.main import app
from app.profiles import get_profiles

pytest_plugins = ["test_auth"]


class HistoryRepo(FakeDiagnoses):
    def __init__(self) -> None:
        super().__init__()
        self.history_rows: list[tuple[UUID, HistoryItem]] = []

    def list_diagnoses(
        self,
        user_id: UUID,
        limit: int,
        before: HistoryCursor | None,
        unit_id: int | None = None,
        with_result: bool = False,
    ) -> list[HistoryItem]:
        self.events.append("list")
        rows = [item for owner, item in self.history_rows if owner == user_id]
        if unit_id is not None:
            rows = [r for r in rows if r.unit.id == unit_id]
        if with_result:
            rows = [r for r in rows if not no_result(r)]
        if before:
            rows = [
                r for r in rows if (r.started_at, r.id) < (before.started_at, before.id)
            ]
        return sorted(rows, key=lambda r: (r.started_at, r.id), reverse=True)[:limit]

    def all_history(self, user_id: UUID) -> list[HistoryItem]:
        self.events.append("all")
        return [item for owner, item in self.history_rows if owner == user_id]


def test_history_api(client: tuple[TestClient, ec.EllipticCurvePrivateKey]) -> None:
    tc, key = client
    profiles = FakeProfiles()
    repo = HistoryRepo()
    app.dependency_overrides[get_profiles] = lambda: profiles
    app.dependency_overrides[get_diagnoses] = lambda: repo
    headers = {"Authorization": f"Bearer {token(key)}"}
    assert tc.get("/diagnoses").status_code == 401
    assert tc.get("/diagnoses", headers=headers).status_code == 403
    profiles.complete_signup(USER_ID)
    assert tc.get("/diagnoses", headers=headers).json() == {
        "items": [],
        "next_before": None,
    }
    now = datetime.now(UTC)
    unit = HistoryUnit(id=1, grade="중1", number=3, name="단원", publisher="출판사")
    for i in range(25):
        repo.history_rows.append(
            (
                USER_ID,
                HistoryItem(
                    id=uuid4(),
                    status="completed",
                    abort_reason=None,
                    started_at=now - timedelta(seconds=i // 4),
                    stage1_submitted_at=now if i % 2 else None,
                    completed_at=now,
                    aborted_at=None,
                    unit=unit,
                ),
            )
        )
    other = repo.history_rows[0][1].model_copy(update={"id": uuid4()})
    repo.history_rows.append((uuid4(), other))
    repo.events.clear()
    first = tc.get("/diagnoses", headers=headers).json()
    assert repo.events == ["expire", "list"]
    assert len(first["items"]) == 20
    assert set(first["items"][0]) == {
        "id",
        "status",
        "abort_reason",
        "started_at",
        "stage1_submitted_at",
        "completed_at",
        "aborted_at",
        "unit_stage",
        "unit",
    }
    assert set(first["items"][0]["unit"]) == {
        "id",
        "grade",
        "number",
        "name",
        "publisher",
    }
    returned = {row["id"]: row for row in first["items"]}
    for owner, item in repo.history_rows:
        if owner == USER_ID and str(item.id) in returned:
            value = returned[str(item.id)]["stage1_submitted_at"]
            assert (
                datetime.fromisoformat(value) if value else None
            ) == item.stage1_submitted_at
    assert any(row["stage1_submitted_at"] is None for row in first["items"])
    assert any(row["stage1_submitted_at"] is not None for row in first["items"])
    for value in ("0", "51", "no"):
        assert (
            tc.get("/diagnoses", headers=headers, params={"limit": value}).status_code
            == 422
        )
    for value in ("bad", "e30=", "", "!!!!"):
        assert (
            tc.get("/diagnoses", headers=headers, params={"before": value}).status_code
            == 422
        )
    expected = [
        str(item.id)
        for owner, item in sorted(
            repo.history_rows,
            key=lambda pair: (pair[1].started_at, pair[1].id),
            reverse=True,
        )
        if owner == USER_ID
    ]
    found: list[str] = []
    params: dict[str, str | int] = {"limit": 2}
    while True:
        response = tc.get("/diagnoses", headers=headers, params=params)
        assert response.status_code == 200
        page = response.json()
        found.extend(item["id"] for item in page["items"])
        if page["next_before"] is None:
            break
        params["before"] = page["next_before"]
    assert found == expected
    assert str(other.id) not in found


def test_history_query_filters_user_and_cursor() -> None:
    client = MagicMock()
    query = client.table.return_value.select.return_value.eq.return_value
    query.or_.return_value = query
    query.order.return_value = query
    query.limit.return_value = query
    query.execute.return_value.data = []
    user = uuid4()
    cursor = HistoryCursor(started_at=datetime.now(UTC), id=uuid4())
    assert SupabaseDiagnoses(client).list_diagnoses(user, 3, cursor) == []
    client.table.return_value.select.assert_called_once_with(
        "id,status,abort_reason,started_at,stage1_submitted_at,completed_at,aborted_at,"
        "unit:display_units(id,grade,number,name,publisher),reports(unit_stage)"
    )
    client.table.return_value.select.return_value.eq.assert_called_once_with(
        "user_id", str(user)
    )
    query.or_.assert_called_once_with(
        f"started_at.lt.{cursor.started_at.isoformat()},and(started_at.eq.{cursor.started_at.isoformat()},id.lt.{cursor.id})"
    )
    assert query.order.call_count == 2
    query.limit.assert_called_once_with(3)


def test_latest_results_query_limits_to_user_completed_and_embeds_report() -> None:
    client = MagicMock()
    selected = client.table.return_value.select.return_value
    selected.eq.return_value = selected
    selected.order.return_value = selected
    selected.range.return_value = selected
    selected.execute.return_value.data = []
    user = uuid4()
    assert SupabaseDiagnoses(client).latest_results(user) == {}
    client.table.assert_called_once_with("diagnoses")
    client.table.return_value.select.assert_called_once_with(
        "id,display_unit_id,completed_at,reports(unit_stage)"
    )
    assert selected.eq.call_args_list == [
        call("user_id", str(user)),
        call("status", "completed"),
    ]


def test_latest_results_handles_embedded_report_lists() -> None:
    client = MagicMock()
    query = client.table.return_value.select.return_value
    query.eq.return_value = query
    query.order.return_value = query
    query.range.return_value = query
    first, second = uuid4(), uuid4()
    query.execute.return_value.data = [
        {
            "id": str(first),
            "display_unit_id": 3,
            "completed_at": "2026-11-10T14:12:29.556171+00:00",
            "reports": [{"unit_stage": "아직 이해 못 함"}, {"unit_stage": "깊이 이해"}],
        },
        {
            "id": str(second),
            "display_unit_id": 4,
            "completed_at": "2026-11-10T14:12:29.556171+00:00",
            "reports": [],
        },
    ]
    result = SupabaseDiagnoses(client).latest_results(uuid4())
    assert result[3].diagnosis_id == first
    assert result[3].unit_stage == "아직 이해 못 함"
    assert result[4].diagnosis_id == second
    assert result[4].unit_stage is None


def _item(
    unit: HistoryUnit,
    started: datetime,
    status: str = "completed",
    stage1: bool = True,
    abort_reason: str | None = None,
    unit_stage: str | None = None,
) -> HistoryItem:
    return HistoryItem.model_validate(
        {
            "id": uuid4(),
            "status": status,
            "abort_reason": abort_reason,
            "started_at": started,
            "stage1_submitted_at": started + timedelta(minutes=5) if stage1 else None,
            "completed_at": started + timedelta(minutes=9)
            if status == "completed"
            else None,
            "aborted_at": started + timedelta(minutes=7)
            if status == "aborted"
            else None,
            "unit_stage": unit_stage,
            "unit": unit,
        }
    )


UNIT_A = HistoryUnit(
    id=3, grade="중1", number=3, name="문자의 사용과 식", publisher="동아출판"
)
UNIT_B = HistoryUnit(
    id=4, grade="중1", number=4, name="좌표평면과 그래프", publisher="동아출판"
)
UNIT_C = HistoryUnit(
    id=13, grade="중2", number=5, name="결과 없는 단원", publisher="동아출판"
)


def _signed_in(
    client: tuple[TestClient, ec.EllipticCurvePrivateKey],
) -> tuple[TestClient, dict[str, str], HistoryRepo, FakeProfiles]:
    tc, key = client
    profiles = FakeProfiles()
    repo = HistoryRepo()
    app.dependency_overrides[get_profiles] = lambda: profiles
    app.dependency_overrides[get_diagnoses] = lambda: repo
    return tc, {"Authorization": f"Bearer {token(key)}"}, repo, profiles


def test_history_unit_filter_pages_without_gaps_or_overlap(
    client: tuple[TestClient, ec.EllipticCurvePrivateKey],
) -> None:
    tc, headers, repo, profiles = _signed_in(client)
    profiles.complete_signup(USER_ID)
    now = datetime.now(UTC)
    for i in range(11):
        unit = UNIT_A if i % 3 else UNIT_B
        # Pairs share a start time so the ID tie-break is exercised.
        repo.history_rows.append((USER_ID, _item(unit, now - timedelta(hours=i // 2))))
    stranger = uuid4()
    repo.history_rows.append((stranger, _item(UNIT_A, now, unit_stage="깊이 이해")))
    expected = [
        str(item.id)
        for owner, item in sorted(
            repo.history_rows,
            key=lambda pair: (pair[1].started_at, pair[1].id),
            reverse=True,
        )
        if owner == USER_ID and item.unit.id == UNIT_A.id
    ]
    found: list[str] = []
    params: dict[str, str | int] = {"limit": 2, "unit_id": UNIT_A.id}
    while True:
        response = tc.get("/diagnoses", headers=headers, params=params)
        assert response.status_code == 200
        page = response.json()
        assert all(row["unit"]["id"] == UNIT_A.id for row in page["items"])
        found.extend(row["id"] for row in page["items"])
        if page["next_before"] is None:
            break
        params["before"] = page["next_before"]
    assert found == expected
    assert len(found) == len(set(found))
    for value in ("0", "-1", "x"):
        assert (
            tc.get("/diagnoses", headers=headers, params={"unit_id": value}).status_code
            == 422
        )


def test_history_units_summary(
    client: tuple[TestClient, ec.EllipticCurvePrivateKey],
) -> None:
    tc, headers, repo, profiles = _signed_in(client)
    assert tc.get("/diagnoses/units").status_code == 401
    assert tc.get("/diagnoses/units", headers=headers).status_code == 403
    profiles.complete_signup(USER_ID)
    assert tc.get("/diagnoses/units", headers=headers).json() == []
    now = datetime.now(UTC)
    h = timedelta(hours=1)
    old = _item(UNIT_A, now - 30 * h, unit_stage="아직 이해 못 함")
    restarted = _item(UNIT_A, now - 20 * h, "aborted", False, "restarted")
    expired = _item(UNIT_A, now - 10 * h, "aborted", False, "expired")
    latest = _item(UNIT_A, now - 12 * h, unit_stage="기본 이해")
    no_report = _item(UNIT_B, now - 40 * h)
    stopped = _item(UNIT_B, now - 50 * h, "aborted", True, "stopped", "깊이 이해")
    only_empty = _item(UNIT_C, now - 5 * h, "aborted", False, "restarted")
    for row in (old, restarted, expired, latest, no_report, stopped, only_empty):
        repo.history_rows.append((USER_ID, row))
    # Another student's newer results in the same units must not leak in.
    stranger = uuid4()
    repo.history_rows.append((stranger, _item(UNIT_A, now, unit_stage="깊이 이해")))
    repo.history_rows.append((stranger, _item(UNIT_B, now, unit_stage="깊이 이해")))
    repo.events.clear()
    response = tc.get("/diagnoses/units", headers=headers)
    assert response.status_code == 200
    assert repo.events == ["expire", "all"]
    body = response.json()
    # Units with a result first, by the head's shown time (A ended 12h ago,
    # B 40h ago) even though A's no-result try is newer; the unit with only
    # no-result tries (C, 5h ago) goes last (re-critique F1, F3).
    assert [card["unit"]["id"] for card in body] == [3, 4, 13]
    a, b, c = body
    assert set(a) == {
        "unit",
        "latest",
        "attempt_count",
        "no_result_count",
        "no_result_first_at",
        "no_result_last_at",
        "stage_trail",
        "latest_at",
    }
    assert a["unit"] == {
        "id": 3,
        "grade": "중1",
        "number": 3,
        "name": "문자의 사용과 식",
        "publisher": "동아출판",
    }
    # The head is the latest try with a result, not the newer no-result one.
    assert a["latest"]["id"] == str(latest.id)
    assert a["latest"]["unit_stage"] == "기본 이해"
    assert a["attempt_count"] == 2
    assert a["no_result_count"] == 2
    assert datetime.fromisoformat(a["no_result_first_at"]) == restarted.started_at
    assert datetime.fromisoformat(a["no_result_last_at"]) == expired.started_at
    assert a["stage_trail"] == ["아직 이해 못 함", "기본 이해"]
    # The head's shown time: when it ended.
    assert datetime.fromisoformat(a["latest_at"]) == latest.completed_at
    # A completed diagnosis without a report has no stage.
    assert b["latest"]["id"] == str(no_report.id)
    assert b["latest"]["unit_stage"] is None
    assert b["stage_trail"] == ["깊이 이해", None]
    assert b["no_result_count"] == 0
    assert b["no_result_first_at"] is None
    # A unit with only no-result tries shows its latest one.
    assert c["latest"]["id"] == str(only_empty.id)
    assert c["attempt_count"] == 0
    assert c["no_result_count"] == 1
    assert c["stage_trail"] == []
    assert datetime.fromisoformat(c["latest_at"]) == only_empty.started_at
    text = response.text
    for leaked in ("unit_score", "score", "misconception", "concept"):
        assert leaked not in text


def test_history_trail_keeps_the_last_three_results() -> None:
    now = datetime.now(UTC)
    stages = ["아직 이해 못 함", "기본 이해", "깊이 이해", "기본 이해"]
    items = [
        _item(UNIT_A, now - timedelta(days=4 - i), unit_stage=stage)
        for i, stage in enumerate(stages)
    ]
    items.append(_item(UNIT_A, now, "stage1", False))
    [card] = unit_summaries(items)
    assert card.latest.status == "stage1"
    assert card.attempt_count == 5
    assert card.stage_trail == stages[1:]


def test_history_record_reads_embedded_report() -> None:
    base = {
        "id": str(uuid4()),
        "status": "completed",
        "abort_reason": None,
        "started_at": "2026-12-31T02:29:00+00:00",
        "stage1_submitted_at": "2026-12-31T02:35:00+00:00",
        "completed_at": "2026-12-31T02:40:00+00:00",
        "aborted_at": None,
        "unit": UNIT_A.model_dump(),
    }
    for reports, stage in (
        ([{"unit_stage": "기본 이해"}], "기본 이해"),
        ({"unit_stage": "깊이 이해"}, "깊이 이해"),
        ([], None),
        (None, None),
        ([{"unit_stage": None}], None),
    ):
        item = HistoryRecord.model_validate({**base, "reports": reports}).item()
        assert item.unit_stage == stage
        assert "reports" not in item.model_dump()


def test_history_query_filters_unit_and_reads_every_page() -> None:
    client = MagicMock()
    first = client.table.return_value.select.return_value.eq.return_value
    first.eq.return_value = first
    first.order.return_value = first
    first.limit.return_value = first
    first.range.return_value = first
    first.execute.return_value.data = []
    user = uuid4()
    repo = SupabaseDiagnoses(client)
    assert repo.list_diagnoses(user, 3, None, 7) == []
    client.table.return_value.select.return_value.eq.assert_called_with(
        "user_id", str(user)
    )
    first.eq.assert_called_once_with("display_unit_id", 7)
    assert repo.all_history(user) == []
    first.range.assert_called_once_with(0, 499)
    assert client.table.return_value.select.call_args_list[-1] == call(
        "id,status,abort_reason,started_at,stage1_submitted_at,completed_at,aborted_at,"
        "unit:display_units(id,grade,number,name,publisher),reports(unit_stage)"
    )


def test_history_shown_time_and_order() -> None:
    """A stopped stage 2 shows when it ended; an in-progress try when it
    started. The cards' order follows those times (re-critique F3)."""
    now = datetime.now(UTC)
    stopped = _item(UNIT_A, now - timedelta(days=3), "aborted", True, "stopped")
    running = _item(UNIT_B, now - timedelta(days=2), "stage2")
    assert shown_at(stopped) == stopped.aborted_at
    assert shown_at(running) == running.started_at
    late = _item(UNIT_C, now - timedelta(days=4))
    late = late.model_copy(update={"completed_at": now - timedelta(hours=1)})
    cards = unit_summaries([stopped, running, late])
    assert [card.unit.id for card in cards] == [13, 4, 3]
    assert [card.latest_at for card in cards] == [
        late.completed_at,
        running.started_at,
        stopped.aborted_at,
    ]


def test_history_with_result_pages_evenly_without_gaps_or_overlap(
    client: tuple[TestClient, ec.EllipticCurvePrivateKey],
) -> None:
    """`with_result=true` leaves out the no-result tries on the server, so
    every page of one unit holds `limit` results (re-critique F8)."""
    tc, headers, repo, profiles = _signed_in(client)
    profiles.complete_signup(USER_ID)
    now = datetime.now(UTC)
    for i in range(14):
        # Every third try stopped before stage 1; pairs share a start time.
        started = now - timedelta(hours=i // 2)
        row = (
            _item(UNIT_A, started, "aborted", False, "restarted")
            if i % 3 == 0
            else _item(UNIT_A, started, unit_stage="기본 이해")
        )
        repo.history_rows.append((USER_ID, row))
    stranger = uuid4()
    for _ in range(3):
        repo.history_rows.append((stranger, _item(UNIT_A, now, unit_stage="깊이 이해")))
    expected = [
        str(item.id)
        for owner, item in sorted(
            repo.history_rows,
            key=lambda pair: (pair[1].started_at, pair[1].id),
            reverse=True,
        )
        if owner == USER_ID and not no_result(item)
    ]
    found: list[str] = []
    sizes: list[int] = []
    params: dict[str, str | int] = {
        "limit": 3,
        "unit_id": UNIT_A.id,
        "with_result": "true",
    }
    while True:
        response = tc.get("/diagnoses", headers=headers, params=params)
        assert response.status_code == 200
        page = response.json()
        assert all(
            row["status"] != "aborted" or row["stage1_submitted_at"] is not None
            for row in page["items"]
        )
        sizes.append(len(page["items"]))
        found.extend(row["id"] for row in page["items"])
        if page["next_before"] is None:
            break
        params["before"] = page["next_before"]
    assert found == expected
    assert len(found) == len(set(found))
    # Even pages: every page but the last is full.
    assert sizes[:-1] == [3] * (len(sizes) - 1)
    assert 1 <= sizes[-1] <= 3
    assert (
        tc.get(
            "/diagnoses", headers=headers, params={"with_result": "maybe"}
        ).status_code
        == 422
    )


def test_history_query_with_result_leaves_out_no_result_tries() -> None:
    client = MagicMock()
    query = client.table.return_value.select.return_value.eq.return_value
    query.eq.return_value = query
    query.order.return_value = query
    query.limit.return_value = query
    query.execute.return_value.data = []
    params = MagicMock()
    query.request.params = params
    assert SupabaseDiagnoses(client).list_diagnoses(uuid4(), 3, None, 7, True) == []
    params.add.assert_called_once_with(
        "not.and", "(status.eq.aborted,stage1_submitted_at.is.null)"
    )
