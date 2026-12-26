"""Review round 2, finding 5: the free-text `language` field is never stored."""

from __future__ import annotations

from typing import Any

import pytest
from pydantic import ValidationError

from app.explain import usage
from app.explain.router import AnswerIn, ChatIn, ExplainIn

TEXT = "my name is Asha and I live at 12 Park Road"


class _Db:
    def __init__(self) -> None:
        self.rows: list[Any] = []

    def add(self, row: Any) -> None:
        self.rows.append(row)


@pytest.mark.parametrize(
    "language",
    [TEXT, pytest.param("x" * 5000, id="long"), "", "EN", "en-IN"],
)
def test_unknown_language_is_not_stored(language: str) -> None:
    db = _Db()
    with usage.recording(db, "explain.answer", language, "answer/v2"):  # type: ignore[arg-type]
        usage.note("m", 1, 1, "end_turn")
    assert [row.language for row in db.rows] == ["en"]


def test_a_known_language_is_kept() -> None:
    db = _Db()
    with usage.recording(db, "explain.answer", "hi", "answer/v2"):  # type: ignore[arg-type]
        usage.note("m", 1, 1, "end_turn")
    assert db.rows[0].language == "hi"


@pytest.mark.parametrize("model", [AnswerIn, ExplainIn, ChatIn])
def test_the_request_bounds_the_language_length(model: Any) -> None:
    with pytest.raises(ValidationError):
        model(prompt="hi", language="x" * 100_000)
    assert model(prompt="hi", language="hi").language == "hi"
