"""ADR 0006, after the first live run: the answer line must carry the final result.

Every test here is pure (no database). The fixture holds the raw model replies of the ten questions
the live run of 26 Dec 2026 got wrong (our own fixed questions, no learner data).
"""

from __future__ import annotations

import json
from pathlib import Path
from typing import Any

import pytest

from app.explain.answer_check import check_spec
from app.explain.answer_spec import ANSWER_SCHEMA, AnswerSpec, parse_answer
from scripts import eval_answer_lane as harness

FIXTURES = Path(__file__).parents[1] / "fixtures" / "eval"
WRONG = json.loads((FIXTURES / "answer_lane_wrong_replies.json").read_text(encoding="utf-8"))
ITEMS = harness.load_items(FIXTURES / "answer_lane_v1.yaml")
EXPECTED = {i["id"]: i.get("expected") for i in ITEMS}


def _step(
    calc: str | None, slot: str | None = None, unit: str | None = None, say: str = "Work it."
) -> dict[str, Any]:  # noqa: E501
    return {"say": say, "calc": calc, "value_slot": slot, "unit": unit}


def _check(question: str, answer: str, *steps: dict[str, Any], **over: Any) -> Any:
    data = {"nudge": "What do you know?", "answer": answer, "steps": list(steps), "follow_ups": []}
    checked = check_spec(AnswerSpec.model_validate(data | over), question)
    assert checked is not None
    return checked


def _setup_only(checked: Any) -> bool:
    return checked.answer == "" and checked.numbers_unchecked and not checked.computed


# ---- F1: the answer line and the final step -----


def test_the_schema_asks_for_the_steps_before_the_answer() -> None:
    order = list(ANSWER_SCHEMA["properties"])
    assert order.index("nudge") < order.index("steps") < order.index("answer")


@pytest.mark.parametrize("case", WRONG, ids=[c["id"] for c in WRONG])
def test_a_reply_that_was_wrong_live_never_shows_a_wrong_answer(case: dict[str, Any]) -> None:
    for reply in case["replies"]:
        spec = parse_answer(reply)
        checked = check_spec(spec, case["question"]) if spec else None
        if checked is None or not checked.answer:
            continue  # nothing shown, or the set-up only
        shown = [s.value for s in checked.steps if s.value and s.value in checked.answer]
        assert harness.judge(shown, EXPECTED[case["id"]]) == "correct", checked.answer


MEAN_Q = "Find the mean of 12, 15, 18, 21 and 24."
MEAN = (
    _step("12 + 15 + 18 + 21 + 24", "v1"),
    _step("v1 / 5", "v2"),
)


def test_the_final_slot_in_the_answer_line_is_shown() -> None:
    checked = _check(MEAN_Q, "The mean is {v2}.", *MEAN)
    assert checked.answer == "The mean is 18."
    assert checked.answer_values == ["18"]


@pytest.mark.parametrize(
    "answer",
    [
        "The mean is {v1}.",  # an intermediate value
        "The mean is the sum divided by the count.",  # no slot at all
        "The sum is {v1} and the mean is {v2}.",  # v1 feeds a later step
    ],
)
def test_an_answer_line_without_the_final_result_gives_the_setup_only(answer: str) -> None:
    assert _setup_only(_check(MEAN_Q, answer, *MEAN))


def test_a_failed_final_step_gives_the_setup_only() -> None:
    steps = (MEAN[0], _step("v1 / 20", "v2"))  # 20 is not from the question
    assert _setup_only(_check(MEAN_Q, "The mean is {v1}.", *steps))


def test_a_final_step_without_a_slot_gives_the_setup_only() -> None:
    steps = (MEAN[0], _step("v1 / 5"))
    assert _setup_only(_check(MEAN_Q, "The mean is {v1}.", *steps))


def test_two_leaf_results_may_both_be_shown() -> None:
    q = "A rectangle is 3 cm by 4 cm. Find its area and its perimeter."
    steps = (
        _step("3 cm * 4 cm", "v1", "cm^2"),
        _step("2 * (3 cm + 4 cm)", "v2", "cm"),
    )
    checked = _check(q, "The area is {v1} and the perimeter is {v2}.", *steps)
    assert checked.answer == "The area is 12 cm^2 and the perimeter is 14 cm."
    assert _setup_only(_check(q, "The area is {v1}.", *steps))  # the last result is missing


