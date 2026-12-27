"""Review round 3, finding 7: more ways to write a number that the answer lane must see."""

from __future__ import annotations

import pytest

from app.explain.answer_check import check_spec
from app.explain.answer_spec import AnswerSpec
from app.explain.text_numbers import scrub_text

QUESTION = "A force of 10 N acts on a mass of 5 kg. Find the acceleration."
STEP = {"say": "Divide.", "calc": "10 N / 5 kg", "value_slot": "v1", "unit": "m/s^2"}


def _says(say: str) -> list[str]:
    spec = AnswerSpec.model_validate(
        {
            "nudge": "What law links force, mass and acceleration?",
            "answer": "The acceleration is {v1}.",
            "steps": [STEP, {"say": say}],
        }
    )
    checked = check_spec(spec, QUESTION)
    assert checked is not None
    return [s.say for s in checked.steps[1:]]


SEEN = [
    "It is one-half.",
    "It is one twelfth.",
    "It is a twelfth.",
    "It is a hundredth.",
    "It is one-twentieth.",
    "It is a thousandth.",
    "It is three-fourths.",
    "It grows as x to the twelfth.",
    "The speed is raised to the fifteenth power.",
    "It is a score.",
    "It is three score.",
    "It is sevenfold.",
    "It is a nine-fold rise.",
    "It is a hundredfold.",
    "It is XII.",
    "It is XLVIII.",
    "It is m^48.",
    "It is s^-48.",
    "It is V48.",
    "It is y48.",
    "It is H48.",
    "The fourth metre is marked.",
    "यह दो सौ है।",
    "यह डेढ़ है।",
    "यह ढाई है।",
    "It is dedh.",
    "It is dhai.",
    "It is do sau.",
    "It is sadhe barah.",
    "It is paune do sau.",
]
PLAIN = [
    "The Romans used letters for numbers.",
    "A DC circuit has a steady current.",
    "Take the CD out of the player.",
    "Vitamin B12 helps nerves.",
    "Glucose is C6H12O6.",
    "Water is H2O and salt is NaCl.",
    "The manifold of a car engine is hot.",
    "She unfolded the paper.",
    "It happened on the fourth day.",
    "Use x and y as variables.",
    "Do the next step.",
    "Fold the paper in the middle.",
    "A third idea is momentum.",
    "The unit m^2 measures area and s^-1 a rate.",
    "इसका अर्थ है बल और द्रव्यमान।",
]


@pytest.mark.parametrize("sentence", SEEN)
def test_the_answer_lane_drops_the_sentence(sentence: str) -> None:
    assert _says(sentence) == [], sentence


@pytest.mark.parametrize("sentence", PLAIN)
def test_plain_sentences_stay_in_the_answer_lane(sentence: str) -> None:
    assert _says(sentence) == [sentence]


@pytest.mark.parametrize("sentence", PLAIN)
def test_plain_sentences_stay_in_prose(sentence: str) -> None:
    assert scrub_text(sentence, set()) == sentence


@pytest.mark.parametrize(
    "sentence",
    [
        "It is one-half.",
        "It is a hundredth.",
        "It is XII.",
        "It is m^48.",
        "It is V48.",
        "It grows as x to the twelfth.",
        "It is a score.",
        "यह दो सौ है।",
    ],
)
def test_prose_routes_drop_the_same_larger_numbers(sentence: str) -> None:
    assert scrub_text(sentence, set()) == ""


def test_a_value_the_learner_typed_in_one_of_these_forms_is_allowed() -> None:
    from app.explain.answer_check import _canon
    from app.explain.text_numbers import numbers_of

    allowed = numbers_of("What is V48 and one-half of it?")
    assert _canon("48") in allowed and _canon("0.5") in allowed
    assert scrub_text("It is V48.", allowed) == "It is V48."
