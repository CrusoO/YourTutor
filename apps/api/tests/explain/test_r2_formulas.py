"""Round 2 (ADR 0006): the number check proves arithmetic, not the set-up. The silent-wrong
cases from the research run: a correct sum with the wrong formula must not pass as checked."""

from __future__ import annotations

from typing import Any

import pytest

from app.explain.answer_check import check_spec
from app.explain.answer_spec import AnswerSpec


def spec(
    answer: str, steps: list[dict[str, Any]], nudge: str = "What kind of circuit is it?"
) -> AnswerSpec:
    return AnswerSpec.model_validate(
        {"nudge": nudge, "answer": answer, "steps": steps, "follow_ups": []}
    )


def step(say: str, calc: str, slot: str, unit: str | None) -> dict[str, Any]:
    return {"say": say, "calc": calc, "value_slot": slot, "unit": unit}


PARALLEL_Q = "parallel 4 ohm and 6 ohm, what is the equivalent resistance"


def test_parallel_resistors_added_like_series_do_not_pass() -> None:
    wrong = spec("The resistance is {v1}.", [step("Add them.", "4 ohm + 6 ohm", "v1", "ohm")])
    out = check_spec(wrong, PARALLEL_Q)
    assert out is not None and out.numbers_unchecked and out.answer == ""
    assert "10" not in " ".join(s.say + (s.value or "") for s in out.steps)


def test_parallel_resistors_done_right_pass_with_a_read_back() -> None:
    good = spec(
        "The resistance is {v1}.",
        [step("Add the reciprocals.", "1 / (1/(4 ohm) + 1/(6 ohm))", "v1", "ohm")],
    )
    out = check_spec(good, PARALLEL_Q)
    assert out is not None and not out.numbers_unchecked
    assert out.computed["v1"] == "2.4 ohm"
    assert out.steps[0].setup is not None and "= 2.4 ohm" in out.steps[0].setup


def test_series_resistors_with_the_parallel_formula_do_not_pass() -> None:
    wrong = spec(
        "It is {v1}.",
        [step("Combine.", "1 / (1/(4 ohm) + 1/(6 ohm))", "v1", "ohm")],
    )
    out = check_spec(wrong, "4 ohm and 6 ohm in series, find the total resistance")
    assert out is not None and out.numbers_unchecked and out.answer == ""


def test_current_in_a_series_circuit_must_use_the_series_total() -> None:
    q = "two 4 ohm resistors in series with a 12 V battery, what is the current"
    wrong = spec("The current is {v1}.", [step("Ohm's law on one.", "12 V / 4 ohm", "v1", "A")])
    out = check_spec(wrong, q)
    assert out is not None and out.numbers_unchecked and out.answer == ""
    right = spec(
        "The current is {v2}.",
        [
            step("Total.", "4 ohm + 4 ohm", "v1", "ohm"),
            step("Ohm's law.", "12 V / v1", "v2", "A"),
        ],
    )
    ok = check_spec(right, q)
    assert ok is not None and not ok.numbers_unchecked and ok.computed["v2"] == "1.5 A"


AP_Q = "the first term of an AP is 2 and the common difference is 3, find the 10th term"


def test_a_wrong_nth_term_formula_does_not_pass() -> None:
    wrong = spec(
        "The 10th term is {v1}.", [step("Use a plus n times d.", "2 + 10 * 3", "v1", None)]
    )
    out = check_spec(wrong, AP_Q)
    assert out is not None and out.numbers_unchecked and out.answer == ""


def test_the_right_nth_term_formula_passes() -> None:
    good = spec(
        "The 10th term is {v1}.",
        [step("Use a plus n minus one times d.", "2 + (10 - 1) * 3", "v1", None)],
    )
    out = check_spec(good, AP_Q)
    assert out is not None and not out.numbers_unchecked and out.computed["v1"] == "29"


def test_gp_and_ap_sum_formulas_are_checked_too() -> None:
    gp = "the first term of a GP is 2 and the common ratio is 3, find the 4th term"
    assert check_spec(spec("It is {v1}.", [step("x", "2 * 3^4", "v1", None)]), gp).numbers_unchecked  # type: ignore[union-attr]
    assert not check_spec(
        spec("It is {v1}.", [step("x", "2 * 3^3", "v1", None)]), gp
    ).numbers_unchecked  # type: ignore[union-attr]
    s = "first term of an AP is 2, common difference is 3, find the sum of the first 10 terms"
    assert check_spec(
        spec("It is {v1}.", [step("x", "10 * (2 + (10 - 1) * 3)", "v1", None)]), s
    ).numbers_unchecked  # type: ignore[union-attr]
    assert not check_spec(
        spec("It is {v1}.", [step("x", "10 / 2 * (2 * 2 + (10 - 1) * 3)", "v1", None)]), s
    ).numbers_unchecked  # type: ignore[union-attr]


@pytest.mark.parametrize("g", ["98 m/s^2", "0.98 m/s^2", "980 m/s^2"])
def test_g_with_a_slipped_decimal_does_not_pass(g: str) -> None:
    q = "a ball is thrown up at 20 m/s, how high does it go"
    bad = spec(
        "It goes up {v1}.",
        [step("Use v squared over twice g.", f"(20 m/s)^2 / (2 * {g})", "v1", "m")],
    )
    out = check_spec(bad, q)
    assert out is not None and out.numbers_unchecked and out.answer == ""


