"""S8 (ADR 0006): reviewer follow-ups to the number check: padding, units, "one mole",
class mentions and standard form."""

from __future__ import annotations

from fractions import Fraction

import pytest

from app.explain.answer_calc import evaluate
from app.explain.answer_check import _ONE_MOLE, CheckedAnswer, _clean_text, check_spec
from app.explain.answer_spec import AnswerSpec
from app.explain.text_numbers import scrub_text


def _check(question: str, *steps: tuple[str, str], answer: str = "") -> CheckedAnswer | None:
    built = [
        {"say": "Work it out.", "calc": calc, "value_slot": f"v{i + 1}", "unit": unit}
        for i, (calc, unit) in enumerate(steps)
    ]
    spec = AnswerSpec.model_validate(
        {
            "nudge": "What do you think?",
            "answer": answer or f"It is {{v{len(built)}}}.",
            "steps": built,
            "follow_ups": [],
        }
    )
    return check_spec(spec, question)


def _refused(checked: CheckedAnswer | None) -> bool:
    return checked is None or (checked.answer == "" and checked.numbers_unchecked)


def _value(checked: CheckedAnswer | None, slot: str = "v1") -> str:
    assert checked is not None and not checked.numbers_unchecked and checked.answer, checked
    return checked.computed[slot]


# ---- 1. cancelling constants and given numbers are padding -----


@pytest.mark.parametrize(
    ("question", "calc", "unit"),
    [
        ("what is the speed of sound in air", "c_light / 1000 * N_A / N_A / 1000", "m/s"),
        ("how many bones are in the human body", "12 * N_A / N_A", ""),
        ("how many bones are in the human body", "g_earth * 0 / g_earth + 12 * N_A / N_A", ""),
        ("a 2 kg box, what is its weight", "2 kg * g_earth * N_A / N_A", "N"),
        ("a 5 kg car goes 100 m in 20 s, speed?", "100 m / 20 s * (5 kg / (5 kg))", "m/s"),
    ],
)
def test_a_value_that_changes_nothing_fails_the_step(question: str, calc: str, unit: str) -> None:
    assert _refused(_check(question, (calc, unit)))


def test_a_zero_the_learner_gave_is_not_padding() -> None:
    q = "a car starts at 0 m/s and speeds up at 2 m/s^2 for 5 s, final speed?"
    assert _value(_check(q, ("0 m/s + 2 m/s^2 * 5 s", "m/s"))) == "10 m/s"


# ---- 2. units -----


@pytest.mark.parametrize(
    ("question", "calc", "unit", "shown"),
    [
        ("energy of a photon of wavelength 500 nm", "h_planck * c_light / (500 nm)", "J",
         "3.978 × 10^-19 J"),
        ("a 2000 W heater runs for 3 h, how much energy", "2000 W * 3 h", "kWh", "6 kWh"),
        ("a current of 500 mA for 4 s, what charge", "500 mA * 4 s", "C", "2 C"),
        ("a sound pulse takes 20 ms to go 7 m, speed", "7 m / 20 ms", "m/s", "350 m/s"),
        ("add 200 pm and 3 nm", "200 pm + 3 nm", "nm", "3.2 nm"),
        ("a 100 pF capacitor at 10 V, charge", "100 pF * 10 V", "nC", "1 nC"),
        ("convert 2 MeV to joules", "2 MeV", "J", "3.204 × 10^-13 J"),
        ("convert 2 kcal to J", "2 kcal", "J", "8368 J"),
        ("convert 100 cal to J", "100 cal", "J", "418.4 J"),
        ("2 mol in 4 dm^3, concentration", "2 mol / 4 dm^3", "mol/L", "0.5 mol/L"),
        ("convert 2 day to hours", "2 day", "h", "48 h"),
        ("a wheel turns at 120 rpm, frequency in Hz", "120 rpm", "Hz", "2 Hz"),
        ("a wheel turns at 120 rpm, angular speed", "2 * pi * 120 rpm", "rad/s", "12.57 rad/s"),
    ],
)  # fmt: skip
def test_the_added_units(question: str, calc: str, unit: str, shown: str) -> None:
    assert _value(_check(question, (calc, unit))) == shown


