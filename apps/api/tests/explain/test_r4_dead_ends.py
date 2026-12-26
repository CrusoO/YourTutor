"""Second live run (26 Dec 2026): dead ends that were our gap, four figures, and read-back brackets.

Each opened door has a twin below it that must stay shut: a wrong number on the answer line is
worse than a set-up only reply."""

from __future__ import annotations

import re
from fractions import Fraction
from typing import Any

import pytest

from app.explain.answer_calc import CalcError, evaluate
from app.explain.answer_check import (
    CheckedAnswer,
    _canon,
    _numbers_in,
    check_spec,
    format_standard,
    format_value,
)
from app.explain.answer_spec import AnswerSpec
from app.explain.text_numbers import numbers_of, stray_numbers


def step(
    calc: str | None, slot: str | None = "v1", unit: str | None = None, say: str = "Work."
) -> dict[str, Any]:
    return {"say": say, "calc": calc, "value_slot": slot, "unit": unit}


def run(question: str, steps: list[dict[str, Any]], answer: str = "It is {v1}.") -> CheckedAnswer:
    spec = AnswerSpec.model_validate(
        {"nudge": "What do you know?", "answer": answer, "steps": steps, "follow_ups": []}
    )
    out = check_spec(spec, question)
    assert out is not None
    return out


def shown(question: str, calc: str, unit: str | None = None) -> str:
    out = run(question, [step(calc, unit=unit)])
    assert out.answer, (question, calc)
    return out.computed["v1"]


def blocked(
    question: str,
    steps: list[dict[str, Any]] | str,
    answer: str = "It is {v1}.",
    unit: str | None = None,
) -> None:
    if isinstance(steps, str):
        steps = [step(steps, unit=unit)]
    out = run(question, steps, answer)
    assert out.answer == "" and out.numbers_unchecked, (question, steps, out.answer)


# ---- integer functions --------------------------------------------------------------------------


@pytest.mark.parametrize(
    ("question", "calc", "value"),
    [
        ("Find the HCF of 96 and 404.", "gcd(96, 404)", "4"),
        ("Find the LCM of 12, 15 and 21.", "lcm(12, 15, 21)", "420"),
        ("How many ways can 4 people sit in a row?", "factorial(4)", "24"),
        ("A coin is tossed 5 times. In how many ways are there 3 heads?", "nCr(5, 3)", "10"),
        ("In how many ways can 3 of 7 books be arranged?", "nPr(7, 3)", "210"),
    ],
)
def test_integer_functions(question: str, calc: str, value: str) -> None:
    assert shown(question, calc) == value


@pytest.mark.parametrize(
    "calc",
    [
        "factorial(2.5)",
        "factorial(-3)",
        "factorial(1000)",
        "nCr(3, 5)",
        "gcd(12)",
        "gcd(12 m, 18 m)",
        "gcd(0.5, 2)",
        "sqrt(2, 3)",
        "12, 3",
    ],
)
def test_integer_functions_refuse(calc: str) -> None:
    with pytest.raises(CalcError):
        evaluate(calc)


@pytest.mark.parametrize(
    ("question", "calc"),
    [
        ("Find the HCF of 96 and 404.", "gcd(96, 1) * 90"),  # 96 does nothing: 90 is the model's
        ("How many ways can 4 people sit?", "factorial(5)"),  # nothing of the question's
        ("How many ways can 4 people sit?", "nCr(4, 0) * 100"),
        ("Find the HCF of 1,200 and 300.", "gcd(1,200, 300)"),  # a thousands comma
    ],
)
def test_integer_functions_do_not_launder_a_number(question: str, calc: str) -> None:
    blocked(question, calc)


def test_read_back_of_an_integer_function() -> None:
    out = run("Find the HCF of 96 and 404.", [step("gcd(96, 404)")])
    assert out.steps[0].setup == "HCF(96, 404) = 4"


# ---- named counts -------------------------------------------------------------------------------

KING = "One card is drawn from a well shuffled deck of 52 cards. What is the probability of a king?"
ACES = "Two cards are drawn without replacement from a deck of 52. Probability both are aces?"


def test_named_counts() -> None:
    out = run(
        KING,
        [
            step("cards_of_each_rank", "v1", say="There are {v1} kings."),
            step("v1 / cards_in_deck", "v2"),
        ],
        "The probability is {v2}.",
    )
    assert out.answer == "The probability is 0.07692."
    calc = "cards_of_each_rank / cards_in_deck * (cards_of_each_rank - 1) / (cards_in_deck - 1)"
    assert shown(ACES, calc) == "0.004525"
    assert (
        shown("Two dice are thrown. How many outcomes are there?", "die_faces * die_faces") == "36"
    )


