"""S4 (ADR 0006): the number check. No number is shown that our own code did not compute."""

from __future__ import annotations

import random
import re
from fractions import Fraction
from typing import Any

import pytest

from app.explain.answer_calc import CalcError, evaluate, parse_unit_text
from app.explain.answer_check import _canon, _numbers_in, check_spec, format_value
from app.explain.answer_spec import AnswerSpec


def _spec(**over: Any) -> AnswerSpec:
    base: dict[str, Any] = {
        "nudge": "Which law links voltage, current and resistance?",
        "answer": "The current is {v1}.",
        "steps": [
            {
                "say": "Use V = I R, so I = V / R.",
                "calc": "12 V / 4 ohm",
                "value_slot": "v1",
                "unit": "A",
            }
        ],
        "follow_ups": [],
    }
    base.update(over)
    return AnswerSpec.model_validate(base)


def _shown(checked: Any) -> str:
    parts = [checked.nudge, checked.answer, checked.check_question or "", *checked.follow_ups]
    parts += [s.say + " " + (s.value or "") for s in checked.steps]
    return " ".join(parts)


def test_ohm_calc_filled_from_code() -> None:
    checked = check_spec(_spec(), "two 4 ohm resistors with a 12 V battery, what is the current")
    assert checked is not None and checked.computed == {"v1": "3 A"}
    assert checked.answer == "The current is 3 A."
    assert checked.steps[0].value == "3 A" and not checked.numbers_unchecked


def test_wrong_number_in_text_removed() -> None:
    spec = _spec(
        steps=[
            {"say": "So the current is 48 A.", "calc": None},
            {
                "say": "Divide the voltage by the resistance.",
                "calc": "12 V / 4 ohm",
                "value_slot": "v1",
                "unit": "A",
            },
        ]
    )
    checked = check_spec(spec, "12 V and 4 ohm")
    assert checked is not None
    assert "48" not in _shown(checked)
    assert any("Divide" in s.say for s in checked.steps)
    assert checked.answer == "The current is 3 A."  # the answer itself was fully checked


def test_unit_mismatch_drops_step() -> None:
    spec = _spec(
        steps=[{"say": "Multiply.", "calc": "12 V * 4 ohm", "value_slot": "v1", "unit": "A"}]
    )
    checked = check_spec(spec, "12 V and 4 ohm")
    assert checked is not None and checked.numbers_unchecked
    assert "48" not in _shown(checked) and checked.answer == ""


def test_unparsable_calc_drops_step() -> None:
    for calc in ("12 V // 4", "3 +", "((", "12 volts / 4 ohm", "1 2 3 )"):
        spec = _spec(steps=[{"say": "x", "calc": calc, "value_slot": "v1", "unit": "A"}])
        checked = check_spec(spec, "")
        assert checked is not None and checked.numbers_unchecked, calc
        assert checked.steps == []


def test_main_answer_failure_gives_setup_only() -> None:
    spec = _spec(
        steps=[
            {"say": "Name what you know.", "calc": None},
            {"say": "Use I = V / R.", "calc": "12 V / 0 ohm", "value_slot": "v1", "unit": "A"},
        ]
    )
    checked = check_spec(spec, "12 V")
    assert checked is not None and checked.numbers_unchecked is True
    assert checked.answer == ""
    assert [s.say for s in checked.steps] == ["Name what you know."]
    assert not re.search(r"\d", _shown(checked))


@pytest.mark.parametrize(
    "calc",
    [
        "__import__('os')",
        "open('x')",
        "os.system('x')",
        "exec(1)",
        "eval('1')",
        "().__class__",
        "1; 2",
        "v1 + v2",  # no earlier value
        "pow(2, 3)",
        "2 ** 3 ** 3 ** 3",
        "10 ^ 400",
    ],
)
def test_disallowed_function_refused(calc: str) -> None:
    with pytest.raises(CalcError):
        evaluate(calc)
    spec = _spec(steps=[{"say": "x", "calc": calc, "value_slot": "v1", "unit": "A"}])
    checked = check_spec(spec, "")
    assert checked is not None and checked.numbers_unchecked


