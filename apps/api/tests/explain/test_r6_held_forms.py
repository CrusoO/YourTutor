"""Review round 3, finding 4: a value held back shows in no other form either.

Fractions (3/8), percents, "half" and Devanagari number words are read as the numbers they are.
"""

from __future__ import annotations

from typing import Any

import pytest

from app.explain.answer_check import check_spec, withhold_answer
from app.explain.answer_spec import AnswerSpec

COIN = "A fair coin is tossed once. What is the probability of heads?"
BALLS = "A bag has 3 red balls among 8 balls. What is the chance of picking a red ball?"
DIFF = "Find 10 - 7."


def _spec(answer: str, calc: str, nudge: str, follow_ups: list[str], **over: Any) -> AnswerSpec:
    base: dict[str, Any] = {
        "nudge": nudge,
        "answer": answer,
        "steps": [{"say": "Work it out.", "calc": calc, "value_slot": "v1"}],
        "follow_ups": follow_ups,
    }
    return AnswerSpec.model_validate(base | over)


def _all(checked: Any) -> str:
    parts = [checked.nudge, checked.answer, checked.check_question or "", checked.topic_guess or ""]
    parts += [*checked.follow_ups, *(s.say for s in checked.steps)]
    return " ".join(parts)


def _held(question: str, spec: AnswerSpec) -> Any:
    checked = check_spec(spec, question)
    assert checked is not None and checked.answer
    return withhold_answer(checked, question)


def _refused(question: str, spec: AnswerSpec) -> Any:
    checked = check_spec(spec, question)
    assert checked is not None and checked.answer == "" and checked.numbers_unchecked
    return checked


COIN_CALC = ("The chance is {v1}.", "1 / coin_sides")
BALLS_CALC = ("The chance is {v1}.", "3 / 8")


@pytest.mark.parametrize(
    "text",
    [
        "Do heads come half the time?",
        "Why half the time?",
        "Why one-half?",
        "Is it a half?",
        "Is it 50 percent?",
        "Is it 50%?",
        "Is it 1/2?",
        "Is it 2/4?",
        "Is it 5/10?",
        "Is it 0.5?",
        "Is it \u0906\u0927\u093e?",
        "Is it fifty-fifty, one in two?",
    ],
)
def test_a_held_half_is_not_said_in_another_form(text: str) -> None:
    answer, calc = COIN_CALC
    held = _held(COIN, _spec(answer, calc, text, [text, "What is a coin toss?"]))
    assert held.nudge == "" or held.nudge != text
    assert text not in held.follow_ups and "What is a coin toss?" in held.follow_ups


@pytest.mark.parametrize(
    "text", ["Is it 3/8?", "Why is it 3/8?", "Is it 37.5%?", "Is it 37.5 percent?", "Is it 0.375?"]
)
def test_a_held_fraction_of_the_questions_own_numbers_is_not_said(text: str) -> None:
    answer, calc = BALLS_CALC
    spec = _spec(answer, calc, text, [text, "What is a ratio?"])
    held = _held(BALLS, spec)
    assert text not in _all(held)
    assert "What is a ratio?" in held.follow_ups


@pytest.mark.parametrize(
    "text",
    ["Is it 3/8?", "Why is it 3/8?", "Is it 37.5 percent?"],
)
def test_a_refused_answer_hides_the_same_forms(text: str) -> None:
    spec = _spec("The chance is {v1}, minus 7.", "3 / 8", text, [text, "What is a ratio?"])
    refused = _refused(BALLS, spec)
    assert text not in _all(refused)
    assert "What is a ratio?" in refused.follow_ups


@pytest.mark.parametrize(
    "text",
    [
        "\u0915\u094d\u092f\u093e \u092f\u0939 \u0924\u0940\u0928 \u0939\u0948?",
        "Is it three?",
        "Is it 3?",
    ],
)
def test_a_held_value_in_devanagari_words_is_not_said(text: str) -> None:
    held = _held(DIFF, _spec("It is {v1}.", "10 - 7", text, [text, "What is subtraction?"]))
    assert text not in _all(held) and "What is subtraction?" in held.follow_ups


@pytest.mark.parametrize(
    "text",
    [
        "\u0938\u093e\u0922\u093c\u0947 \u0924\u0940\u0928",
        "\u0924\u0940\u0928 \u0938\u094c",
        "\u0921\u0947\u0922\u093c",
        "\u0922\u093e\u0908",
    ],
)
def test_other_devanagari_number_words_are_read(text: str) -> None:
    # 3.5, 300, 1.5, 2.5 are numbers nobody gave: dropped from the held-back lines too
    held = _held(DIFF, _spec("It is {v1}.", "10 - 7", "What first?", [text, "What is a sum?"]))
    assert text not in held.follow_ups


def test_the_generic_nudge_is_used_when_the_models_names_the_value() -> None:
    from app.explain.service_answer import GENERIC_NUDGE, _result

    answer, calc = COIN_CALC
    spec = _spec(answer, calc, "Do heads come half the time?", [])
    checked = check_spec(spec, COIN)
    assert checked is not None
    held = withhold_answer(checked, COIN)
    assert _result(spec, held, "en")["nudge"] == GENERIC_NUDGE["en"]


def test_plain_text_is_kept_in_the_held_back_state() -> None:
    answer, calc = BALLS_CALC
    held = _held(BALLS, _spec(answer, calc, "What does a ratio compare?", ["What is a bag?"]))
    assert held.nudge == "What does a ratio compare?" and held.follow_ups == ["What is a bag?"]