def test_rpm_is_never_shown_as_radians_without_the_two_pi() -> None:
    assert _refused(_check("a wheel turns at 120 rpm, angular speed", ("120 rpm", "rad/s")))


def test_an_electricity_cost_by_the_kwh() -> None:
    q = "a 2 kW heater runs for 3 h and power costs 8 rupees per kWh, what is the cost"
    checked = _check(q, ("2 kW * 3 h", "kWh"), ("v1 / (1 kWh) * 8", ""))
    assert _value(checked, "v1") == "6 kWh" and _value(checked, "v2") == "48"


# ---- 3. one mole, and equal quantities written with another prefix -----


@pytest.mark.parametrize(
    "question",
    ["what is the charge on one mole of electrons", "what is the charge on 1 mole of electrons"],
)
@pytest.mark.parametrize(("calc", "unit"), [("F_faraday", "C/mol"), ("F_faraday * 1 mol", "C")])
def test_the_charge_on_one_mole(question: str, calc: str, unit: str) -> None:
    assert _value(_check(question, (calc, unit))).startswith("96500 C")


@pytest.mark.parametrize("calc", ["N_A * 1 mol", "N_A * mol"])
def test_the_molecules_in_a_mole(calc: str) -> None:
    checked = _check(
        "how many molecules are in a mole", (calc, ""), answer="One mole has {v1} molecules."
    )
    assert _value(checked) == "6.022 × 10^23"
    assert checked is not None and checked.answer.startswith("One mole has")


def test_a_bare_mole_needs_the_question_to_name_a_mole() -> None:
    assert _refused(_check("how many molecules are in a drop", ("N_A * 1 mol", "")))
    assert _refused(_check("how many molecules are in a drop", ("N_A * mol", "")))


@pytest.mark.parametrize(
    ("question", "calc", "unit", "shown"),
    [
        ("a charge of 3 x 10^-6 C in a field of 2 x 10^4 N/C, force", "3 uC * 2e4 N/C", "N",
         "0.06 N"),
        ("a 3 uC charge in a field of 2e4 N/C, force", "3e-6 C * 2e4 N/C", "N", "0.06 N"),
        ("a wire 0.5 m long, its length in mm", "500 mm", "mm", "500 mm"),
    ],
)  # fmt: skip
def test_the_same_quantity_with_another_prefix(
    question: str, calc: str, unit: str, shown: str
) -> None:
    assert _value(_check(question, (calc, unit))) == shown


@pytest.mark.parametrize("calc", ["3 mC * 2e4 N/C", "3 C * 2e4 N/C", "4 uC * 2e4 N/C"])
def test_another_quantity_is_still_refused(calc: str) -> None:
    q = "a charge of 3 x 10^-6 C in a field of 2 x 10^4 N/C, force"
    assert _refused(_check(q, (calc, "N")))


# ---- 4. class mentions -----


@pytest.mark.parametrize(
    "question",
    [
        "In a class 30 students took a test and 6 failed. What percent passed?",
        "In a class 12 students sat a test and 3 failed. What percent passed?",
    ],
)
def test_a_count_of_students_is_not_a_class_mention(question: str) -> None:
    total, failed = (30, 6) if "30" in question else (12, 3)
    calc = f"({total} - {failed}) / {total} * 100"
    assert _value(_check(question, (calc, ""))) == ("80" if total == 30 else "75")


# ---- 5. standard form -----