def test_years_and_constants_need_fact_ids() -> None:
    spec = _spec(
        answer="Rutherford did it in 1911. The atom is mostly empty space.",
        steps=[],
    )
    checked = check_spec(spec, "who found the nucleus")
    assert checked is not None
    # a sentence with a number nobody computed sinks the whole answer to the safe fallback
    assert "1911" not in _shown(checked) and checked.answer == "" and checked.numbers_unchecked
    kept = check_spec(spec, "who found the nucleus", fact_numbers={"1911"})
    assert kept is not None and "1911" in kept.answer and not kept.numbers_unchecked


def test_spelled_out_numbers_are_numbers_too() -> None:
    spec = _spec(answer="So the current is forty-eight amperes. Ohm's law links them.", steps=[])
    checked = check_spec(spec, "12 V and 4 ohm")
    assert checked is not None and checked.answer == "" and checked.numbers_unchecked


def test_numbers_from_the_question_are_allowed() -> None:
    spec = _spec(answer="With 12 V across 4 ohm, the current is {v1}.")
    checked = check_spec(spec, "12 V across 4 ohm, what is the current")
    assert checked is not None and "12 V" in checked.answer and not checked.numbers_unchecked


def test_formulas_and_units_do_not_count_as_stray_numbers() -> None:
    spec = _spec(
        answer="Water is H2O and a unit is m/s^2.",
        steps=[],
    )
    assert _numbers_in("Water is H2O, v1, m^2 and x2.") == []
    checked = check_spec(spec, "")
    assert checked is not None and "H2O" in checked.answer


def test_a_step_that_needs_a_dropped_value_is_dropped() -> None:
    spec = _spec(
        answer="The power is {v2}.",
        steps=[
            {"say": "Current.", "calc": "12 V / 0 ohm", "value_slot": "v1", "unit": "A"},
            {"say": "Power.", "calc": "12 V * v1", "value_slot": "v2", "unit": "W"},
        ],
    )
    checked = check_spec(spec, "12 V")
    assert checked is not None and checked.numbers_unchecked and checked.answer == ""


def test_projectile_range_is_computed_by_code() -> None:
    spec = _spec(
        answer="The ball lands about {v1} away.",
        steps=[
            {
                "say": "Range is v squared times sin 2 theta over g.",
                "calc": "(20 m/s)^2 * sin(2 * 30 deg) / g_earth",
                "value_slot": "v1",
                "unit": "m",
            }
        ],
    )
    checked = check_spec(spec, "a ball is thrown at 20 m/s at 30 degrees, how far does it go")
    assert checked is not None and checked.answer == "The ball lands about 35.35 m away."


def test_format_value() -> None:
    assert format_value(Fraction(3)) == "3"
    assert format_value(Fraction(12, 7)) == "1.714"
    assert format_value(Fraction(5, 2)) == "2.5"
    assert format_value(Fraction(99996, 10000)) == "10"  # the carry, at 4 figures
    assert format_value(Fraction(-1, 3)) == "-0.3333"
    assert format_value(1602176634 / 10**28) == "1.602 × 10^-19"
    assert format_value(Fraction(6022, 10) * 10**21) == "6.022 × 10^23"
    assert format_value(Fraction(0)) == "0"


def test_units_and_dimensions() -> None:
    assert evaluate("12 V / 4 ohm").value == 3
    assert evaluate("5 km + 300 m").value == 5300
    assert evaluate("0.5 * 2 kg * (3 m/s)^2").value == 9
    assert evaluate("sqrt(16 m^2)").value == 4
    with pytest.raises(CalcError):
        evaluate("5 m + 3 s")
    with pytest.raises(CalcError):
        evaluate("sin(30 m)")
    assert parse_unit_text("kg*m/s^2") == parse_unit_text("N")


# ---- thirty hand-written specs: every number shown is computed or the learner's ------------------

