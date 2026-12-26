"""Review round 2, finding 1: words or signs around a slot change the shown number."""

from __future__ import annotations

from typing import Any

import pytest

from app.explain.answer_check import check_spec
from app.explain.answer_spec import AnswerSpec

LENS = "An object is 20 cm from a lens of focal length 12 cm. Find the image distance."
LENS_STEP = {
    "say": "Use the lens formula.",
    "calc": "1 / (1 / 12 cm - 1 / 20 cm)",
    "value_slot": "v1",
    "unit": "cm",
}


def _spec(answer: str, **over: Any) -> AnswerSpec:
    base: dict[str, Any] = {
        "nudge": "What formula links u, v and f?",
        "answer": answer,
        "steps": [LENS_STEP],
    }
    base.update(over)
    return AnswerSpec.model_validate(base)


BAD_AROUND = [
    "The image distance is -{v1}.",
    "The image distance is −{v1}.",
    "The image distance is minus {v1}.",
    "The image distance is negative {v1}.",
    "It is twice {v1}.",
    "It is half of {v1}.",
    "It is double {v1}.",
    "It is the square of {v1}.",
    "It is the cube of {v1}.",
    "It is √{v1}.",
    "It is {v1} squared.",
    "It is {v1} cm squared.",
    "It is {v1} cubed.",
    "It is {v1}^2.",
    "It is 20{v1}.",
    "It is {v1}0.",
    "It is {v1}{v1}.",
    "It is {v1} million.",
    "It is {v1} lakh.",
    "It is {v1} crore.",
    "It is {v1} thousand.",
    "It is {v1} times 20.",
    "It is 3 times {v1}.",
    "It is +{v1}.",
]


@pytest.mark.parametrize("answer", BAD_AROUND)
def test_answer_line_with_a_changed_slot_is_not_shown(answer: str) -> None:
    checked = check_spec(_spec(answer), LENS)
    assert checked is not None
    assert checked.answer == "" and checked.numbers_unchecked
    assert "30" not in checked.answer


@pytest.mark.parametrize("sentence", BAD_AROUND)
@pytest.mark.parametrize("where", ["step", "follow_up", "check_question"])
def test_other_sentences_with_a_changed_slot_are_dropped(sentence: str, where: str) -> None:
    extra: dict[str, Any]
    if where == "step":
        extra = {"steps": [LENS_STEP, {"say": sentence}]}
    elif where == "follow_up":
        extra = {"follow_ups": [sentence, "Why does v come out like this?"]}
    else:
        extra = {"check_question": sentence}
    checked = check_spec(_spec("The image distance is {v1}.", **extra), LENS)
    assert checked is not None and checked.answer == "The image distance is 30 cm."
    left = [
        *(s.say for s in checked.steps[1:]),
        *(f for f in checked.follow_ups if f != "Why does v come out like this?"),
        checked.check_question or "",
    ]
    assert [t for t in left if t] == []


@pytest.mark.parametrize(
    "answer",
    [
        "The image distance is {v1}.",
        "The image distance is {v1} cm.",
        "The image is {v1} from the lens, on the other side.",
        "So v = {v1}.",
        "About {v1}, in cm.",
    ],
)
def test_plain_slot_sentences_still_pass(answer: str) -> None:
    checked = check_spec(_spec(answer), LENS)
    assert checked is not None and checked.answer and not checked.numbers_unchecked