def test_named_count_read_back_shows_the_value() -> None:
    out = run(KING, [step("cards_of_each_rank / cards_in_deck")])
    assert out.steps[0].setup == "4 ÷ 52 = 0.07692"


@pytest.mark.parametrize(
    ("question", "calc"),
    [
        ("What is 2 plus 3?", "die_faces + 2"),  # the question names no die
        ("An 8 sided die is rolled. P(1)?", "1 / die_faces"),
        ("All jokers and kings are removed from a deck of cards. P(ace)?", "1 / cards_in_deck"),
        ("Cells die after 2 days. How many?", "die_faces * 2"),
        ("He works 5 days a week. Days in 2 weeks?", "2 * days_in_week"),
        # a count of favourable outcomes the model worked out in its head stays blocked
        ("A die is rolled once. What is the probability of a prime?", "3 / die_faces"),
        ("Two dice are thrown. Probability the sum is 8?", "5 / (die_faces * die_faces)"),
        ("A die is rolled. What is it?", "die_faces / die_faces"),
    ],
)
def test_named_counts_only_when_the_question_names_the_thing(question: str, calc: str) -> None:
    blocked(question, calc)


# ---- roots --------------------------------------------------------------------------------------


def test_cube_root() -> None:
    assert shown("A cube has volume 64 cm^3. Find its edge.", "(64 cm^3)^(1/3)", "cm") == "4 cm"
    assert shown("Find the cube root of 10.", "10^(1/3)") == "2.154"
    assert evaluate("8^(2/3)").value == 4


@pytest.mark.parametrize("calc", ["(64 m^2)^(1/3)", "(-8)^(1/3)", "2^0.693", "2^(1/13)", "2^pi"])
def test_roots_refused(calc: str) -> None:
    with pytest.raises(CalcError):
        evaluate(calc)


# ---- money --------------------------------------------------------------------------------------


@pytest.mark.parametrize(
    "question",
    [
        "A bag is bought for 800 rupees and sold for 920 rupees. Find the profit.",
        "A bag is bought for Rs 800 and sold for Rs. 920. Find the profit.",
        "A bag is bought for ₹800 and sold for ₹920. Find the profit.",
    ],
)
def test_rupees(question: str) -> None:
    assert shown(question, "920 rupees - 800 rupees", "rupees") == "120 rupees"
    assert shown(question, "920 Rupees - 800 Rs", "₹") == "120 rupees"


def test_rupee_sign_before_a_slot() -> None:
    q = "A bag is bought for ₹800 and sold for ₹920. Find the profit."
    out = run(q, [step("920 rupees - 800 rupees", unit="rupees")], "The profit is ₹{v1}.")
    assert out.answer == "The profit is 120 rupees."
    out = run(q, [step("920 / 800", unit=None)], "The ratio is ₹{v1}.")
    assert out.answer == ""


@pytest.mark.parametrize(
    ("question", "calc", "unit"),
    [
        ("A rope of 800 m is sold for 920 rupees.", "920 rupees - 800 rupees", "rupees"),
        ("A rope of 800 m is sold for 920 rupees.", "920 rupees + 800 m", "rupees"),
        ("A rope of 800 m is sold for 920 rupees.", "920 m", "m"),
        ("Find the sum of 800 and 920.", "920 rupees + 800 rupees", "rupees"),
        ("A car costs 800 rupees.", "800 rupees", "m"),
    ],
)
def test_money_never_mixes(question: str, calc: str, unit: str) -> None:
    blocked(question, calc, unit=unit)


# ---- unit words that were our gap ---------------------------------------------------------------