CASES: list[tuple[str, str, str, str, str]] = [
    # question, calc, unit, expected shown value, answer sentence
    ("12 V across 4 ohm", "12 V / 4 ohm", "A", "3 A", "The current is {v1}."),
    ("current 2 A, resistance 5 ohm", "2 A * 5 ohm", "V", "10 V", "The voltage is {v1}."),
    ("6 ohm and 3 ohm in parallel", "1 / (1/(6 ohm) + 1/(3 ohm))", "ohm", "2 ohm", "It is {v1}."),
    ("4 ohm and 4 ohm in series", "4 ohm + 4 ohm", "ohm", "8 ohm", "It is {v1}."),
    ("force 10 N distance 3 m", "10 N * 3 m", "J", "30 J", "The work is {v1}."),
    ("2 kg at 3 m/s", "0.5 * 2 kg * (3 m/s)^2", "J", "9 J", "The energy is {v1}."),
    ("10 kg times 9.8 m/s^2", "10 kg * 9.8 m/s^2", "N", "98 N", "The weight is {v1}."),
    ("100 m in 20 s", "100 m / 20 s", "m/s", "5 m/s", "The speed is {v1}."),
    ("72 km/h to m/s", "72 km/h", "m/s", "20 m/s", "It is {v1}."),
    ("2 kg moving at 5 m/s", "2 kg * 5 m/s", "kg*m/s", "10 kg*m/s", "The momentum is {v1}."),
    ("power 100 W for 60 s", "100 W * 60 s", "J", "6000 J", "The energy is {v1}."),
    ("pressure 50 N on 2 m^2", "50 N / 2 m^2", "Pa", "25 Pa", "The pressure is {v1}."),
    ("0.5 mol of gas", "0.5 mol * V_molar_stp", "L", "11.2 L", "The volume is {v1}."),
    ("36 g of water", "36 g / (2 * M_H + M_O)", "mol", "2 mol", "That is {v1}."),
    ("area of circle radius 7 cm", "pi * (7 cm)^2", "cm^2", "153.9 cm^2", "The area is {v1}."),
    ("hypotenuse of 3 and 4", "sqrt((3 m)^2 + (4 m)^2)", "m", "5 m", "The hypotenuse is {v1}."),
    ("sum of 1/2 and 1/3", "1/2 + 1/3", "1", "0.8333", "The sum is {v1}."),
    ("2 to the power 10", "2^10", "1", "1024", "It is {v1}."),
    ("speed of 15 m/s for 4 s", "15 m/s * 4 s", "m", "60 m", "It travels {v1}."),
    ("lens f 10 cm u 30 cm", "1 / (1/(10 cm) - 1/(30 cm))", "cm", "15 cm", "The distance is {v1}."),
    ("a 5 uF capacitor at 10 V", "5 uF * 10 V", "C", "5 × 10^-5 C", "The charge is {v1}."),
    ("1 kV across 2 kohm", "1 kV / 2 kohm", "A", "0.5 A", "The current is {v1}."),
    ("angle 30 degrees", "sin(30 deg)", "1", "0.5", "The sine is {v1}."),
    ("angle 60 degrees", "cos(60 deg)", "1", "0.5", "The cosine is {v1}."),
    ("angle 45 degrees", "tan(45 deg)", "1", "1", "The tangent is {v1}."),
    ("200 mL to L", "200 mL", "L", "0.2 L", "It is {v1}."),
    ("3 N for 4 s", "3 N * 4 s", "N*s", "12 N*s", "The impulse is {v1}."),
    ("density 8 g in 2 cm^3", "8 g / 2 cm^3", "g/cm^3", "4 g/cm^3", "The density is {v1}."),
    ("log of 100", "log(100)", "1", "2", "It is {v1}."),
    ("a gas, 2 atm", "2 atm", "Pa", "202650 Pa", "The pressure is {v1}."),
]


@pytest.mark.parametrize(("question", "calc", "unit", "shown", "answer"), CASES)
def test_thirty_samples_show_only_computed_numbers(
    question: str, calc: str, unit: str, shown: str, answer: str
) -> None:
    unit_arg = "" if unit == "1" else unit
    spec = _spec(
        answer=answer,
        steps=[{"say": "Work it out.", "calc": calc, "value_slot": "v1", "unit": unit_arg or None}],
    )
    checked = check_spec(spec, question)
    assert checked is not None and not checked.numbers_unchecked, calc
    expected = shown if unit == "1" else shown
    assert checked.computed["v1"] == expected, (calc, checked.computed)
    allowed = {_canon(n) for n in _numbers_in(question)} | {
        _canon(n) for n in _numbers_in(expected)
    }
    leftovers = [n for n in _numbers_in(_shown(checked)) if _canon(n) not in allowed]
    assert leftovers == [], (calc, leftovers)