@pytest.mark.parametrize(
    ("question", "calc", "shown"),
    [
        ("Write 3400 in standard form", "3400", "3.4 × 10^3"),
        ("Write 345600 in scientific notation", "345600", "3.456 × 10^5"),
        ("Write 0.00052 in standard form", "0.00052", "5.2 × 10^-4"),
        ("Write 7 in standard form", "7", "7"),
    ],
)
def test_standard_form_when_the_question_asks(question: str, calc: str, shown: str) -> None:
    checked = _check(question, (calc, ""))
    assert _value(checked) == shown
    assert checked is not None and checked.answer == f"It is {shown}."


def test_a_whole_number_is_still_shown_in_full_otherwise() -> None:
    assert _value(_check("double 1700", ("2 * 1700", ""))) == "3400"


# ---- 6. grade mentions in prose -----


@pytest.mark.parametrize(
    "text",
    [
        "Class 10 learners meet this idea first.",
        "This is taught in grade 9.",
        "कक्षा 11 में यह पढ़ाया जाता है।",
    ],
)
def test_a_grade_mention_stays_in_prose(text: str) -> None:
    assert scrub_text(text, set()) == text


@pytest.mark.parametrize(
    "text",
    ["A class 30 students wide.", "Class 12 students sat the test.", "It was found in class 1911."],
)
def test_a_count_or_a_large_number_is_still_removed_from_prose(text: str) -> None:
    assert scrub_text(text, set()) == ""


# ---- two unit errors found on the way -----


def test_the_electron_volt_has_the_right_size() -> None:
    assert evaluate("1 eV").value == Fraction(1602176634, 10**28)
    assert evaluate("1 eV").dim == evaluate("1 J").dim


@pytest.mark.parametrize(
    ("litres", "cubic"),
    [("1 L", "1 dm^3"), ("1 L", "1000 cm^3"), ("1 mL", "1 cm^3"), ("1 kL", "1 m^3")],
)
def test_a_litre_is_a_volume(litres: str, cubic: str) -> None:
    assert evaluate(litres) == evaluate(cubic)


def test_a_volume_in_litres_from_centimetres() -> None:
    q = "a box 20 cm by 10 cm by 5 cm, how many litres does it hold"
    assert _value(_check(q, ("20 cm * 10 cm * 5 cm", "L"))) == "1 L"


# ---- 7. a decimal before "mole" is not "one mole" -----

_MOLES_Q = "How many moles are in 4 g of hydrogen gas H2?"


def test_a_decimal_before_mole_is_not_freed() -> None:
    spec = AnswerSpec.model_validate(
        {
            "nudge": "What do you think?",
            "answer": "It is {v1}, close to 4.1 moles.",
            "steps": [
                {
                    "say": "Hydrogen gas is 4.1 moles per 4 g, roughly.",
                    "calc": "4 g / (2 * M_H)",
                    "value_slot": "v1",
                    "unit": "mol",
                }
            ],
            "follow_ups": ["Try 4.1 moles of it next."],
        }
    )
    checked = check_spec(spec, _MOLES_Q)
    assert checked is not None
    shown = [checked.answer, *(s.say for s in checked.steps), *checked.follow_ups]
    assert "4." not in " ".join(shown)


@pytest.mark.parametrize(
    "sentence",
    [
        "There are 0.1 moles here.",
        "There are 6.1 moles here.",
        "There are 21 moles here.",
        "It is 2,1 moles.",
        "It is 10^1 moles.",
    ],
)
def test_only_a_whole_one_mole_is_free(sentence: str) -> None:
    assert _clean_text(sentence, {}, {"6", "2", "0"}, _ONE_MOLE) == ("", False, True)


@pytest.mark.parametrize("sentence", ["Take 1 mole.", "Take one mole of it."])
def test_one_mole_is_still_free(sentence: str) -> None:
    assert _clean_text(sentence, {}, set(), _ONE_MOLE)[0] == sentence


# ---- 8. prose: only "class N" / "grade N", with no unit or number word after -----


