"""The report on anonymous "Help improve Brownie" events: counts only, small cells hidden."""

from __future__ import annotations

import json
from datetime import date

import pytest
from sqlalchemy.orm import Session

from app.db.models import ImproveEventRow
from app.metrics import __main__ as cli
from app.metrics.improve import (
    DEFAULT_FLOOR,
    Event,
    improve_report,
    render_table,
    summarise,
)

D = date(2026, 12, 14)  # a Monday, ISO week 2026-W51


def ev(
    n: int = 1,
    *,
    day: date = D,
    family: str = "equation",
    helped: bool = False,
    correct: bool = True,
    gap: str | None = None,
) -> list[Event]:
    return [Event(day, family, helped, correct, gap) for _ in range(n)]


def test_nothing_is_shown_until_enough_lessons_exist() -> None:
    report = summarise(ev(DEFAULT_FLOOR - 1))
    assert report["lessons"] == f"n<{DEFAULT_FLOOR}"
    assert "withheld" in report
    assert "by_kind_of_problem" not in report and "mistakes_seen" not in report


def test_an_empty_table_is_withheld_not_zero_rates() -> None:
    report = summarise([])
    assert report["lessons"] == f"n<{DEFAULT_FLOOR}"
    assert "needed_help" not in report


def test_counts_and_shares() -> None:
    events = ev(4, helped=True, correct=False) + ev(6, helped=False, correct=True)
    report = summarise(events)
    assert report["lessons"] == 10
    assert report["needed_help"] == {"count": 4, "share": 0.4}
    assert report["got_it_on_their_own"] == {"count": 6, "share": 0.6}
    assert report["by_kind_of_problem"]["equation"] == {
        "lessons": 10,
        "needed_help_share": 0.4,
        "got_it_on_their_own_share": 0.6,
    }
    assert report["by_week"] == {"2026-W51": 10}


def test_a_lesson_can_be_neither_helped_nor_correct() -> None:
    report = summarise(ev(5, helped=False, correct=False))
    assert report["needed_help"]["count"] == 0
    assert report["got_it_on_their_own"]["count"] == 0


def test_a_small_family_is_hidden_but_still_counted_in_the_total() -> None:
    report = summarise(ev(8) + ev(2, family="quadratic"))
    assert report["lessons"] == 10
    assert report["by_kind_of_problem"]["quadratic"] == {"lessons": f"n<{DEFAULT_FLOOR}"}
    assert report["by_kind_of_problem"]["equation"]["lessons"] == 8


def test_a_small_week_is_hidden() -> None:
    later = date(2026, 12, 21)
    report = summarise(ev(7) + ev(2, day=later))
    assert report["by_week"] == {"2026-W51": 7, "2026-W52": f"n<{DEFAULT_FLOOR}"}


def test_rare_mistakes_are_pooled_and_the_pool_cannot_be_subtracted_back_out() -> None:
    # two rare mistakes of 2 and 1 pool to 3, which is under the floor, so the pool is hidden too
    events = ev(6, gap="sign-slip") + ev(2, gap="halved-one-side") + ev(1, gap="no-inverse")
    report = summarise(events)
    assert report["mistakes_seen"]["sign-slip"] == 6
    assert "halved-one-side" not in report["mistakes_seen"]
    assert "no-inverse" not in report["mistakes_seen"]
    assert report["mistakes_seen"]["other mistakes"] == f"n<{DEFAULT_FLOOR}"


def test_the_pool_is_shown_once_it_is_large_enough() -> None:
    events = ev(5, gap="sign-slip") + ev(3, gap="a") + ev(3, gap="b")
    report = summarise(events)
    assert report["mistakes_seen"]["other mistakes"] == 6


def test_a_custom_floor_applies_everywhere() -> None:
    report = summarise(ev(2), floor=2)
    assert report["lessons"] == 2
    assert report["by_kind_of_problem"]["equation"]["lessons"] == 2


def test_the_report_says_what_it_cannot_know() -> None:
    text = " ".join(summarise(ev(5))["not_measured"])
    assert "different people" in text and "came back" in text


def test_no_identifier_can_appear_in_the_report() -> None:
    blob = json.dumps(summarise(ev(10, gap="sign-slip")))
    for word in ("student", "device", "session", "user", "email", "time"):
        assert word not in blob.replace("not_measured", "")


def _add(db: Session, n: int, day: date = D, **kw: object) -> None:
    for _ in range(n):
        db.add(
            ImproveEventRow(
                day=day,
                family=str(kw.get("family", "equation")),
                helped=bool(kw.get("helped", False)),
                correct=bool(kw.get("correct", True)),
                gap=kw.get("gap"),  # type: ignore[arg-type]
            )
        )
    db.commit()


def test_it_reads_the_table_and_filters_by_day(db: Session) -> None:
    _add(db, 6, day=date(2026, 12, 14))
    _add(db, 7, day=date(2026, 12, 21), helped=True, correct=False)
    everything = improve_report(db)
    assert everything["lessons"] == 13
    assert everything["window"] == {"since": None, "until": None}
    late = improve_report(db, since=date(2026, 12, 20))
    assert late["lessons"] == 7
    assert late["needed_help"]["count"] == 7
    early = improve_report(db, until=date(2026, 12, 15))
    assert early["lessons"] == 6
    assert early["window"] == {"since": None, "until": "2026-12-15"}


def test_the_table_view_reads_clearly() -> None:
    text = render_table(
        {**summarise(ev(6, helped=True, correct=False, gap="sign-slip")), "window": {}}
    )
    assert "Lessons: 6" in text
    assert "Needed help: 6 (100.0%)" in text
    assert "equation: 6 lessons" in text
    assert "sign-slip: 6" in text
    assert "Not measured:" in text


def test_the_table_view_of_a_withheld_report_shows_no_rates() -> None:
    text = render_table({**summarise(ev(2)), "window": {}})
    assert "n<5" in text and "Needed help" not in text


def test_the_command_line_prints_the_report(
    db: Session, capsys: pytest.CaptureFixture[str], monkeypatch: pytest.MonkeyPatch
) -> None:
    _add(db, 6)
    monkeypatch.setattr(cli, "session_factory", lambda: lambda: _Ctx(db))
    assert cli.main(["improve", "--json"]) == 0
    assert json.loads(capsys.readouterr().out)["lessons"] == 6
    assert cli.main(["improve"]) == 0
    assert "Lessons: 6" in capsys.readouterr().out


def test_the_command_line_rejects_bad_options(capsys: pytest.CaptureFixture[str]) -> None:
    assert cli.main(["improve", "--floor", "0"]) == 2
    assert cli.main(["improve", "--since", "2026-12-20", "--until", "2026-12-01"]) == 2


class _Ctx:
    """Lets the command line run on the test session without closing it."""

    def __init__(self, db: Session) -> None:
        self.db = db

    def __enter__(self) -> Session:
        return self.db

    def __exit__(self, *exc: object) -> None:
        return None