# ---- F2 and F3: slot names and braces -----


def test_the_schema_limits_the_slot_names() -> None:
    step = ANSWER_SCHEMA["properties"]["steps"]["items"]["properties"]
    assert step["value_slot"]["enum"] == [f"v{n}" for n in range(1, 10)]


def test_a_slot_name_written_with_braces_is_read() -> None:
    reply = {"nudge": "n", "answer": "a", "steps": [{"say": "s", "value_slot": "{v1}"}]}
    spec = parse_answer(json.dumps(reply))
    assert spec is not None and spec.steps[0].value_slot == "v1"
    reply["steps"] = [{"say": "s", "value_slot": "area"}]
    assert parse_answer(json.dumps(reply)) is None


def test_a_slot_in_braces_inside_a_calc_is_read() -> None:
    checked = _check(MEAN_Q, "The mean is {v2}.", MEAN[0], _step("{v1} / 5", "v2"))
    assert checked.answer == "The mean is 18."
    assert checked.steps[1].setup == "90 ÷ 5 = 18"


def test_a_braced_slot_still_counts_as_an_input() -> None:
    steps = (MEAN[0], _step("{v1} / 5", "v2"))
    assert _setup_only(_check(MEAN_Q, "They are {v1} and {v2}.", *steps))


# ---- F4: degrees -----

QUAD_Q = "The angles of a quadrilateral are 75, 90 and 110 degrees. Find the fourth angle."
QUAD = "360 deg - (75 deg + 90 deg + 110 deg)"


@pytest.mark.parametrize(
    ("unit", "shown"), [("deg", "85 deg"), ("degrees", "85 deg"), ("°", "85°")]
)
def test_an_angle_is_shown_in_degrees(unit: str, shown: str) -> None:
    checked = _check(QUAD_Q, "The fourth angle is {v1}.", _step(QUAD, "v1", unit))
    assert checked.answer == f"The fourth angle is {shown}."


def test_an_angle_built_on_an_angle_slot_is_still_an_angle() -> None:
    checked = _check(
        QUAD_Q,
        "Half of the fourth angle is {v2}.",
        _step(QUAD, "v1", "deg"),
        _step("v1 / 2", "v2", "deg"),
    )
    assert checked.answer == "Half of the fourth angle is 42.5 deg."


@pytest.mark.parametrize(
    ("calc", "unit"),
    [
        ("75 + 90 + 110", "deg"),  # a plain sum
        ("sin(90 deg) * 75", "deg"),  # the angle is used up inside sin
        ("110 deg / (90 deg)", "deg"),  # a ratio of angles
        ("75 * pi", "deg"),
        (QUAD, ""),  # an angle must not be shown as a bare number of radians
        (QUAD, "1"),
    ],
)
def test_degrees_are_only_for_angles(calc: str, unit: str) -> None:
    assert _setup_only(_check(QUAD_Q, "It is {v1}.", _step(calc, "v1", unit)))


# ---- F5: a unit written after a slot -----