@pytest.mark.parametrize(
    ("question", "calc", "unit", "value"),
    [
        ("A 0.15 kg ball moves at 20 m/s. Momentum?", "0.15 kg * 20 m/s", "kg m/s", "3 kg m/s"),
        ("Focal length 50 cm. Power of the lens?", "1 / (50 cm)", "dioptre", "2 dioptre"),
        ("A 1500 W heater runs for 4 hours. Energy?", "1500 W * 4 h", "Wh", "6000 Wh"),
        (
            "20 g of salt in 180 g of water. Mass percent?",
            "20 g / (20 g + 180 g) * 100",
            "%",
            "10%",
        ),
        ("Number of atoms in 46 g of sodium?", "46 g / M_Na * N_A", "atoms", "1.204 × 10^24"),
        (
            "Car goes 0 to 20 m/s in 5 s. Acceleration?",
            "(20 m/s - 0 m/s) / 5 s",
            "m/s^2",
            "4 m/s^2",
        ),
        ("Cathode 0.34 V, anode -0.76 V. Cell potential?", "0.34 V - (-0.76 V)", "V", "1.1 V"),
    ],
)
def test_unit_labels(question: str, calc: str, unit: str, value: str) -> None:
    assert shown(question, calc, unit) == value


def test_percent_label_needs_the_hundred() -> None:
    blocked("20 g of salt in 180 g of water. Mass percent?", "20 g / 180 g", unit="%")


def test_percent_word_after_a_percent_value() -> None:
    q = "20 g of salt in 180 g of water. Mass percent?"
    out = run(q, [step("20 g / (20 g + 180 g) * 100", unit="percent")], "It is {v1} percent.")
    assert out.answer == "It is 10%."


def test_space_in_a_unit_after_a_slash_is_refused() -> None:
    blocked("A 2 kg block, 3 m and 4 s.", "2 kg * 3 m / 4 s", unit="kg/s m")


def test_written_resistivity_and_molal() -> None:
    q = "A wire of length 2 m, area 0.5 mm^2, resistivity 1.7e-8 ohm m. Resistance?"
    assert shown(q, "1.7e-8 ohm m * 2 m / 0.5 mm^2", "ohm") == "0.068 ohm"
    q = "Freezing point depression of a 0.5 molal solution, Kf 1.86 K kg/mol?"
    assert shown(q, "1.86 K kg/mol * 0.5 mol/kg", "K") == "0.93 K"


@pytest.mark.parametrize(
    ("question", "calc", "unit"),
    [
        ("Anode -0.76 V, cathode 0.34 V.", "0.34 V - 0.76 V", "V"),  # the sign was dropped
        ("Sides 6 cm and 8 cm. Slant height?", "sqrt(6 cm^2 + 8 cm^2)", "cm"),
        ("A 0 °C block and 5 kg.", "5 kg + 0 m", "kg"),
    ],
)
def test_still_blocked(question: str, calc: str, unit: str) -> None:
    blocked(question, calc, unit=unit)


# ---- working that was right ---------------------------------------------------------------------


def test_a_table_value_step_that_a_later_step_uses() -> None:
    out = run(
        "How many moles are there in 36 g of water?",
        [step("2 * M_H + M_O", "v1", "g/mol"), step("36 g / v1", "v2", "mol")],
        "There are {v2}.",
    )
    assert out.answer == "There are 2 mol."


@pytest.mark.parametrize(
    ("steps", "answer"),
    [
        ([step("2 * M_H + M_O", "v1", "g/mol")], "It is {v1}."),
        ([step("2 * M_H + M_O", "v1", "g/mol"), step("36 g / 18", "v2", "g")], "It is {v2}."),
        ([step("2 * M_H + M_O", "v1", "g/mol"), step("36 g / v1", "v2", "mol")], "{v1} and {v2}."),
        ([step("M_O / M_O * 90", "v1"), step("36 g / v1", "v2", "g")], "It is {v2}."),
    ],
)
def test_a_table_value_step_never_ends_or_pads(steps: list[dict[str, Any]], answer: str) -> None:
    blocked("How many moles are there in 36 g of water?", steps, answer)


def test_a_one_to_one_step_passes_its_value_on() -> None:
    out = run(
        "What mass of silver is deposited by 9650 C? Molar mass of Ag is 108 g/mol.",
        [
            step("9650 C / F_faraday", "v1", "mol"),
            step("v1 * 1", "v2", "mol"),
            step("v2 * 108 g/mol", "v3", "g"),
        ],
        "The mass is {v3}.",
    )
    assert out.answer == "The mass is 10.8 g."


def test_a_last_step_that_repeats_is_still_refused() -> None:
    q = "A 2 kg block at 6 m/s. Momentum?"
    blocked(q, [step("2 kg * 6 m/s", "v1", "kg m/s"), step("v1", "v2", "kg m/s")], "It is {v2}.")


def test_a_last_step_that_converts_is_allowed() -> None:
    q = "A 1500 W heater runs for 4 hours. Energy in kWh?"
    out = run(q, [step("1500 W * 4 h", "v1", "Wh"), step("v1", "v2", "kWh")], "It is {v2}.")
    assert out.answer == "It is 6 kWh."