def test_random_arithmetic_matches_python_fractions() -> None:
    rng = random.Random(20261223)  # fixed: the property test must not depend on the clock
    for _ in range(300):
        parts = [str(rng.randint(1, 50)) for _ in range(rng.randint(2, 4))]
        ops = [rng.choice("+-*") for _ in parts[1:]]
        text = parts[0] + "".join(f" {o} {p}" for o, p in zip(ops, parts[1:], strict=True))
        expected = Fraction(eval(text))  # noqa: S307 - generated digits and + - * only
        assert evaluate(text).value == expected, text


# ---- reviewer round 1: the number scan, the nudge, whole numbers ---------------------------------

BASE_Q = "12 V and 4 ohm"


@pytest.mark.parametrize(
    "text",
    [
        "The current is .5 A.",
        "The current is Ans48 A.",
        "The current is \u00bd A.",
        "The current is \u00be of it.",
        "The current is -12 A.",
        "The current is \u0969 A.",
        "The current is three A.",
        "It takes two minutes.",
        "The result is zero.",
    ],
)
def test_the_scan_catches_every_way_of_writing_a_number(text: str) -> None:
    checked = check_spec(_spec(answer=text + " {v1}"), BASE_Q)
    assert checked is not None and checked.answer == "" and checked.numbers_unchecked, text


def test_a_sign_is_part_of_the_number() -> None:
    ok = check_spec(_spec(answer="The voltage is 12 V. So {v1}."), BASE_Q)
    assert ok is not None and ok.answer and not ok.numbers_unchecked
    neg = check_spec(_spec(answer="The voltage is -12 V. So {v1}."), BASE_Q)
    assert neg is not None and neg.answer == ""


def test_formulas_ranges_and_variables_are_not_numbers() -> None:
    text = "Water is H2O, carbon dioxide is CO2, x1 and x-2 and 12-4 are fine. {v1}"
    checked = check_spec(_spec(answer=text), BASE_Q + " 8 and 2")
    assert checked is not None and checked.answer


def test_one_idea_is_prose_but_one_mole_is_a_number() -> None:
    prose = check_spec(_spec(answer="Take one idea at a time. So {v1}."), BASE_Q)
    assert prose is not None and prose.answer
    mole = check_spec(_spec(answer="That is one mole of gas. So {v1}."), BASE_Q)
    assert mole is not None and mole.answer == ""


def test_the_nudge_never_fills_a_slot() -> None:
    checked = check_spec(_spec(nudge="Is the current {v1}? Think about it."), BASE_Q)
    assert checked is not None
    assert "{v1}" not in checked.nudge and "3 A" not in checked.nudge
    assert checked.nudge == "Think about it."


def test_the_nudge_drops_a_sentence_that_says_the_value() -> None:
    nudge = "The current is 12 V divided by 4 ohm, which is three amperes. What law is that?"
    checked = check_spec(_spec(nudge=nudge), BASE_Q)
    assert checked is not None and "three" not in checked.nudge
    assert checked.nudge == "What law is that?"


def test_the_nudge_drops_a_sentence_that_repeats_the_answer_words() -> None:
    spec = _spec(
        answer="Air scatters short blue waves much more than red light.",
        nudge="Think of how air scatters short waves. What colours reach you?",
        steps=[],
    )
    checked = check_spec(spec, "why is the sky blue")
    assert checked is not None and checked.nudge == "What colours reach you?"


def test_a_nudge_with_one_shared_word_is_kept() -> None:
    spec = _spec(
        answer="Air scatters short blue waves much more than red light.",
        nudge="What might the air do to sunlight?",
        steps=[],
    )
    checked = check_spec(spec, "why is the sky blue")
    assert checked is not None and checked.nudge == "What might the air do to sunlight?"


def test_whole_numbers_are_shown_in_full() -> None:
    for calc, text in (("2^10", "1024"), ("12*12*12", "1728"), ("123456 * 7", "864192")):
        spec = _spec(answer="It is {v1}.", steps=[{"say": "x", "calc": calc, "value_slot": "v1"}])
        checked = check_spec(spec, f"what is {calc}")
        assert checked is not None and checked.computed["v1"] == text, calc