@pytest.mark.parametrize(
    ("question", "calc", "unit", "after", "shown"),
    [
        ("a 7 cm and 14 cm rod", "7 cm + 14 cm", "cm", " cm", "21 cm"),
        ("a 3 cm by 4 cm card", "3 cm * 4 cm", "cm^2", " cm^2", "12 cm^2"),
        ("a 3 cm by 4 cm card", "3 cm * 4 cm", "cm^2", " sq cm", "12 cm^2"),
        ("a 3 cm by 4 cm card", "3 cm * 4 cm", "cm^2", " square centimetres", "12 cm^2"),
        ("a 3 cm by 4 cm card", "3 cm * 4 cm", "cm^2", " cm²", "12 cm^2"),
        ("a 2 cm cube", "(2 cm)^3", "cm^3", " cubic cm", "8 cm^3"),
        ("10 N moves a box 3 m", "10 N * 3 m", "J", " joules", "30 J"),
        ("10 N moves a box 3 m", "10 N * 3 m", "J", " J", "30 J"),
        ("10 m/s in 5 s", "10 m/s / 5 s", "m/s^2", " m/s^2", "2 m/s^2"),
        ("10 m/s in 5 s", "10 m/s / 5 s", "m/s^2", " metres per second squared", "2 m/s^2"),
        ("2 kg at 3 m/s", "2 kg * 3 m/s", "kg*m/s", " kg m/s", "6 kg*m/s"),
        (QUAD_Q, QUAD, "deg", " degrees", "85 deg"),
        (QUAD_Q, QUAD, "°", "°", "85°"),
    ],
)
def test_a_repeated_unit_is_written_once(
    question: str, calc: str, unit: str, after: str, shown: str
) -> None:
    checked = _check(question, "It is {v1}" + after + " in all.", _step(calc, "v1", unit))
    assert checked.answer == f"It is {shown} in all."


@pytest.mark.parametrize(
    ("question", "calc", "unit", "after"),
    [
        ("a 7 cm and 14 cm rod", "7 cm + 14 cm", "cm", " m"),
        ("a 7 cm and 14 cm rod", "7 cm + 14 cm", "cm", " joules"),
        ("a 7 cm and 14 cm rod", "7 cm + 14 cm", "cm", " degrees"),
        ("a 7 cm and 14 cm rod", "7 cm + 14 cm", "cm", " °C"),
        ("a 7 cm and 14 cm rod", "7 cm + 14 cm", "cm", " x 10^3"),
        ("10 N moves a box 3 m", "10 N * 3 m", "J", " W"),
        (MEAN_Q, "12 + 15", "", " joules"),
    ],
)
def test_a_different_unit_after_a_slot_drops_the_sentence(
    question: str, calc: str, unit: str, after: str
) -> None:
    assert _setup_only(_check(question, "It is {v1}" + after + ".", _step(calc, "v1", unit)))


@pytest.mark.parametrize("after", [" units", " in total", " students", ", a mean", " as asked"])
def test_ordinary_words_after_a_slot_stay(after: str) -> None:
    checked = _check(MEAN_Q, "It is {v2}" + after + ".", *MEAN)
    assert checked.answer == f"It is 18{after}."


# ---- F6: numbers our code has already accounted for, in the working and the answer line -----


def test_working_may_name_computed_values_and_the_numbers_of_a_passed_calc() -> None:
    q = "Find the area of a semicircle of radius 7 cm."
    checked = _check(
        q,
        "Halving the circle gives {v1}.",
        _step("pi * (7 cm)^2 / 2", "v1", "cm^2", say="Take pi r^2 and divide by 2."),
    )
    assert checked.answer == "Halving the circle gives 76.97 cm^2."
    assert [s.say for s in checked.steps] == ["Take pi r^2 and divide by 2."]
    assert not checked.numbers_unchecked


def test_the_answer_line_may_repeat_the_value_of_a_slot_it_cites() -> None:
    checked = _check(MEAN_Q, "The mean is {v2}, that is 18.", *MEAN)
    assert checked.answer == "The mean is 18, that is 18."


@pytest.mark.parametrize(
    "answer", ["The mean is 90.", "The mean is {v2}. So the mean is 90.", "The mean is 5."]
)
def test_a_passed_number_is_not_accepted_as_the_result(answer: str) -> None:
    checked = _check(MEAN_Q, answer, *MEAN)
    if answer.endswith("5."):  # no slot: the final result is missing
        assert _setup_only(checked)
    else:
        assert "90" not in checked.answer


def test_numbers_of_a_failed_calc_stay_out() -> None:
    checked = _check(
        MEAN_Q,
        "The mean is {v1}.",
        _step("7 m + 12", "v2", say="Bad."),  # fails: its 7 is not the question's
        _step("12 + 15", "v1", say="Now add 7."),
    )
    assert checked.steps == [] or "7" not in checked.steps[0].say