def test_writing_down_a_given_value_need_not_be_cited() -> None:
    q = "Lateral surface area of a cube of edge 5 cm?"
    out = run(q, [step("5 cm", "v1", "cm"), step("4 * (5 cm)^2", "v2", "cm^2")], "It is {v2}.")
    assert out.answer == "It is 100 cm^2."


def test_an_unused_computed_value_must_still_be_cited() -> None:
    q = "Lateral surface area of a cube of edge 5 cm?"
    steps = [step("(5 cm)^2", "v1", "cm^2"), step("4 * (5 cm)^2", "v2", "cm^2")]
    blocked(q, steps, "It is {v2}.")


# ---- four figures -------------------------------------------------------------------------------


@pytest.mark.parametrize(
    ("value", "text"),
    [
        (4 / 3 * 3.141592653589793 * 7**3, "1437"),
        (Fraction(2463, 4), "615.8"),
        (0.0012345, "0.001235"),
        (12345.6, "12346"),
        (123456.7, "123457"),
        (9999.96, "10000"),
        (-12345.5, "-12346"),
        (Fraction(1, 3), "0.3333"),
        (1234567.8, "1.235 × 10^6"),
        (1.602176634e-19, "1.602 × 10^-19"),
        (Fraction(1024), "1024"),
        (Fraction(5, 2), "2.5"),
    ],
)
def test_four_figures(value: Fraction | float, text: str) -> None:
    assert format_value(value) == text


def test_four_figures_in_standard_form() -> None:
    assert format_standard(12345.678) == "1.235 × 10^4"
    assert format_standard(Fraction(345000)) == "3.45 × 10^5"


# ---- read-back brackets -------------------------------------------------------------------------


def test_a_slot_after_a_divide_is_bracketed() -> None:
    out = run(
        "A wave of speed 3 m/s and length 2385 um. Frequency?",
        [step("2385 um / (3 m/s)", "v1", "s"), step("1 / v1", "v2", "Hz")],
        "It is {v2}.",
    )
    assert out.steps[1].setup == "1 ÷ (7.95 × 10^-4 s) = 1258 Hz"


def test_a_slot_before_a_power_is_bracketed() -> None:
    out = run(
        "A square of side 2 m and 3 m more. Area?",
        [step("2 m + 3 m", "v1", "m"), step("v1^2", "v2", "m^2")],
        "It is {v2}.",
    )
    assert out.steps[1].setup == "(5 m)² = 25 m²"


def test_a_plain_slot_is_not_bracketed() -> None:
    out = run(
        "Halve 8 then take 1 over it.",
        [step("8 / 2", "v1"), step("1 / v1", "v2")],
        "It is {v2}.",
    )
    assert out.steps[1].setup == "1 ÷ 4 = 0.25"


# ---- the prompt teaches the grammar ----------------------------------------------------------


def test_the_prompt_lists_the_counts_and_whole_number_functions_from_code() -> None:
    from app.explain.answer_calc import INTEGER_FUNCS, NAMED_COUNTS
    from app.explain.service_answer import PROMPT_FILE, build_system

    raw = PROMPT_FILE.read_text(encoding="utf-8")
    assert "{count_names}" in raw and "{integer_functions}" in raw
    system = build_system(None, "en", None, None)
    assert "{count_names}" not in system and "{integer_functions}" not in system
    for name, (value, meaning) in NAMED_COUNTS.items():
        assert f"`{name}` ({value}, {meaning})" in system, name
    for name in INTEGER_FUNCS:
        assert re.search(rf"\b{name}\b", system), name
    for rule in ("(10 cm)^2", "`ln` is the natural log", "never an object word"):
        assert rule in system, rule


def test_base_ten_log_only_where_the_question_is_about_logs() -> None:
    """`log(2)` meant as the natural log gives a half-life of 4.3 s instead of 10 s."""
    q = "The decay constant is 0.0693 /s. Find the half-life."
    blocked(q, "log(2) / 0.0693 / s", unit="s")
    assert shown(q, "ln(2) / 0.0693 / s", "s") == "10 s"
    assert shown("Find log of 1000.", "log(1000)") == "3"
    assert shown("What is the pH of a 0.001 mol/L HCl solution?", "-log(0.001)", "pH") == "3"


# ---- review round: the doors that were still ajar ---------------------------------------------