@pytest.mark.parametrize(
    "text",
    [
        "Use a standard 9 V battery.",
        "At standard 1 atm, water boils.",
        "Standard 12 kg sacks are sold.",
        "A class 2 laser is safe.",
        "Use a standard 12 V battery.",
        "A class 3 lever has 5 parts.",
        "This grade 5 steel holds 9 tonnes.",
        "A class 10 sample weighs 4 kg.",
        "Standard 2 is where you meet it.",
        "In std 8 you learn this.",
        "It grows by class 9 volts.",
        "Grade 5 kg sacks are sold.",
        "Grade 9 percent of it is water.",
        "In grade 3 years you grow.",
        "Class 2 hundred of them came.",
        "Class 9 kids",
    ],
)
def test_a_number_that_is_not_a_class_stays_stray_in_prose(text: str) -> None:
    assert scrub_text(text, set()) == ""


@pytest.mark.parametrize(
    "text",
    [
        "Class 10 learners meet this idea first.",
        "This is taught in grade 9.",
        "You reach this in grade 12th.",
        "In class 9 you study motion.",
    ],
)
def test_a_plain_class_or_grade_stays_in_prose(text: str) -> None:
    assert scrub_text(text, set()) == text


# ---- 9. a given number carries only the unit written next to it -----

_FALL = "A 1 kg mass falls 20 m. "
_MOON = "A 2 kg ball falls 20 m on the Moon. How fast is it at the bottom?"


@pytest.mark.parametrize(
    ("question", "calc", "unit"),
    [
        (_FALL + "Speed?", "sqrt(2 * g_earth * 20 m) * (1 kg / 1 g)", "m/s"),
        (_FALL + "Speed?", "sqrt(2 * g_earth * 20 m) * (1 km / 1 mm)", "m/s"),
        (_FALL + "Energy?", "20 m * g_earth * 1 kg * (1 cal / 1 J)", "J"),
        (_FALL + "Energy?", "20 m * g_earth * 1 kg * (1 eV / 1 J)", "J"),
        (_FALL + "Energy?", "20 m * 1 m / 1 s^2 * 1 kg * (1 atm / 1 Pa) / 10000", "J"),
        ("one ball falls 20 m, how long does it take?",
         "sqrt(2 * 20 m / g_earth) * (1 day / 1 s)", "s"),
        ("Which one falls faster, a ball from 20 m?",
         "sqrt(2 * 20 m / g_earth) * (1 day / 1 s)", "s"),
        ("A 1 kg ball falls 20 m on the Moon. Speed?",
         "sqrt(2 * 20 m * 1 m / 1 s^2 * 1.6)", "m/s"),
        ("A 1 kg ball falls 20 m on the Moon. Speed?",
         "sqrt(2 * 20 m * 1 m / 1 s / 1 s * 8 / 5)", "m/s"),
        ("A 1 kg mass sits 1 m up. g_earth?", "1 kg * 1 m * g_earth * (1 day / 1 s)", "J"),
        ("A 1 kg mass sits 1 m up. Energy?", "1 kg * 1 m * g_earth * (1 km / 1 mm)", "J"),
        (_MOON, "sqrt(2 * 20 m * 2 m/s^2 * 4 / 5)", "m/s"),
        ("two balls fall for 3 s, how far", "2 m/s^2 * (3 s)^2", "m"),
        ("a 3 by 4 m room, 2 people. area?", "3 m * 4 m * 2 s / (1 s)", "m^2"),
    ],
)  # fmt: skip
def test_a_given_number_cannot_take_another_unit(question: str, calc: str, unit: str) -> None:
    assert _refused(_check(question, (calc, unit)))