def test_a_dropped_working_sentence_marks_the_numbers_unchecked_but_keeps_the_answer() -> None:
    spec = _spec(
        answer="The current is {v1}.",
        steps=[
            {"say": "Ohm's law was found in 1827.", "calc": None},
            {"say": "Divide.", "calc": "12 V / 4 ohm", "value_slot": "v1", "unit": "A"},
        ],
    )
    checked = check_spec(spec, BASE_Q)
    assert checked is not None and checked.answer == "The current is 3 A."
    assert checked.numbers_unchecked is True
    assert all("1827" not in s.say for s in checked.steps)


def test_topic_guess_is_checked_too() -> None:
    bad = check_spec(_spec(topic_guess="Ohm's law in 1827"), BASE_Q)
    ok = check_spec(_spec(topic_guess="Ohm's law"), BASE_Q)
    assert bad is not None and bad.topic_guess is None
    assert ok is not None and ok.topic_guess == "Ohm's law"


# --- Round 3, gap: a pure number never stands in for a measured or given quantity ---------------


def _one_step(calc: str, unit: str, answer: str = "The answer is {v1}.") -> AnswerSpec:
    return _spec(
        answer=answer,
        steps=[{"say": "Work it out.", "calc": calc, "value_slot": "v1", "unit": unit}],
    )


@pytest.mark.parametrize(
    ("calc", "unit", "question"),
    [
        # g typed by hand with its unit instead of g_earth
        ("2 kg * 10 m/s^2 * 5 m", "J", "lift 2 kg up 5 m, how much energy"),
        # 100 m is not the learner's; they said 20 s
        ("100 m / 4 s", "m/s", "a car takes 20 s, how fast was it"),
        # a speed out of nowhere
        ("7 m/s", "m/s", "a ball rolls for 3 s, how far"),
        # the multiplier is glued to a unit through a star
        ("10 * m / 2 s", "m/s", "it ran for 2 s, how fast"),
        # only pure numbers and a constant: nothing from the question
        ("2 * g_earth", "m/s^2", "a block of 3 kg slides down, what is its weight"),
        ("(2 * 3)^2", "", "a rod is 5 m long, how long is it"),
    ],
)
def test_a_pure_number_cannot_stand_in_for_a_quantity(calc: str, unit: str, question: str) -> None:
    checked = check_spec(_one_step(calc, unit), question)
    assert checked is None or (checked.answer == "" and checked.numbers_unchecked)


@pytest.mark.parametrize(
    ("calc", "unit", "question", "shown"),
    [
        ("0.5 * 2 kg * (3 m/s)^2", "J", "a 2 kg ball moves at 3 m/s, kinetic energy", "9 J"),
        ("g_earth", "m/s^2", "how fast does a stone speed up when it falls", "9.8 m/s^2"),
        ("2 * pi * 0.5 m", "m", "a circle has radius 0.5 m, find its circumference", "3.14 m"),
        ("2 * 3 kg", "kg", "two bags of 3 kg each", "6 kg"),  # 2 is a multiplier, 3 is given
    ],
)
def test_pure_numbers_may_be_multipliers_and_constants_by_name(
    calc: str, unit: str, question: str, shown: str
) -> None:
    checked = check_spec(_one_step(calc, unit), question)
    assert checked is not None and checked.computed["v1"].startswith(shown.split()[0][:3])
    assert not checked.numbers_unchecked


def test_a_constants_only_calc_is_fine_when_the_question_gives_no_numbers() -> None:
    checked = check_spec(
        _one_step("g_earth", "m/s^2"), "how fast does a falling stone speed up near the Earth"
    )
    assert checked is not None and checked.computed["v1"].startswith("9.8")


def test_a_later_step_built_on_a_grounded_slot_is_grounded() -> None:
    spec = _spec(
        answer="The force is {v2}.",
        steps=[
            {"say": "Mass first.", "calc": "2 kg", "value_slot": "v1", "unit": "kg"},
            {"say": "Then weight.", "calc": "v1 * g_earth", "value_slot": "v2", "unit": "N"},
        ],
    )
    checked = check_spec(spec, "a 2 kg box, what is its weight")
    assert checked is not None and checked.computed["v2"].startswith("19.6")


# --- Round 5: units come only from grounded sources; the result must depend on a given value ----