def test_the_nudge_check_question_and_follow_ups_get_no_allowance() -> None:
    checked = _check(
        MEAN_Q,
        "The mean is {v2}.",
        *MEAN,
        nudge="Is it 90 or 5?",
        check_question="Is the sum 90?",
        follow_ups=["Why divide by 5?"],
    )
    assert checked.nudge == "" and checked.check_question is None and checked.follow_ups == []


# ---- holes found on reading the change back -----


@pytest.mark.parametrize("calc", ["360 - v1", "v1 + 90", "360 - (75 deg + 90 deg + 110 deg)"])
def test_a_bare_number_is_never_added_to_an_angle(calc: str) -> None:
    steps = (_step("75 deg + 90 deg + 110 deg", "v1", "deg"), _step(calc, "v2", ""))
    assert _setup_only(_check(QUAD_Q, "It is {v2}.", *steps))


def test_a_step_without_a_calc_does_not_make_an_intermediate_final() -> None:
    steps = (*MEAN, _step(None, "v1", say="That was the sum."))
    assert _setup_only(_check(MEAN_Q, "They are {v1} and {v2}.", *steps))


def test_a_failed_step_does_not_leave_the_old_value_of_its_slot() -> None:
    steps = (
        _step("12 + 15", "v1"),
        _step("v1 / 20", "v1"),  # fails
        _step("18 + 21", "v2"),
    )
    assert _setup_only(_check(MEAN_Q, "They are {v1} and {v2}.", *steps))


def test_a_power_of_ten_after_a_slot_drops_the_sentence() -> None:
    steps = (MEAN[0], _step("v1 / 5", "v2", say="Divide."))
    assert _setup_only(_check(MEAN_Q + " Use 10 as a check.", "It is {v2} × 10^3.", *steps))


# ---- review of F1-F7 -----


@pytest.mark.parametrize(
    "answer",
    [
        "The mean is 90 and {v2} is the check.",
        "The mean is 5. In full: {v2}.",
        "The sum 90 divided by 5 gives {v2}.",
        "The mean is 90, see {v2}.",
        "There are 5 of them. The mean is {v2}.",
    ],
)
def test_the_answer_line_takes_only_given_numbers_and_its_own_slot_values(answer: str) -> None:
    assert _setup_only(_check(MEAN_Q, answer, *MEAN))


CARNOT_Q = "A Carnot engine works between 500 K and 300 K. Efficiency in percent?"
COIN_Q = "A coin was tossed 200 times and heads came up 112 times. Probability of heads?"


@pytest.mark.parametrize(
    ("question", "calc", "after"),
    [
        (CARNOT_Q, "1 - 300 K / 500 K", " percent"),
        (COIN_Q, "112 / 200", "%"),
        (COIN_Q, "112 / 200", " percent"),
        (COIN_Q, "112 / 200", " per cent"),
        ("What is 20 out of 50 marks?", "20 / 100", "%"),
    ],
)
def test_a_fraction_is_not_shown_as_a_percent(question: str, calc: str, after: str) -> None:
    checked = _check(question, "It is {v1}" + after + ".", _step(calc, "v1", ""))
    assert _setup_only(checked)


@pytest.mark.parametrize(
    "answer",
    [
        "The efficiency in percent is {v1}.",
        "The efficiency (in %) is {v1}.",
        "Efficiency: {v1} (as a percentage).",
        "As a percentage, the efficiency is {v1}.",
    ],
)
def test_a_percent_word_before_a_fraction_slot_drops_the_sentence(answer: str) -> None:
    assert _setup_only(_check(CARNOT_Q, answer, _step("1 - 300 K / 500 K", "v1", "")))


def test_a_percent_word_before_a_percent_slot_stays() -> None:
    checked = _check(COIN_Q, "As a percentage, it is {v1}%.", _step("112 / 200 * 100", "v1", ""))
    assert checked.answer == "As a percentage, it is 56%."


def test_a_negative_cube_power_is_shown_without_a_crash() -> None:
    question = "A charge of 3 x 10^-3 C sits in a field of 2 x 10^4 N/C. What force acts on it?"
    checked = _check(
        question,
        "The force is {v1}.",
        _step("3 * 10^-3 C * 2 * 10^4 N/C", "v1", "N"),
    )
    assert checked.answer == "The force is 60 N."
    assert "⁻³" in (checked.steps[0].setup or "")


