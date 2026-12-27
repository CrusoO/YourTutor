"""Review round 4, finding 1: a wrong index-law answer must not be shown.

Round 3 exempted a square or cube of a letter everywhere, the answer lane included, so `x^2` for
`x^3 * x^4` (right: x^7) was shown with no check. In the answer lane a power now stays only when
the same base and exponent are in the question, or the exponent is a whole-number slot (`x^{v1}`).
Prose routes keep the exemption.
"""

from __future__ import annotations

import json
from typing import Any
from unittest.mock import patch

import pytest

import app.explain.service_answer as service_answer
from app.explain.answer_check import check_spec
from app.explain.answer_spec import AnswerSpec
from app.explain.service import Gate
from app.explain.text_numbers import has_stray, scrub_text
from app.llm.anthropic_client import Reply


def build(
    question: str,
    answer: str,
    steps: tuple[tuple[str, str, str, str], ...] = (),
    values: tuple[tuple[float, str, str], ...] = (),
    nudge: str = "What do you do with the powers?",
    follow_ups: tuple[str, ...] = (),
) -> dict[str, Any]:
    """The whole lane (call, number check, second solve) with a fake model client."""

    def fake(system: Any, turns: Any, model: Any, key: Any, **kw: Any) -> Reply:
        if "can_solve" in json.dumps(kw["output_schema"]):
            second = {
                "working": "w",
                "values": [{"value": v, "unit": u, "label": label} for v, u, label in values],
                "can_solve": True,
            }
            return Reply(json.dumps(second), 1, 1, "end_turn")
        first = {
            "in_scope": True,
            "nudge": nudge,
            "steps": [
                {"say": s, "calc": c, "value_slot": v, **({"unit": u} if u else {})}
                for s, c, v, u in steps
            ],
            "answer": answer,
            "follow_ups": list(follow_ups),
        }
        return Reply(json.dumps(first), 1, 1, "end_turn")

    with (
        patch.object(service_answer.anthropic_client, "complete", fake),
        patch.object(service_answer, "key_for_model", lambda m: "k"),
    ):
        return service_answer.build_answer(question, "en", Gate(True, True), model="anthropic/x")


ADD = (("Add the powers.", "3 + 4", "v1", ""),)


@pytest.mark.parametrize(
    "answer",
    [
        "The answer is x^2.",
        "The answer is x\u00b2.",
        "x^3 * x^4 = x^2",
        "The answer is x^2, where the power is {v1}.",
        "The answer is x^{v1}, or x^2.",
    ],
)
def test_a_wrong_power_is_not_shown_for_an_index_law(answer: str) -> None:
    shown = build("Simplify x^3 * x^4", answer, ADD, ((7, "", ""),))
    assert "x^2" not in (shown.get("answer") or "")
    assert "x\u00b2" not in (shown.get("answer") or "")


def test_the_right_power_can_be_shown_from_the_whole_number_slot() -> None:
    shown = build("Simplify x^3 * x^4", "The answer is x^{v1}.", ADD, ((7, "", ""),))
    assert shown["answer"] == "The answer is x^7."


def test_a_power_slot_that_is_not_a_bare_whole_number_is_refused() -> None:
    # a unit, a decimal and a percent are not an exponent
    for calc, unit in (("3 cm + 4 cm", "cm"), ("3 / 4", ""), ("3 / 4 * 100", "%")):
        checked = check_spec(
            AnswerSpec.model_validate(
                {
                    "nudge": "What first?",
                    "answer": "The answer is x^{v1}.",
                    "steps": [
                        {"say": "Work it out.", "calc": calc, "value_slot": "v1", "unit": unit}
                    ],
                }
            ),
            "Simplify x^3 * x^4 with 3 cm and 4 cm and 100",
        )
        assert checked is None or "x^" not in checked.answer