@pytest.mark.parametrize(
    ("question", "calc", "unit", "shown"),
    [
        ("convert 36 km/h to m/s", "36 km/h", "m/s", "10 m/s"),
        ("a car at 36 kmph, its speed in m/s", "36 km/h", "m/s", "10 m/s"),
        ("it goes 36 kilometres per hour, in m/s", "36 km/h", "m/s", "10 m/s"),
        ("a car goes 100 metres in 20 seconds, speed", "100 m / 20 s", "m/s", "5 m/s"),
        ("a 12-volt battery across 4 ohms, current", "12 V / 4 ohm", "A", "3 A"),
        ("a 12V battery across a 4Ω resistor, current", "12 V / 4 ohm", "A", "3 A"),
        ("mass is two kilograms, g is 10 m/s², weight", "2 kg * 10 m/s^2", "N", "20 N"),
        ("a 3 µF capacitor at 10 V, charge", "3 uF * 10 V", "uC", "30 uC"),
        ("a force of 6 N acts on 2 kg, acceleration in m s^-2", "6 N / 2 kg", "m s^-2", ""),
        ("momentum 6 kg m/s and mass 2 kg, speed", "6 kg*m/s / 2 kg", "m/s", "3 m/s"),
        ("g = 9.8 m s^-2, speed after 2 s from rest", "9.8 m/s^2 * 2 s", "m/s", "19.6 m/s"),
        ("a 2 kW heater runs 3 h per day for 30 days, energy", "2 kW * 3 h * 30", "kWh",
         "180 kWh"),
        ("a 2 M solution, moles in 3 L", "2 mol/L * 3 L", "mol", "6 mol"),
        ("a gas at 300 K and 27 degrees C, the sum", "27 K + 300 K", "K", "327 K"),
        ("a rod 5 m long moves in 2 s, speed", "500 cm / 2 s", "m/s", "2.5 m/s"),
        ("a rod 5 m long moves in 2 s, speed", "5000 mm / 2 s", "m/s", "2.5 m/s"),
        ("hypotenuse of 3 and 4", "sqrt((3 m)^2 + (4 m)^2)", "m", "5 m"),
    ],
)  # fmt: skip
def test_the_unit_written_with_the_number_is_accepted(
    question: str, calc: str, unit: str, shown: str
) -> None:
    if not shown:  # "m s^-2" is not a display unit; show it the calculator's way
        unit, shown = "m/s^2", "3 m/s^2"
    assert _value(_check(question, (calc, unit))) == shown


@pytest.mark.parametrize(
    ("question", "calc", "unit"),
    [
        (_FALL + "Speed?", "sqrt(2 * g_earth * 20 m)", "m/s"),
        ("a 2 kg ball is lifted 5 m. energy per kg?", "2 kg * g_earth * 5 m / 2 kg", "J/kg"),
    ],
)
def test_the_plain_sum_on_the_same_questions(question: str, calc: str, unit: str) -> None:
    checked = _check(question, (calc, unit))
    if "per kg" in question:  # the mass cancels, so only the set-up is shown (unchanged)
        assert _refused(checked)
    else:
        assert _value(checked) == "19.8 m/s"


# ---- 10. Hz and rpm are not radians without 2 * pi -----


@pytest.mark.parametrize(
    ("question", "calc", "unit"),
    [
        ("A wheel spins at 2 Hz. Angular speed?", "2 Hz", "rad/s"),
        ("A wheel spins at 2 Hz. Angular speed?", "pi * 2 Hz", "rad/s"),
        ("a 2 Hz wheel; angular speed?", "120 rpm", "rad/s"),
        ("A wheel spins at 120 rpm. Angular speed?", "2 Hz", "rad/s"),
        ("A wheel spins at 120 rpm. Angular speed?", "120 rpm", "deg/s"),
    ],
)
def test_turns_are_not_radians(question: str, calc: str, unit: str) -> None:
    assert _refused(_check(question, (calc, unit)))


@pytest.mark.parametrize("calc", ["2 * pi * 2 Hz", "2 Hz * 2 * pi", "pi * 2 * 2 Hz"])
def test_turns_times_two_pi_are_radians(calc: str) -> None:
    q = "A wheel spins at 2 Hz. Angular speed?"
    assert _value(_check(q, (calc, "rad/s"))) == "12.57 rad/s"