PRIME = "A fair die is thrown. What is the probability of getting a prime number?"
RED_KING = (
    "A card is drawn from a well-shuffled pack of 52 cards. Find the probability of a red king."
)
KINGS = "Two cards are drawn from a pack of playing cards. P(both kings)?"


@pytest.mark.parametrize(
    ("question", "calcs"),
    [
        (PRIME, ["die_faces", "4 / v1"]),
        (PRIME, ["die_faces * 1", "v1 * 1", "4 / v2"]),  # through two steps
        ("Two dice are thrown. Probability the sum is 8?", ["die_faces * die_faces", "6 / v1"]),
        (RED_KING, ["cards_in_deck - 0", "4 / v1"]),
        (KINGS, ["nCr(cards_in_deck, 2)", "5 / v1"]),
        (PRIME, ["(2 + 1) / die_faces"]),  # 3 built from the pure numbers that are allowed
        (PRIME, ["die_faces", "(1 + 1 + 1) / v1"]),
    ],
)
def test_a_count_cannot_be_laundered_through_a_slot(question: str, calcs: list[str]) -> None:
    steps = [step(c, f"v{i + 1}") for i, c in enumerate(calcs)]
    blocked(question, steps, f"It is {{v{len(calcs)}}}.")


def test_a_count_slot_still_works_within_the_rule() -> None:
    steps = [step("die_faces", "v1"), step("1 / v1", "v2")]
    assert run(PRIME, steps, "It is {v2}.").answer == "It is 0.1667."
    steps = [step("nCr(cards_in_deck, 2)", "v1"), step("nCr(cards_of_each_rank, 2) / v1", "v2")]
    assert run(KINGS, steps, "It is {v2}.").answer == "It is 0.004525."


def test_a_negative_number_is_squared_only_in_brackets() -> None:
    q = "x = -3. Find x squared."
    blocked(q, "-3^2")
    assert shown(q, "(-3)^2") == "9"


CAR = "A car moves at 72 km/h for 2 h. What is its speed in m/s?"


def test_a_converted_value_is_a_result_not_a_note() -> None:
    steps = [step("72 km/h", "v1", "m/s"), step("72 km/h * 2 h", "v2", "km")]
    blocked(CAR, steps, "It is {v2}.")


def test_a_value_written_down_in_its_own_unit_is_a_note() -> None:
    steps = [step("72 km/h", "v1", "km/h"), step("72 km/h * 2 h", "v2", "km")]
    assert run(CAR, steps, "It is {v2}.").answer == "It is 144 km."


@pytest.mark.parametrize(
    "calc", ["20 / (50 * 100)", "20 / 50 * 100 / 100", "20 / 50 / 100 * 100", "100 * 20 / 100"]
)
def test_percent_needs_the_hundred_as_the_last_word(calc: str) -> None:
    q = "20 of 50 students passed. What percent?"
    blocked(q, calc, unit="%")
    out = run(q, [step(calc)], "It is {v1}%.")
    assert out.answer == "", calc


@pytest.mark.parametrize(
    "calc", ["20 / 50 * 100", "100 * (20 / 50)", "100 * 20 / 50", "(20 / 50) * 100"]
)
def test_percent_forms_that_stand(calc: str) -> None:
    assert shown("20 of 50 students passed. What percent?", calc, "%") == "40%"


@pytest.mark.parametrize("unit", ["m m", "m*m", "m m^2"])
def test_a_unit_that_repeats_a_symbol_is_refused(unit: str) -> None:
    blocked("A square of side 3 m. Area?", "(3 m)^2", unit=unit)


@pytest.mark.parametrize(
    "question",
    [
        "A coin has heads on both sides. It is tossed. P(head)?",
        "A double-headed coin is tossed. P(head)?",
        "A two-headed coin is tossed. P(head)?",
    ],
)
def test_a_coin_that_is_not_fair_has_no_count(question: str) -> None:
    blocked(question, "1 / coin_sides")


@pytest.mark.parametrize(
    "question",
    [
        "A log of wood floats. The rate is 0.5 /s. Time to half?",
        "Using logic, at a rate of 0.5 /s, time to half?",
        "After login the rate is 0.5 /s. Time to half?",
    ],
)
def test_a_word_that_only_looks_like_log(question: str) -> None:
    blocked(question, "log(2) / 0.5 / s", unit="s")