def test_a_slot_exponent_needs_a_letter_or_bracket_base() -> None:
    spec = AnswerSpec.model_validate(
        {
            "nudge": "What first?",
            "answer": "The answer is 2^{v1}.",
            "steps": [{"say": "Add.", "calc": "3 + 4", "value_slot": "v1"}],
        }
    )
    checked = check_spec(spec, "Simplify x^3 * x^4 and 2")
    assert checked is None or not checked.answer


@pytest.mark.parametrize(
    ("question", "answer"),
    [
        ("Simplify (a^2)^4", "The answer is a^2."),
        ("Simplify (a^2)^4", "The answer is a^3."),
        ("Simplify x*x*x", "The answer is x^2."),
        ("Differentiate x^4", "The answer is 4x^2."),
        ("Differentiate x^4", "The answer is 4x\u00b2."),
        ("Write the ion of iron with 48 electrons removed", "It is Fe^48+."),
    ],
)
def test_other_wrong_powers_are_not_shown(question: str, answer: str) -> None:
    shown = build(question, answer, (), ())
    assert not (shown.get("answer") or "")


def test_a_wrong_power_in_a_step_follow_up_topic_or_nudge_is_removed() -> None:
    checked = check_spec(
        AnswerSpec.model_validate(
            {
                "nudge": "Is it x^2?",
                "answer": "Use the index law.",
                "steps": [{"say": "You get x^2 here."}, {"say": "Add the powers."}],
                "follow_ups": ["Why is it x^2?", "Why add the powers?"],
                "topic_guess": "x^2 index laws",
                "check_question": "Is x^2 right?",
            }
        ),
        "Simplify x^3 * x^4",
    )
    assert checked is not None
    shown = " ".join(
        [checked.nudge, checked.topic_guess or "", checked.check_question or ""]
        + [s.say for s in checked.steps]
        + checked.follow_ups
    )
    assert "x^2" not in shown
    assert "Add the powers." in shown
    assert "Why add the powers?" in checked.follow_ups


def test_an_ion_charge_is_bounded_and_needs_a_chemical_symbol() -> None:
    ok = check_spec(
        AnswerSpec.model_validate({"nudge": "What first?", "answer": "The ion is Fe^3+."}),
        "Name the iron ion",
    )
    assert ok is not None and ok.answer == "The ion is Fe^3+."
    assert has_stray("The ion is Fe^48+.", set())  # also in prose
    for text in ("The ion is Fe^48+.", "The ion is Fe^8+.", "The ion is x^3+1."):
        checked = check_spec(
            AnswerSpec.model_validate({"nudge": "What first?", "answer": text}), "Name the ion"
        )
        assert checked is None or not checked.answer


PLAIN = [
    ("Expand (x + 2)^2", "The answer starts from (x + 2)^2 written out twice."),
    ("Show that the area is x^2 square units", "The area is x^2 square units."),
    ("Factorise x^2 - 9", "Write it as a difference of two squares."),
    ("Solve x^2 = 49", "Take the square root of both sides."),
    ("Use a^2 + b^2 = c^2 for a right triangle", "Use a^2 + b^2 = c^2 here."),
    ("What is the slope of y = 2x + 1?", "The slope is the number multiplying x."),
    ("Simplify x^3 * x^4", "Add the powers when you multiply the same base."),
    ("Simplify x^3 * x^4", "In x^3 * x^4 the base is x."),
    ("Find the perimeter of a square with side x", "A square has equal sides."),
    ("Simplify 2x + 3x", "Add the like terms."),
]


@pytest.mark.parametrize(("question", "answer"), PLAIN)
def test_plain_algebra_answers_still_pass(question: str, answer: str) -> None:
    checked = check_spec(
        AnswerSpec.model_validate({"nudge": "What first?", "answer": answer}), question
    )
    assert checked is not None and checked.answer == answer


@pytest.mark.parametrize(
    "text",
    ["Use a^2 + b^2 = c^2.", "The area is x\u00b2 square units.", "Expand (x + a)^3 first."],
)
def test_prose_routes_keep_the_square_and_cube_exemption(text: str) -> None:
    assert not has_stray(text, set())
    assert scrub_text(text, set()) == text