@pytest.mark.parametrize("g", ["g_earth"])
def test_g_by_name_passes(g: str) -> None:
    q = "a ball is thrown up at 20 m/s, how high does it go"
    ok = spec(
        "It goes up {v1}.",
        [step("Use v squared over twice g.", f"(20 m/s)^2 / (2 * {g})", "v1", "m")],
    )
    out = check_spec(ok, q)
    assert out is not None and not out.numbers_unchecked


def test_g_given_in_the_question_is_accepted() -> None:
    q = "take g = 9.78 m/s^2. a ball is thrown up at 20 m/s, how high does it go"
    ok = spec("It goes up {v1}.", [step("x", "(20 m/s)^2 / (2 * 9.78 m/s^2)", "v1", "m")])
    out = check_spec(ok, q)
    assert out is not None and not out.numbers_unchecked


def test_no_line_claims_the_numbers_are_verified() -> None:
    import pathlib

    from app.explain.answer_check import CheckedStep  # noqa: F401  (the shape carries the read-back)

    root = pathlib.Path(__file__).resolve().parents[4] / "apps" / "web"
    copy_text = (root / "lib" / "jarvis" / "copy.ui.en.ts").read_text(encoding="utf-8")
    assert "ui.answer.computed" not in copy_text
    assert "worked out by code" not in copy_text


@pytest.mark.parametrize("g", ["9.8 m/s^2", "9.81 m/s^2"])
def test_g_typed_as_a_number_is_not_a_constant_from_our_table(g: str) -> None:
    q = "a ball is thrown up at 20 m/s, how high does it go"
    typed = spec(
        "It goes up {v1}.",
        [step("Use v squared over twice g.", f"(20 m/s)^2 / (2 * {g})", "v1", "m")],
    )
    out = check_spec(typed, q)
    assert out is not None and out.numbers_unchecked and out.answer == ""


def test_the_branch_current_of_a_parallel_circuit_passes() -> None:
    q = (
        "a 3 ohm and a 6 ohm resistor are in parallel across a 12 V battery. "
        "What is the current through the 3 ohm resistor?"
    )
    ok = spec("It is {v1}.", [step("The full 12 V is across it.", "12 V / 3 ohm", "v1", "A")])
    out = check_spec(ok, q)
    assert out is not None and not out.numbers_unchecked and out.computed["v1"] == "4 A"


def test_a_computed_acceleration_passes() -> None:
    q = "a 6 N force acts on a 2 kg trolley. How long to cover 9 m from rest?"
    ok = spec(
        "It takes {v2}.",  # the time, the final step (ADR 0006: never a value of the working)
        [
            step("Force over mass.", "6 N / 2 kg", "v1", "m/s^2"),
            step("Use s = half a t squared.", "sqrt(2 * 9 m / v1)", "v2", "s"),
        ],
    )
    out = check_spec(ok, q.replace("It takes", ""))
    assert out is not None and not out.numbers_unchecked


def test_a_moon_g_the_learner_gave_passes_and_one_from_memory_fails() -> None:
    given = "On the Moon take g = 1.6 m/s^2. A ball drops 20 m. How long does it fall?"
    calc = "sqrt(2 * 20 m / (1.6 m/s^2))"
    ok = spec("It takes {v1}.", [step("Use the fall-time formula.", calc, "v1", "s")])
    assert not check_spec(ok, given).numbers_unchecked  # type: ignore[union-attr]
    asked = "A ball is dropped on the Moon from 20 m. How long does it take to fall?"
    out = check_spec(ok, asked)
    assert out is not None and out.numbers_unchecked and out.answer == ""


# The research cases (probe 3): a number typed straight into calc is not computed.
@pytest.mark.parametrize(
    ("calc", "unit"), [("7 m/s", "m/s"), ("100 m / 25 s", "m/s"), ("391", None), ("48 A", "A")]
)
def test_a_number_the_model_wrote_into_calc_never_passes(calc: str, unit: str | None) -> None:
    q = "a car travels 100 m in 20 s, what is its speed"
    out = check_spec(spec("The speed is {v1}.", [step("Divide.", calc, "v1", unit)]), q)
    assert out is not None and out.numbers_unchecked and out.answer == ""


def test_a_constant_by_name_and_a_molar_mass_are_expanded_by_our_table() -> None:
    q = "how many particles in 2 mol? and the mass of 2 mol of iron"
    parts = spec(
        "{v1}",
        [step("Avogadro.", "2 mol * N_A", "v1", None)],
    )
    out = check_spec(parts, q)
    assert out is not None and out.computed["v1"].startswith("1.2")
    iron = spec("{v1}", [step("Mass.", "2 mol * M_Fe", "v1", "g")])
    assert check_spec(iron, q).computed["v1"] == "112 g"  # type: ignore[union-attr]
    unknown = spec("{v1}", [step("x", "2 mol * M_Xx", "v1", "g")])
    assert check_spec(unknown, q).numbers_unchecked  # type: ignore[union-attr]


def test_the_pure_numbers_are_listed_in_one_place() -> None:
    from app.explain.answer_calc import PURE_NUMBERS

    # round 5: the integers 0-12, 24, 32, 60, 90, 180, 360, 3600, 0.5, 100, 1000 (pi is a word)
    assert PURE_NUMBERS == {str(n) for n in range(13)} | {
        "24", "32", "60", "90", "180", "360", "3600", "0.5", "100", "1000",
    }  # fmt: skip
