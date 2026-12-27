"""Review round 4, finding 4 (the cheap part only): a quote or colon does not undo a sign word.

Other wordings (neg., (-), "{v1} का दुगुना", ...) stay a known limit until the answer line is built
from code templates (owner decision pending); no more wording lists are added here.
"""

from __future__ import annotations

import pytest

from app.explain.answer_check import check_spec
from app.explain.answer_spec import AnswerSpec

QUESTION = "An object is 20 cm from a lens of focal length 12 cm. Find the image distance."
STEP = {
    "say": "Use the lens formula.",
    "calc": "1 / (1 / 12 cm - 1 / 20 cm)",
    "value_slot": "v1",
    "unit": "cm",
}


def _kept(answer: str) -> bool:
    spec = AnswerSpec.model_validate({"nudge": "What first?", "answer": answer, "steps": [STEP]})
    checked = check_spec(spec, QUESTION)
    return bool(checked and checked.answer)


@pytest.mark.parametrize(
    "answer",
    [
        "It is minus: {v1}.",
        "It is minus, {v1}.",
        "It is negative: {v1}.",
        "It is twice: {v1}.",
        'It is -"{v1}".',
        "It is -'{v1}'.",
        "It is -\u201c{v1}\u201d.",
        "It is {v1} and a half.",
        "It is {v1} but negative.",
        "It is {v1}, and a half.",
        "It is {v1}, but negative.",
    ],
)
def test_the_sign_and_scale_changes_are_refused(answer: str) -> None:
    assert not _kept(answer)


@pytest.mark.parametrize(
    "answer",
    [
        "Answer: {v1}.",
        'Answer: "{v1}".',
        "Distance: {v1}.",
        "Percent: {v1}.",
        'He said "{v1}" is the distance.',
        "The distance, {v1}, is large.",
        "The distance is {v1}, which is positive.",
    ],
)
def test_plain_labels_and_quotes_are_kept(answer: str) -> None:
    assert _kept(answer)


def test_negative_with_a_colon_is_kept_only_when_the_value_is_negative() -> None:
    negative = {"say": "Take.", "calc": "12 cm - 20 cm", "value_slot": "v1", "unit": "cm"}
    for step, kept in ((negative, True), (STEP, False)):
        spec = AnswerSpec.model_validate(
            {"nudge": "What first?", "answer": "x is negative: {v1}.", "steps": [step]}
        )
        checked = check_spec(spec, QUESTION)
        assert bool(checked and checked.answer) is kept
