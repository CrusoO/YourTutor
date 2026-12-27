"""Review round 4, finding 5: a held-back value is not said in a spoken form either.

3/8 is also "3 out of 8", "three in eight", "3:8", "\\frac{3}{8}", "तीन बटा आठ", "आठ में से तीन";
25% is also "पच्चीस प्रतिशत"; 3 is also "III". On the refused path the steps are filtered too.
"""

from __future__ import annotations

from typing import Any

import pytest

from app.explain.answer_check import _numbers_in, check_spec, withhold_answer
from app.explain.answer_spec import AnswerSpec
from app.explain.number_words import hindi_words_to_digits, romanised_hindi_numbers

BALLS = "A bag has 3 red balls among 8 balls. What is the chance of picking a red ball?"
CALC = "3 / 8"

SPOKEN_3_8 = [
    "Is it 3 out of 8?",
    "Is it three out of eight?",
    "Is it 3 in 8?",
    "Is it 3 over 8?",
    "Is it 3 \u00f7 8?",
    "Is it 3:8?",
    "Is it 3 by 8?",
    "Is it 3\u20448?",
    "Is it \\frac{3}{8}?",
    "क्या यह तीन बटा आठ है?",
    "क्या यह आठ में से तीन है?",
    "Is it 37.5 out of 100?",
]


def _spec(nudge: str, follow_ups: list[str], steps: list[dict[str, Any]] | None = None, **kw: Any):
    body: dict[str, Any] = {
        "nudge": nudge,
        "answer": kw.pop("answer", "The chance is {v1}."),
        "steps": steps
        or [{"say": "Work it out.", "calc": kw.pop("calc", CALC), "value_slot": "v1"}],
        "follow_ups": follow_ups,
    }
    return AnswerSpec.model_validate(body | kw)


def _shown(checked: Any) -> str:
    parts = [checked.nudge, checked.topic_guess or "", *checked.follow_ups]
    return " ".join(parts + [s.say for s in checked.steps])


@pytest.mark.parametrize("text", SPOKEN_3_8)
def test_a_spoken_form_is_not_said_when_the_second_solve_disagrees(text: str) -> None:
    checked = check_spec(_spec(text, [text, "What is a ratio?"], topic_guess=text), BALLS)
    assert checked is not None and checked.answer
    held = withhold_answer(checked, BALLS)
    assert text not in held.follow_ups and held.nudge != text and held.topic_guess is None
    assert "What is a ratio?" in held.follow_ups


@pytest.mark.parametrize("text", SPOKEN_3_8)
def test_a_spoken_form_is_not_said_when_the_answer_is_refused(text: str) -> None:
    spec = _spec(text, [text, "What is a ratio?"], topic_guess=text, answer="It is {v1}, minus 7.")
    refused = check_spec(spec, BALLS)
    assert refused is not None and refused.answer == "" and refused.numbers_unchecked
    assert text not in refused.follow_ups and refused.nudge != text and not refused.topic_guess
    assert "What is a ratio?" in refused.follow_ups


@pytest.mark.parametrize("text", SPOKEN_3_8)
def test_a_spoken_form_in_a_step_is_removed_on_both_paths(text: str) -> None:
    steps = [
        {"say": "Work it out.", "calc": CALC, "value_slot": "v1"},
        {"say": text},
        {"say": "Count the red balls first."},
    ]
    refused = check_spec(_spec("What first?", [], steps, answer="It is {v1}, minus 7."), BALLS)
    assert refused is not None and refused.answer == ""
    assert [s.say for s in refused.steps] == ["Count the red balls first."]
    ok = check_spec(_spec("What first?", [], steps), BALLS)
    assert ok is not None
    held = withhold_answer(ok, BALLS)
    assert [s.say for s in held.steps] == ["Count the red balls first."]


def test_a_quarter_step_is_removed_on_the_refused_path_as_on_the_disagree_path() -> None:
    q = "A fair coin is tossed twice. What is the chance of two heads?"
    steps = [
        {"say": "Work it out.", "calc": "1 / 2 * 1 / 2", "value_slot": "v1"},
        {"say": "Is it a quarter?"},
        {"say": "List the outcomes."},
    ]
    refused = check_spec(_spec("What first?", [], steps, answer="It is {v1}, minus 7."), q)
    assert refused is not None and [s.say for s in refused.steps] == ["List the outcomes."]


@pytest.mark.parametrize(
    ("held_calc", "question", "text"),
    [
        ("100 / 4", "A bag of 100 sweets is shared among 4 children. What is each share?",
         "Is it पच्चीस?"),
        ("25 / 100", "A test has 25 right out of 100. What fraction is right?",
         "Is it पच्चीस प्रतिशत?"),
        ("100 / 4 + 2", "A bag of 100 sweets is shared among 4 children. What is each share?",
         "Is it सत्ताईस?"),
        ("10 - 7", "Find 10 - 7.", "Is it III?"),
        ("10 / 40", "A test has 10 right out of 40. What fraction is right?", "Is it chauthai?"),
        ("100 / 4", "A bag of 100 sweets is shared among 4 children. What is each share?",
         "Is it pachees?"),
    ],
)  # fmt: skip
def test_other_spoken_values_are_read_in_the_held_back_check(
    held_calc: str, question: str, text: str
) -> None:
    checked = check_spec(_spec("What first?", [text, "What is a share?"], calc=held_calc), question)
    assert checked is not None and checked.answer
    held = withhold_answer(checked, question)
    assert text not in held.follow_ups and "What is a share?" in held.follow_ups


def test_a_plain_nudge_survives_on_both_paths() -> None:
    nudge = "Which number do you start with?"
    ok = check_spec(_spec(nudge, ["What is a ratio?"]), BALLS)
    assert ok is not None
    held = withhold_answer(ok, BALLS)
    assert held.nudge == nudge and held.follow_ups == ["What is a ratio?"]
    refused = check_spec(_spec(nudge, ["What is a ratio?"], answer="It is {v1}, minus 7."), BALLS)
    assert refused is not None and refused.nudge == nudge


def test_hindi_words_up_to_99_are_read_from_one_table() -> None:
    assert hindi_words_to_digits("सत्ताईस पच्चीस निन्यानवे इक्कीस") == "27 25 99 21"
    assert _numbers_in("सत्ताईस", loose=True) == ["27"]


def test_roman_numerals_one_to_ten_are_read_only_in_the_held_back_check() -> None:
    assert "3" in _numbers_in("Is it III?", loose=True)
    assert "3" not in _numbers_in("Is it III?", small_words=False)


def test_romanised_bees_is_hindi_twenty_only_where_a_value_is_held() -> None:
    assert romanised_hindi_numbers("The bees fly.") == []
    assert romanised_hindi_numbers("bees", english_too=True) == [20.0]
    assert "20" not in _numbers_in("The bees fly.", small_words=False)
    assert "20" in _numbers_in("bees", loose=True)