@pytest.mark.parametrize(
    ("calc", "unit", "question"),
    [
        # a speed of sound built from pure numbers and glued to a unit after a bracket
        ("(100 * 3 + 4 * 10) m/s", "m/s", "what is the speed of sound in air"),
        ("(100 * 3 + 4 * 10) m/s", "m/s", "sound goes 20 m in a room, how fast is it"),
        # a made-up speed times a ratio that cancels the learner's numbers
        ("(4 + 3) m/s * (20 s / 20 s)", "m/s", "a car travels 100 m in 20 s, what is its speed"),
        # bare unit tokens after pure numbers
        ("(4 - 1) * 10^(4 + 4) * m / s", "m/s", "what is the speed of light"),
        ("(4 - 1) * 10^(4 + 4) * m / s", "m/s", "light goes 3 m in a lab, how fast is it"),
        # the result does not move when the learner's number moves
        ("g_earth * 2 * (20 s / 20 s)", "m/s^2", "a stone falls for 20 s, find its acceleration"),
    ],
)
def test_units_come_only_from_grounded_sources(calc: str, unit: str, question: str) -> None:
    checked = check_spec(_one_step(calc, unit), question)
    assert checked is None or (checked.answer == "" and checked.numbers_unchecked)


@pytest.mark.parametrize(
    ("calc", "unit", "question", "start"),
    [
        ("0.5 * 2 kg * (3 m/s)^2", "J", "a 2 kg ball moves at 3 m/s, kinetic energy", "9"),
        ("120 km / (2 h)", "km/h", "a train goes 120 km in 2 h, what is its speed", "60"),
        ("36 km/h", "m/s", "convert 36 km/h to m/s", "10"),
        ("g_earth", "m/s^2", "how fast does a falling stone speed up", "9.8"),
        # a sector area (theta / 360), an arc length, the mean of 5 numbers, F to C
        ("60 / 360 * pi * (7 cm)^2", "cm^2", "sector of angle 60 degrees, radius 7 cm", "25.66"),
        (
            "90 / 360 * 2 * pi * 14 cm",
            "cm",
            "arc length for angle 90 degrees, radius 14 cm",
            "21.99",
        ),
        ("(3 + 7 + 8 + 12 + 20) / 5", "", "find the mean of 3, 7, 8, 12 and 20", "10"),
        ("(98.6 - 32) * 5 / 9", "", "convert 98.6 F to Celsius", "37"),
        ("(212 - 32) * 5 / 9", "", "convert 212 F to Celsius", "100"),
    ],
)
def test_widened_pure_numbers_and_grounded_units_pass(
    calc: str, unit: str, question: str, start: str
) -> None:
    checked = check_spec(_one_step(calc, unit), question)
    assert checked is not None and not checked.numbers_unchecked
    assert checked.computed["v1"].startswith(start)


def test_a_slot_built_on_a_grounded_slot_and_a_constant_passes() -> None:
    spec = _spec(
        answer="The force is {v2}.",
        steps=[
            {"say": "Mass.", "calc": "2 kg", "value_slot": "v1", "unit": "kg"},
            {"say": "Weight.", "calc": "v1 * g_earth", "value_slot": "v2", "unit": "N"},
        ],
    )
    checked = check_spec(spec, "a 2 kg box, what is its weight")
    assert checked is not None and checked.computed["v2"].startswith("19.6")


def test_the_read_back_never_shows_an_internal_id() -> None:
    checked = check_spec(
        _one_step("(20 m/s)^2 * sin(2 * 30 deg) / g_earth", "m"),
        "a ball is thrown at 20 m/s at 30 degrees, how far does it go",
    )
    assert checked is not None
    text = _shown(checked) + " ".join(s.setup or "" for s in checked.steps)
    assert "g_earth" not in text and "M_" not in text and "9.8" in text
    chem = check_spec(_one_step("36 g / (2 * M_H + M_O)", "mol"), "moles in 36 g of water")
    assert chem is not None
    chem_text = " ".join(s.setup or "" for s in chem.steps)
    assert "M_" not in chem_text and "M(O) = 16 g/mol" in chem_text


def test_the_read_back_uses_root_and_square_signs() -> None:
    checked = check_spec(
        _one_step("sqrt(2 * 20 m / (1.6 m/s^2))", "s"),
        "a ball falls 20 m on a planet where g is 1.6 m/s^2, how long",
    )
    assert checked is not None
    setup = checked.steps[0].setup or ""
    assert "√" in setup and "sqrt" not in setup and "s²" in setup


# --- Round 6: no-number questions, scientific notation, deg after a pure number -------------------