@pytest.mark.parametrize("calc", ["112 / 200 * 100", "100 * 112 / 200"])
def test_a_value_multiplied_by_a_hundred_may_be_a_percent(calc: str) -> None:
    checked = _check(COIN_Q, "It is {v1}%.", _step(calc, "v1", ""))
    assert checked.answer == "It is 56%."


@pytest.mark.parametrize("calc", ["v1", "{v1}", "v1 * 1", "v1 / 1", "1 * v1", "(v1) + 0"])
def test_a_step_that_only_restates_a_slot_fails(calc: str) -> None:
    steps = (*MEAN, _step(calc, "v3", say="So the answer is {v3}."))
    assert _setup_only(_check(MEAN_Q, "The mean is {v3}.", *steps))
    assert _setup_only(_check(MEAN_Q, "The mean is {v2} or {v3}.", *steps))


def test_every_leaf_value_must_be_in_the_answer_line() -> None:
    steps = (*MEAN, _step("v1 * 5 / 5", "v3"))  # v2 is left hanging
    assert _setup_only(_check(MEAN_Q, "The mean is {v3}.", *steps))
    unnamed = (MEAN[0], _step("v1 / 5"), _step("v1 * 5 / 5", "v3"))
    assert _setup_only(_check(MEAN_Q, "The mean is {v3}.", *unnamed))


SERIES_Q = "Two 4 ohm resistors are in series with a 12 V battery. Find resistance and current."


def test_a_two_part_chain_with_different_units_is_shown() -> None:
    checked = _check(
        SERIES_Q,
        "The resistance is {v1} and the current is {v2}.",
        _step("4 ohm + 4 ohm", "v1", "ohm"),
        _step("12 V / v1", "v2", "A"),
    )
    assert checked.answer == "The resistance is 8 ohm and the current is 1.5 A."


@pytest.mark.parametrize(
    ("question", "answer", "steps"),
    [
        (MEAN_Q, "The sum is {v1} and the mean is {v2}.", MEAN),
        (
            "Find the slope of the line joining (2, 3) and (6, 15).",
            "The rise is {v1} and the slope is {v2}.",
            (_step("15 - 3", "v1"), _step("v1 / (6 - 2)", "v2")),
        ),
        (
            "Find the mean of 12 kg and 24 kg.",
            "The total is {v1} and the mean is {v2}.",
            (_step("12 kg + 24 kg", "v1", "kg"), _step("v1 / 2", "v2", "kg")),
        ),
    ],
)
def test_a_value_of_the_working_in_the_same_unit_is_still_refused(
    question: str, answer: str, steps: tuple[dict[str, Any], ...]
) -> None:
    assert _setup_only(_check(question, answer, *steps))


@pytest.mark.parametrize(
    ("say", "kept"),
    [
        ("Divide by 5.", True),  # a literal of its own calc
        ("The sum 90 goes on top.", True),  # the value of the slot it reads
        ("That gives 18.", True),  # its own value
        ("Add 12 and 15 first.", True),  # the question's numbers
        ("Take 3 off.", False),
    ],
)
def test_what_a_working_line_may_say(say: str, kept: bool) -> None:
    steps = (MEAN[0], _step("v1 / 5", "v2", say=say))
    checked = _check(MEAN_Q, "The mean is {v2}.", *steps)
    assert (say in [s.say for s in checked.steps]) is kept


def test_a_working_line_may_not_borrow_another_steps_numbers() -> None:
    steps = (
        _step("12 + 15 + 18 + 21 + 24", "v1", say="So the mean is 5."),
        _step("v1 / 5", "v2", say="Divide."),
        _step(None, say="The mean is 90."),
    )
    checked = _check(MEAN_Q, "The mean is {v2}.", *steps)
    assert [s.say for s in checked.steps] == ["Divide."]


def test_formula_text_from_its_own_calc_stays_in_the_working() -> None:
    checked = _check(
        "Find the volume of a sphere of radius 3 cm.",
        "The volume is {v1}.",
        _step("4 / 3 * pi * (3 cm)^3", "v1", "cm^3", say="Use 4/3 pi r^3."),
    )
    assert [s.say for s in checked.steps] == ["Use 4/3 pi r^3."]


