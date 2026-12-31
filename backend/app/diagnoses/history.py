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


def last_activity(item: HistoryItem) -> datetime:
    times = [
        item.started_at,
        item.stage1_submitted_at,
        item.completed_at,
        item.aborted_at,
    ]
    return max(t for t in times if t is not None)


def unit_summaries(items: list[HistoryItem]) -> list[HistoryUnitSummary]:
    """Groups one user's diagnoses by display unit, most recent activity first.

    `latest` is the unit's most recently started try that has a result or is
    in progress; a unit with only no-result tries shows its latest one.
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
                attempt_count=len(tries),
                no_result_count=len(empty),
                no_result_first_at=empty[-1].started_at if empty else None,
                no_result_last_at=empty[0].started_at if empty else None,
                stage_trail=[i.unit_stage for i in done[-TRAIL_LENGTH:]],
                last_activity_at=max(last_activity(i) for i in group),
            )
        )
    return sorted(
        summaries, key=lambda s: (s.last_activity_at, s.unit.id), reverse=True
    )
