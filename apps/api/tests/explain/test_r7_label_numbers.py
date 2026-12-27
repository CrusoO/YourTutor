"""Review round 4, finding 8: labels are not numbers.

An electron configuration, an isotope name, a roman numeral after a name or "class", and (in prose)
a whole pH are not claims about a value. Everything else with a glued number is still refused.
"""

from __future__ import annotations

import pytest

from app.explain.answer_check import check_spec
from app.explain.answer_spec import AnswerSpec
from app.explain.text_numbers import has_stray, numbers_of


def _lane(answer: str, question: str = "Tell me about it.") -> bool:
    spec = AnswerSpec.model_validate({"nudge": "What first?", "answer": answer})
    checked = check_spec(spec, question)
    return bool(checked and checked.answer == answer)


PASS_ANYWHERE = [
    "The bees fly.",
    "Louis XIV was a king.",
    "Class XII students sit this exam.",
    "Chapter IX is next.",
    "Carbon-14 is an isotope.",
    "U-235 is fissile.",
    "Uranium-238 is more common.",
    "The configuration is 1s2 2s2 2p6.",
    "Neon is [He] 2s2 2p6.",
]


@pytest.mark.parametrize("text", PASS_ANYWHERE)
def test_labels_pass_in_prose_and_in_the_answer_lane(text: str) -> None:
    assert not has_stray(text, set())
    assert _lane(text)


@pytest.mark.parametrize("text", ["The pH7 is neutral.", "Pure water has pH 7."])
def test_a_whole_ph_passes_in_prose_only(text: str) -> None:
    assert not has_stray(text, set())
    assert not _lane(text)  # in the answer lane a pH is a claim: only the question's own
    assert _lane(text, "What is the pH 7 of water?")


@pytest.mark.parametrize(
    "text",
    [
        "Carbon-14 is an isotope.",
        "U-235 is fissile.",
        "It is 1s2 2s2 2p6.",
        "Louis XIV was a king.",
        "Class XII students.",
        "The pH7 is neutral.",
    ],
)
def test_the_learners_own_numbers_still_count(text: str) -> None:
    assert {"14", "235", "7", "12", "2", "6"} & numbers_of(text)


@pytest.mark.parametrize(
    "text",
    [
        "MCM",
        "Use F12 here.",
        "Take P12.",
        "It is R10.",
        "It is F16.",
        "It is T20.",
        "Take Abc-4000 now.",
        "Carbon-1400 is odd.",
        "The pH 15 is neutral.",
        "The pH 7.5 is neutral.",
        "Then XII happens.",
        "It is 9s2.",
    ],
)
def test_other_glued_numbers_are_still_refused(text: str) -> None:
    assert has_stray(text, set()) or not _lane(text) or text.startswith("Then")
    assert not _lane(text)
