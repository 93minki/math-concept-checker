"""Per-unit history summary for the history page (plan #58, mockup A)."""

from datetime import datetime

from app.diagnoses.schemas import HistoryItem, HistoryUnitSummary

# Finished results drawn beside "지난 시도 N개", oldest first (decorative).
TRAIL_LENGTH = 3


def no_result(item: HistoryItem) -> bool:
    """Stopped before stage 1 was submitted: nothing was graded (F-10)."""
    return item.status == "aborted" and item.stage1_submitted_at is None


def finished(item: HistoryItem) -> bool:
    return item.status == "completed" or (
        item.status == "aborted" and item.stage1_submitted_at is not None
    )


def shown_at(item: HistoryItem) -> datetime:
    """The time a history row shows (plan #58 re-critique F3): when a
    finished try ended ("… 끝냄"), else when it started ("… 시작")."""
    if item.status == "completed" and item.completed_at is not None:
        return item.completed_at
    if finished(item) and item.aborted_at is not None:
        return item.aborted_at
    return item.started_at


def unit_summaries(items: list[HistoryItem]) -> list[HistoryUnitSummary]:
    """Groups one user's diagnoses by display unit.

    `latest` is the unit's most recently started try that has a result or is
    in progress; a unit with only no-result tries shows its latest one.
    Units with a result come first, newest head time first, so the dates a
    student reads go from newest to oldest; units with only no-result tries
    follow (re-critique F1, F3).
    """
    groups: dict[int, list[HistoryItem]] = {}
    for item in sorted(items, key=lambda i: (i.started_at, i.id), reverse=True):
        groups.setdefault(item.unit.id, []).append(item)
    summaries = []
    for group in groups.values():
        tries = [i for i in group if not no_result(i)]
        empty = [i for i in group if no_result(i)]
        done = [i for i in reversed(tries) if finished(i)]
        summaries.append(
            HistoryUnitSummary(
                unit=group[0].unit,
                latest=tries[0] if tries else group[0],
                latest_at=shown_at(tries[0] if tries else group[0]),
                attempt_count=len(tries),
                no_result_count=len(empty),
                no_result_first_at=empty[-1].started_at if empty else None,
                no_result_last_at=empty[0].started_at if empty else None,
                stage_trail=[i.unit_stage for i in done[-TRAIL_LENGTH:]],
            )
        )
    return sorted(
        summaries,
        key=lambda s: (not no_result(s.latest), s.latest_at, s.unit.id),
        reverse=True,
    )