@pytest.mark.parametrize(
    "question",
    ["Find log 1000.", "Find the logarithm of 1000.", "Use log10 to find it for 1000."],
)
def test_words_that_do_mean_a_log(question: str) -> None:
    assert shown(question, "log(1000)") == "3"


# ---- Indian digit grouping: "1,20,000" is one number -----------------------------------------


@pytest.mark.parametrize(
    ("text", "numbers"),
    [
        ("1,20,000", ["120000"]),
        ("12,50,000", ["1250000"]),
        ("1,00,00,000", ["10000000"]),
        ("2,500", ["2500"]),
        ("1,200,000", ["1200000"]),
        ("-1,20,000", ["-120000"]),
        ("1,20,000.50", ["120000.5"]),
        ("१,२०,०००", ["120000"]),
        ("1, 20, 30", ["1", "20", "30"]),
        ("the point (1,20) here", ["1", "20"]),
        ("In 2 years, 1,20,000, then 5, and 1,20 more", ["2", "120000", "5", "1", "20"]),
        ("1,20,0000", ["1", "20", "0000"]),
    ],
)
def test_the_scan_reads_indian_grouping(text: str, numbers: list[str]) -> None:
    # Devanagari digits are listed as written and as converted: compare the distinct values
    found = list(dict.fromkeys(_canon(n) for n in _numbers_in(text)))
    assert found == [_canon(n) for n in numbers]


LOAN = "A man invests Rs 1,20,000 at 10% simple interest for 2 years. Interest?"


@pytest.mark.parametrize(
    "question",
    [LOAN, LOAN.replace("Rs ", "₹"), LOAN.replace("Rs 1,20,000", "1,20,000 rupees")],
)
def test_a_part_of_a_grouped_amount_is_not_a_number(question: str) -> None:
    blocked(question, "20000 rupees * 10 / 100 * 2", unit="rupees")
    blocked(question, "20000 * 10 / 100 * 2")
    assert shown(question, "120000 rupees * 10 / 100 * 2", "rupees") == "24000 rupees"


def test_a_grouped_amount_with_a_unit_and_in_prose() -> None:
    q = "A road is 1,20,000 m long. A car takes 2,500 s. What is its speed?"
    steps = [step("120000 m / 2500 s", unit="m/s", say="Divide 1,20,000 m by 2,500 s.")]
    out = run(q, steps, "The speed over 120000 m is {v1}.")
    assert out.answer == "The speed over 120000 m is 48 m/s." and not out.numbers_unchecked
    blocked(q, "20000 m / 2500 s", unit="m/s")
    out = run(q, steps, "The speed over 20,000 m is {v1}.")
    assert out.answer == ""


def test_prose_routes_read_indian_grouping() -> None:
    allowed = numbers_of("I put 1,20,000 rupees in a bank")
    assert allowed == {"120000"}
    assert stray_numbers("So 120000 rupees, or 1,20,000, goes in.", allowed) == []
    assert stray_numbers("So 20,000 goes in.", allowed) == ["20,000"]
    assert stray_numbers("So 1,20,000 goes in.", numbers_of("I have 20,000")) == ["1,20,000"]


# ---- live run 3: a factor of 10 is a hand conversion too (bi001) -------------------------------

CELL_Q = "A cell is 0.02 mm wide and its drawing is 4 cm wide. What is the magnification?"


def test_dividing_a_length_by_ten_to_change_unit_is_blocked() -> None:
    # live reply: 0.02 mm / 10 shown in cm, then 4 cm / v1 showed 20000 (right: 2000)
    blocked(
        CELL_Q,
        [step("0.02 mm / 10", "v1", "cm"), step("4 cm / {v1}", "v2", "")],
        answer="The magnification is {v2}.",
    )


def test_the_magnification_without_a_hand_factor_is_shown() -> None:
    out = run(CELL_Q, [step("4 cm / 0.02 mm", "v1", "")], answer="The magnification is {v1}.")
    assert out.answer == "The magnification is 2000."


@pytest.mark.parametrize(
    ("question", "calc", "unit", "value"),
    [
        ("A force of 10 N moves a box 3 m. Find the work done.", "10 N * 3 m", "J", "30 J"),
        (
            "A ball falls for 2 s. How far does it fall? Take g = 10 m/s^2.",
            "0.5 * 10 m/s^2 * (2 s)^2",
            "m",
            "20 m",
        ),
    ],
)
def test_a_ten_the_question_gave_still_counts(
    question: str, calc: str, unit: str, value: str
) -> None:
    assert shown(question, calc, unit) == value