HEATER_Q = "A 1500 W heater runs 4 h a day for 30 days. Energy?"


@pytest.mark.parametrize(
    "after",
    [
        " per day", "/day", " each day", " every day", " each", " per student",
        " kWh per day", " Wh", " MWh", " J",
    ],
)  # fmt: skip
def test_words_that_change_the_unit_drop_the_sentence(after: str) -> None:
    step = _step("1500 W * 4 h * 30", "v1", "kWh")
    assert _setup_only(_check(HEATER_Q, "It uses {v1}" + after + ".", step))


@pytest.mark.parametrize("after", [" per second", "/s", " each second", " m per second"])
def test_a_rate_may_repeat_its_own_denominator(after: str) -> None:
    step = _step("100 m / 20 s", "v1", "m/s")
    checked = _check("100 m in 20 s", "It does {v1}" + after + ".", step)
    assert checked.answer == "It does 5 m/s."


ANGLE_Q = "Two angles of a triangle are 48 and 67 degrees. What is the third angle?"


@pytest.mark.parametrize(
    "calc", ["(48 / 67) * 1 deg", "48 / 67 * 60 deg", "5 rad * 48 / 67", "180 deg - 65 deg"]
)
def test_a_pure_number_becomes_an_angle_only_in_a_few_places(calc: str) -> None:
    assert _setup_only(_check(ANGLE_Q, "It is {v1}.", _step(calc, "v1", "deg")))


@pytest.mark.parametrize(
    "calc",
    ["180 deg - 48 deg - 67 deg", "90 deg - 48 deg", "360 deg - 48 deg - 67 deg"],
)
def test_the_straight_and_right_angles_may_be_written(calc: str) -> None:
    assert not _setup_only(_check(ANGLE_Q, "It is {v1}.", _step(calc, "v1", "deg")))


def test_a_pure_angle_may_be_written_inside_a_trig_function() -> None:
    step = _step("2 m * sin(90 deg)", "v1", "m")
    assert _check("a 2 m ramp", "It rises {v1}.", step).answer == "It rises 2 m."


@pytest.mark.parametrize(
    ("question", "calc", "unit"),
    [
        ("A tank holds 200 mL. How many litres?", "200 mL / 1000", "L"),
        ("A 1500 W heater. Power in kW?", "1500 W / 1000", "kW"),
        ("A force of 10 N moves a box 50 cm. Work done?", "10 N * (50 cm / 100)", "J"),
        ("A car travels for 2 h. Time in seconds?", "2 h * 3600", "s"),
        ("A car travels for 2 h. Time in minutes?", "2 h * 60", "min"),
        ("A pump runs for 2 days. Hours?", "2 day * 24", "h"),
    ],
)
def test_a_unit_is_not_converted_a_second_time_by_hand(question: str, calc: str, unit: str) -> None:
    assert _setup_only(_check(question, "It is {v1}.", _step(calc, "v1", unit)))


@pytest.mark.parametrize(
    ("question", "calc", "unit", "shown"),
    [
        ("What is 20% of 50 kg?", "20 / 100 * 50 kg", "kg", "10 kg"),
        ("A 50 kg load grows by 10 percent. By how much?", "50 kg * 10 / 100", "kg", "5 kg"),
        ("How many seconds are in 3 days?", "3 * 24 * 60 * 60", "", "259200"),
        ("A car does 100 m in 20 s. Speed?", "100 m / 20 s", "m/s", "5 m/s"),
    ],
)
def test_percentages_and_counts_still_pass(question: str, calc: str, unit: str, shown: str) -> None:
    checked = _check(question, "It is {v1}.", _step(calc, "v1", unit))
    assert checked.answer == f"It is {shown}."


def test_a_repeated_kwh_is_written_once() -> None:
    step = _step("1500 W * 4 h * 30", "v1", "kWh")
    assert _check(HEATER_Q, "It uses {v1} kWh.", step).answer == "It uses 180 kWh."
