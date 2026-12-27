"""Review round 3, finding 3: ordinary teaching text is not a stray number.

Squares and cubes of a letter, ion charges and "a quarter turn" are not claims about a value.
"""

from __future__ import annotations

import re
from typing import Any

import pytest

from app.explain.answer_check import check_spec
from app.explain.answer_spec import AnswerSpec
from app.explain.text_numbers import scrub_text

KEPT = [
    "Use a^2 + b^2 = c^2.",
    "E = mc^2 links mass and energy.",
    "A cube has volume a\u00b3.",
    "f(x) = x^2 is a parabola.",
    "The Fe\u00b3\u207a ion has lost electrons.",
    "A quarter turn moves it.",
    "A third idea is momentum.",
    "Energy grows with v\u00b2.",
    "The Ca\u00b2\u207a ion has lost electrons.",
    # 15 more typical lesson sentences
    "Kinetic energy is proportional to v\u00b2.",
    "Force equals mass times acceleration, F = ma.",
    "The Na\u207a ion has one electron fewer than the atom.",
    "SO\u2084\u00b2\u207b is the sulphate ion.",
    "The area of a square is a\u00b2.",
    "The volume of a cube is a^3.",
    "Pythagoras says a\u00b2 + b\u00b2 = c\u00b2.",
    "A fair coin lands heads about half of the time.",
    "A third of the way along, the speed is highest.",
    "The area of a circle is \u03c0r\u00b2.",
    "Escape speed depends on v\u00b2, not on v.",
    "In the graph of y = x^2, the curve opens upward.",
    "(a + b)^2 expands into a longer expression.",
    "The Al^3+ ion is smaller than the atom.",
    "Doubling the radius makes the area grow with r\u00b2.",
    "The third law says forces come in pairs.",
    "A half turn is a straight line.",
]
DROPPED = [
    "Use x^4 here.",
    "It is x^12.",
    "The value is 2^2.",
    "It is 10^48.",
    "(3 + 4)^2 is easy.",
    "The ion is Fe^4+5.",
    "It is a half.",
    "The answer is a third.",
    "It is about a quarter.",
    "It grows by a third.",
    "The Sun is a million times bigger.",
]


@pytest.mark.parametrize("sentence", KEPT)
def test_ordinary_teaching_text_is_kept_in_prose(sentence: str) -> None:
    assert scrub_text(sentence, set()) == sentence


@pytest.mark.parametrize("sentence", DROPPED)
def test_a_real_number_is_still_dropped_in_prose(sentence: str) -> None:
    assert scrub_text(sentence, set()) == ""


QUESTION = "A force of 10 N acts on a mass of 5 kg. Find the acceleration."
STEP = {"say": "Divide.", "calc": "10 N / 5 kg", "value_slot": "v1", "unit": "m/s^2"}


def _says(say: str, question: str = QUESTION) -> list[str]:
    spec = AnswerSpec.model_validate(
        {
            "nudge": "What law links force, mass and acceleration?",
            "answer": "The acceleration is {v1}.",
            "steps": [STEP, {"say": say}],
        }
    )
    checked = check_spec(spec, question)
    assert checked is not None
    return [s.say for s in checked.steps[1:]]


_POWER_SIGNS = re.compile(r"\^|[\u00b2\u00b3]")


@pytest.mark.parametrize("sentence", [s for s in KEPT if not _POWER_SIGNS.search(s)])
def test_ordinary_teaching_text_is_kept_in_the_answer_lane(sentence: str) -> None:
    assert _says(sentence) == [sentence]


# Round 4, finding 1 changed this on purpose: round 3 kept a letter's square or cube everywhere,
# which let a WRONG index-law answer (`x^2` for `x^3 * x^4`) through the answer lane. There a power
# stays only when the question wrote the same base and exponent (an ion's charge stays always).
@pytest.mark.parametrize("sentence", [s for s in KEPT if _POWER_SIGNS.search(s)])
def test_a_power_is_kept_in_the_answer_lane_when_the_question_wrote_it(sentence: str) -> None:
    assert _says(sentence, f"{QUESTION} {sentence}") == [sentence]


_ION = re.compile(r"[A-Z][a-z]?\^\d\+|\u207a|\u207b")


@pytest.mark.parametrize(
    "sentence", [s for s in KEPT if _POWER_SIGNS.search(s) and not _ION.search(s)]
)
def test_a_power_the_question_did_not_write_is_dropped_in_the_answer_lane(sentence: str) -> None:
    assert _says(sentence) == []


@pytest.mark.parametrize("sentence", DROPPED)
def test_a_real_number_is_still_dropped_in_the_answer_lane(sentence: str) -> None:
    assert _says(sentence) == []


def test_twice_the_angle_stays_a_documented_limit_in_the_answer_lane() -> None:
    # "twice" is read as 2 where small number words count (the answer lane)
    assert _says("Take twice the angle.") == []


def test_the_exponent_a_learner_typed_is_still_allowed_when_it_is_above_three() -> None:
    allowed: dict[str, Any] = {"4"}
    assert scrub_text("Use x^4 here.", allowed) == "Use x^4 here."
