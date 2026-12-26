"""Review round 2, finding 6: a huge literal must be refused, never crash the route."""

from __future__ import annotations

from typing import Any

import pytest

from app.explain.answer_calc import CalcError, evaluate
from app.explain.answer_check import check_spec
from app.explain.answer_spec import AnswerSpec

HUGE = [
    "1e999^12",
    "1e999^-12",
    "(1e999)^12",
    "-1e999",
    "1e999 * 1e999",
    "1e999 * 1e999 * 1e999 * 1e999 * 1e999",
    "1e999 + 1",
    "9" * 59 + "^12",
    "(" + "9" * 59 + ")^-12",
    "1e999^(1/2)",
    "1e999^(1/3)",
    "sqrt(1e999)",
    "abs(1e999)",
    "1 / 1e999",
    "(1 / 1e999)^12",
    "2^12^12",
    "factorial(1000)",
    "factorial(51)",
    "nCr(1000, 500)",
    "nPr(1000, 500)",
    "nCr(101, 50)",
    "gcd(1e999, 2)",
    "lcm(1e999, 2)",
    "factorial(1e999)",
    "10^99999",
    "10^-99999",
]


@pytest.mark.parametrize("calc", HUGE)
def test_evaluate_only_raises_calc_error(calc: str) -> None:
    with pytest.raises(CalcError):
        evaluate(calc)


@pytest.mark.parametrize("calc", HUGE)
def test_a_huge_calc_is_a_dropped_step_not_a_crash(calc: str) -> None:
    spec = AnswerSpec.model_validate(
        {
            "nudge": "What is it?",
            "answer": "It is {v1}.",
            "steps": [{"say": "Work it out.", "calc": calc, "value_slot": "v1"}],
        }
    )
    for question in ("What is 1e999 times 2?", "What is 9 times 2?"):
        checked: Any = check_spec(spec, question)
        assert checked is None or checked.answer == ""


def test_ordinary_big_values_still_work() -> None:
    assert evaluate("2^10").value == 1024
    assert evaluate("factorial(20)").value == 2432902008176640000
    assert evaluate("nCr(50, 25)").value == 126410606437752


def test_a_long_digit_run_before_a_scale_word_does_not_crash_the_scan() -> None:
    from app.explain.answer_check import _numbers_in

    assert _numbers_in("9" * 6000 + " million") is not None
