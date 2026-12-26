"""Review round 2, finding 2: numbers the scan did not see (exponents, number words, odd digits)."""

from __future__ import annotations

from typing import Any

import pytest

from app.explain.answer_check import _canon, _numbers_in, check_spec, withhold_answer
from app.explain.answer_spec import AnswerSpec
from app.explain.text_numbers import has_stray, scrub_text


def _spec(**over: Any) -> AnswerSpec:
    base: dict[str, Any] = {"nudge": "What first?", "answer": "", "steps": [], "follow_ups": []}
    base.update(over)
    return AnswerSpec.model_validate(base)


def _found(text: str, small: bool = True) -> set[str]:
    return {_canon(n) for n in _numbers_in(text, small_words=small)}


@pytest.mark.parametrize(
    ("text", "expected"),
    [
        ("It is x^12.", "12"),
        ("It is 2^12.", "12"),
        ("It is 10^48.", "48"),
        ("It is 10^-7.", "-7"),
        ("It is x**12.", "12"),
        ("It is 10⁴⁸.", "48"),
        ("It is x¹².", "12"),
        ("It is ₄₈.", "48"),
        ("It is ④⑧.", "48"),
        ("It is Ⅳ.", "4"),
        ("It is a half.", "0.5"),
        ("It is a quarter.", "0.25"),
        ("It is a third.", "0.333333"),
        ("It is a fifth.", "0.2"),
        ("The chance is half.", "0.5"),
        ("It is a million.", "1000000"),
        ("It is a lakh.", "100000"),
        ("It is a crore.", "10000000"),
        ("It is a billion.", "1000000000"),
        ("It is ten million.", "10000000"),
        ("It is twice as large.", "2"),
        ("It is double.", "2"),
        ("It is thrice that.", "3"),
        ("It is triple.", "3"),
    ],
)
def test_unseen_numbers_are_seen(text: str, expected: str) -> None:
    assert expected in _found(text)


def test_unit_exponent_is_not_a_number() -> None:
    assert _found("The area is 4 cm^2.") == {"4"}
    assert _found("The rate is 3 s^-2.") == {"3"}
    assert _found("The area is 4 m²") == {"4"}
    assert _found("It is 6.02 × 10^23 per mole.") == {"6.02×10^23"}


def test_exponent_answer_is_not_shown() -> None:
    for answer, question in (
        ("It is x^12.", "Simplify x^3 * x^4"),
        ("It is 2^12.", "Simplify 2^3 × 2^4"),
    ):
        checked = check_spec(_spec(answer=answer), question)
        assert checked is not None and checked.answer == "" and checked.numbers_unchecked


def test_exponent_the_learner_typed_is_still_allowed() -> None:
    checked = check_spec(
        _spec(
            answer="Add the exponents 3 and 4 to get {v1}.",
            steps=[{"say": "Add.", "calc": "3 + 4", "value_slot": "v1"}],
        ),
        "Simplify x^3 * x^4",
    )
    assert checked is not None and checked.answer == "Add the exponents 3 and 4 to get 7."


def test_scrub_text_drops_the_exponent() -> None:
    assert scrub_text("It is 10^48. Nice.", {"10"}) == "Nice."
    assert has_stray("It is a million.", set())
    assert not has_stray("It is a million.", {"1000000"})
    assert has_stray("About ④⑧ of them.", {"4"})


def test_withheld_words_do_not_survive() -> None:
    spec = _spec(
        answer="The chance is {v1}.",
        steps=[
            {"say": "Divide.", "calc": "1 / 4", "value_slot": "v1"},
            {"say": "So the chance is a half."},
        ],
        follow_ups=["Why is it a half?", "Why do we divide?"],
        topic_guess="chance of a half",
    )
    checked = check_spec(spec, "A card is picked from 4 cards. What is the chance?")
    assert checked is not None
    held = withhold_answer(checked, "A card is picked from 4 cards. What is the chance?")
    text = " ".join([*held.follow_ups, held.topic_guess or "", *(s.say for s in held.steps)])
    assert "half" not in text and held.answer == ""
    assert "Why do we divide?" in held.follow_ups
