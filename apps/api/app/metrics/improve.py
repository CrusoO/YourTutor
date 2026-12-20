"""What "Help improve Brownie" has collected: counts only, from rows that hold no identity.

Each row is one finished lesson from an adult who chose to send it: the day, the kind of problem,
whether help was used, whether the answer was right on their own, and an optional mistake id. There
is no learner, device, class or session in the data, so nothing here can say who did what, or follow
one person from one day to the next. That is deliberate (see app/improve/service.py).

Small counts are hidden anyway: any cell backed by fewer than `floor` lessons is shown as
`n<floor`, and the whole report is withheld until at least `floor` lessons exist. The mistakes below
the floor are added together into one "other mistakes" line, and that line is itself hidden if it is
still under the floor, so a hidden cell cannot be worked out by subtraction.

Definitions
- Lesson: one row. "Needed help": `helped` is true (a hint rung or the worked answer was used).
- "Got it on their own": `correct` is true, which the app only sets for a lesson with no help and no
  wrong turn. A lesson can be neither (a wrong turn with no help asked for).
- Rates are shares of lessons, rounded to 3 places, and are None when there are no lessons.
- Weeks are ISO weeks of the row's day, written "YYYY-Www".

Not measured: how many different people there were, whether anyone came back, whether anyone did
an assigned set, and anything about the check with new numbers. None of that is in the data.
"""

from __future__ import annotations

from collections import Counter
from collections.abc import Iterable, Sequence
from dataclasses import dataclass
from datetime import date
from typing import Any

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.db.models import ImproveEventRow

DEFAULT_FLOOR = 5
NOT_MEASURED = (
    "how many different people took part",
    "whether anyone came back on a later day",
    "whether a set a teacher shared was done",
    "the result of the check with new numbers",
)


@dataclass(frozen=True)
class Event:
    day: date
    family: str
    helped: bool
    correct: bool
    gap: str | None


def _hidden(floor: int) -> str:
    return f"n<{floor}"


def _share(part: int, whole: int) -> float | None:
    return round(part / whole, 3) if whole else None


def _cell(count: int, floor: int) -> int | str:
    return count if count >= floor else _hidden(floor)


def _week(day: date) -> str:
    year, week, _ = day.isocalendar()
    return f"{year}-W{week:02d}"


def summarise(events: Iterable[Event], floor: int = DEFAULT_FLOOR) -> dict[str, Any]:
    """The report for a list of events. Pure: no database, no clock."""
    rows = list(events)
    total = len(rows)
    report: dict[str, Any] = {"floor": floor, "not_measured": list(NOT_MEASURED)}
    if total < floor:
        report["lessons"] = _hidden(floor)
        report["withheld"] = f"fewer than {floor} lessons so far; nothing is shown yet"
        return report

    helped = sum(1 for e in rows if e.helped)
    correct = sum(1 for e in rows if e.correct)
    report["lessons"] = total
    report["needed_help"] = {"count": helped, "share": _share(helped, total)}
    report["got_it_on_their_own"] = {"count": correct, "share": _share(correct, total)}

    by_family: dict[str, list[Event]] = {}
    for e in rows:
        by_family.setdefault(e.family, []).append(e)
    families: dict[str, Any] = {}
    for name in sorted(by_family):
        group = by_family[name]
        if len(group) < floor:
            families[name] = {"lessons": _hidden(floor)}
            continue
        h = sum(1 for e in group if e.helped)
        c = sum(1 for e in group if e.correct)
        families[name] = {
            "lessons": len(group),
            "needed_help_share": _share(h, len(group)),
            "got_it_on_their_own_share": _share(c, len(group)),
        }
    report["by_kind_of_problem"] = families

    weeks = Counter(_week(e.day) for e in rows)
    report["by_week"] = {w: _cell(weeks[w], floor) for w in sorted(weeks)}

    gaps = Counter(e.gap for e in rows if e.gap)
    shown = {g: n for g, n in gaps.items() if n >= floor}
    other = sum(n for g, n in gaps.items() if n < floor)
    mistakes: dict[str, Any] = {g: shown[g] for g in sorted(shown, key=lambda k: (-shown[k], k))}
    if other:
        mistakes["other mistakes"] = _cell(other, floor)
    report["mistakes_seen"] = mistakes
    return report


def improve_report(
    db: Session,
    since: date | None = None,
    until: date | None = None,
    floor: int = DEFAULT_FLOOR,
) -> dict[str, Any]:
    """Read the rows (optionally only days in [since, until]) and summarise them."""
    stmt = select(ImproveEventRow)
    if since is not None:
        stmt = stmt.where(ImproveEventRow.day >= since)
    if until is not None:
        stmt = stmt.where(ImproveEventRow.day <= until)
    rows: Sequence[ImproveEventRow] = db.scalars(stmt).all()
    events = [Event(r.day, r.family, r.helped, r.correct, r.gap) for r in rows]
    report = summarise(events, floor)
    report["window"] = {
        "since": since.isoformat() if since else None,
        "until": until.isoformat() if until else None,
    }
    return report


def render_table(report: dict[str, Any]) -> str:
    """The same report as plain text for a person at a terminal."""
    lines = ["Help improve Brownie: what adults chose to send (counts only, no identities)"]
    window = report.get("window") or {}
    if window.get("since") or window.get("until"):
        lines.append(f"Days: {window.get('since') or 'start'} to {window.get('until') or 'now'}")
    lines.append(f"Lessons: {report['lessons']}")
    if "withheld" in report:
        lines.append(f"({report['withheld']})")
    else:

        def pct(block: dict[str, Any]) -> str:
            share = block["share"]
            return "n/a" if share is None else f"{block['count']} ({share * 100:.1f}%)"

        lines.append(f"Needed help: {pct(report['needed_help'])}")
        lines.append(f"Got it on their own: {pct(report['got_it_on_their_own'])}")
        lines.append("By kind of problem:")
        for name, row in report["by_kind_of_problem"].items():
            if isinstance(row["lessons"], str):
                lines.append(f"  {name}: {row['lessons']}")
                continue
            h = row["needed_help_share"] * 100
            c = row["got_it_on_their_own_share"] * 100
            lines.append(
                f"  {name}: {row['lessons']} lessons, help {h:.1f}%, on their own {c:.1f}%"
            )
        lines.append("By week:")
        lines.extend(f"  {week}: {count}" for week, count in report["by_week"].items())
        lines.append("Mistakes seen:")
        if report["mistakes_seen"]:
            lines.extend(f"  {gap}: {count}" for gap, count in report["mistakes_seen"].items())
        else:
            lines.append("  none above the floor")
    lines.append("Not measured: " + "; ".join(report["not_measured"]))
    return "\n".join(lines)