def test_the_two_pi_may_come_in_a_later_step() -> None:
    q = "A wheel spins at 2 Hz. Angular speed?"
    checked = _check(q, ("2 Hz", "Hz"), ("v1 * 2 * pi", "rad/s"))
    assert _value(checked, "v2") == "12.57 rad/s"
    assert _refused(_check(q, ("2 Hz", "Hz"), ("v1", "rad/s")))


def test_rpm_given_and_asked_in_hz_takes_the_as_asked_path() -> None:
    checked = _check("a wheel turns at 120 rpm, frequency?", ("2 Hz", "Hz"))
    assert _value(checked) == "2 Hz"


# ---- 11. standard form only for a number -----


@pytest.mark.parametrize(
    "question",
    [
        "Write the quadratic in standard form and add 7 and 8",
        "Write x^2 - 5x + 6 = 0 in standard form and add 7 and 8",
        "Write 2x + 7 = 8 in standard form",
        "Write the complex number 7 + 8i in standard form",
    ],
)
def test_standard_form_of_an_expression_leaves_numbers_plain(question: str) -> None:
    assert _value(_check(question, ("7 + 8", ""))) == "15"


@pytest.mark.parametrize(
    "question",
    [
        "Express 15 in standard form",
        "What is the standard form of 15?",
        "Add 7 and 8 and give your answer in standard form",
        "Add 7 and 8 and write it in scientific notation",
    ],
)
def test_standard_form_of_a_number(question: str) -> None:
    calc = "15" if "15" in question else "7 + 8"
    assert _value(_check(question, (calc, ""))) == "1.5 × 10^1"


# ---- the added units, checked against their definitions -----


@pytest.mark.parametrize(
    ("unit", "same"),
    [
        ("kWh", "3600000 J"),
        ("mA", "0.001 A"),
        ("pF", "0.000000000001 F"),
        ("MeV", "1000000 eV"),
        ("kcal", "4184 J"),
        ("rpm", "1/60 Hz"),
        ("uL", "0.000001 L"),
        ("kohm", "1000 ohm"),
        ("atm", "101325 Pa"),
    ],
)
def test_the_size_of_an_added_unit(unit: str, same: str) -> None:
    number, base = same.split()
    top, _, bottom = number.partition("/")
    factor = Fraction(top) / Fraction(bottom or 1)
    one, other = evaluate(f"1 {unit}"), evaluate(f"1 {base}")
    assert one.value == factor * other.value and one.dim == other.dim


@pytest.mark.parametrize(
    ("question", "calc", "unit", "shown"),
    [
        ("specific heat 4200 J/kg K, mass 2 kg, rise 5 K. heat?", "4200 J/kg/K * 2 kg * 5 K",
         "J", "42000 J"),
        ("specific heat 4200 J/(kg K), mass 2 kg, rise 5 K. heat?", "4200 J/kg/K * 2 kg * 5 K",
         "J", "42000 J"),
        ("specific heat 4200 J/kg°C, mass 2 kg, rise 5 °C. heat?", "4200 J/kg/K * 2 kg * 5 K",
         "J", "42000 J"),
        ("R = 8 J/mol K, T = 300 K, n = 2 mol. find nRT", "2 mol * 8 J/mol/K * 300 K",
         "J", "4800 J"),
        ("density 8 g/cm3, volume 2 cm3. mass?", "8 g/cm^3 * 2 cm^3", "g", "16 g"),
        ("a = 5 m/s2 for 2 s from rest, speed?", "5 m/s^2 * 2 s", "m/s", "10 m/s"),
        ("a standard 12 V battery drives 3 A; power?", "12 V * 3 A", "W", "36 W"),
    ],
)  # fmt: skip
def test_common_spellings_of_a_written_unit(
    question: str, calc: str, unit: str, shown: str
) -> None:
    assert _value(_check(question, (calc, unit))) == shown