@pytest.mark.parametrize(
    ("question", "calc", "unit"),
    [
        ("how many planets are in the solar system", "8", None),
        ("what is the valency of nitrogen", "5", None),
        ("what is the boiling point of water in celsius", "100", None),
        ("how many bones in the human body", "200 + 6", None),
        ("I am in class 9. how many planets are there", "8", None),
        ("what is the speed of sound in air", "(100*3+4*10) * c_light / (1000*1000*100*3)", "m/s"),
        ("what is the speed of sound in air", "(100 * 3 + 4 * 10) * c_light / c_light", "m/s"),
    ],
)
def test_a_question_without_numbers_cannot_take_a_remembered_number(
    question: str, calc: str, unit: str | None
) -> None:
    checked = check_spec(_one_step(calc, unit or ""), question)
    assert checked is None or (checked.answer == "" and checked.numbers_unchecked)


@pytest.mark.parametrize(
    "question",
    [
        "I am in class 11, what is the speed of light in km/s",
        "grade 9 student: what is the speed of light in km/s",
        "Class 12th: what is the speed of light in km/s",
        "मैं कक्षा 11 में हूँ, प्रकाश की चाल km/s में क्या है",
        "मैं कक्षा ११ में हूँ, प्रकाश की चाल km/s में क्या है",
    ],
)
def test_class_and_grade_mentions_are_not_numbers_of_the_question(question: str) -> None:
    checked = check_spec(_one_step("c_light", "km/s"), question)
    assert checked is not None and checked.computed["v1"].startswith("3")
    assert check_spec(_one_step("11", ""), question) is None or (
        check_spec(_one_step("11", ""), question).numbers_unchecked  # type: ignore[union-attr]
    )


def test_a_constant_alone_still_answers_a_question_with_no_numbers() -> None:
    checked = check_spec(_one_step("g_earth", "m/s^2"), "what is the acceleration due to gravity")
    assert checked is not None and checked.computed["v1"].startswith("9.8")
    water = check_spec(_one_step("2 * M_H + M_O", "g/mol"), "what is the molar mass of water")
    assert water is not None and water.computed["v1"].startswith("18")


def test_a_fact_card_number_counts_as_given_when_the_question_has_none() -> None:
    checked = check_spec(
        _one_step("100", ""), "what is the boiling point of water in celsius", {"100"}
    )
    assert checked is not None and checked.computed["v1"] == "100"


@pytest.mark.parametrize(
    "question",
    [
        "a charge of 3 x 10^-6 C in a field of 2 x 10^4 N/C, what is the force?",
        "a charge of 3 × 10^-6 C in a field of 2 × 10^4 N/C, what is the force?",
        "a charge of 3*10^-6 C in a field of 2*10^4 N/C, what is the force?",
        "a charge of 3e-6 C in a field of 2e4 N/C, what is the force?",
    ],
)
@pytest.mark.parametrize("calc", ["3e-6 C * 2e4 N/C", "3 * 10^-6 C * 2 * 10^4 N/C"])
def test_scientific_notation_matches_by_exact_value(question: str, calc: str) -> None:
    checked = check_spec(_one_step(calc, "N"), question)
    assert checked is not None and not checked.numbers_unchecked, (question, calc)
    assert checked.computed["v1"].startswith("0.06")


def test_a_power_of_ten_group_that_is_not_given_still_carries_no_unit() -> None:
    checked = check_spec(
        _one_step("5 * 10^-6 C * 2e4 N/C", "N"), "a charge of 3e-6 C in a field of 2e4 N/C, force"
    )
    assert checked is None or (checked.answer == "" and checked.numbers_unchecked)


@pytest.mark.parametrize(
    ("calc", "unit", "question", "start"),
    [
        ("10 N * 5 m * cos(0 deg)", "J", "a block is pulled 5 m by a 10 N force, work done", "50"),
        (
            "(20 m/s)^2 * sin(90 deg)^2 / (2 * g_earth)",
            "m",
            "a ball is thrown straight up at 20 m/s; max height",
            "20.4",
        ),
    ],
)
def test_deg_may_follow_a_pure_number(calc: str, unit: str, question: str, start: str) -> None:
    checked = check_spec(_one_step(calc, unit), question)
    assert checked is not None and not checked.numbers_unchecked
    assert checked.computed["v1"].startswith(start)
