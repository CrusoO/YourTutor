"""The number check for the answer lane (ADR 0006, slice S4). Correctness-critical.

Rule: no number on screen that our code did not compute. The model sets a problem up; this module
works every number out again and fills the slots. With no AI mark on answers, this check is what
stands in for one.

For each step with a `calc`: the expression is evaluated by `answer_calc` (exact fractions, units
as dimension vectors). The result must have the dimension of the step's `unit`. The shown value is
the result converted to that unit and rounded to 4 significant figures, but no digit of its whole
part is rounded away (below a million; above that it is written as a × 10^n). A step that fails is
dropped, and so is any later step that needed its value.

When there is working, the `answer` line must carry the slot of the LAST calculation and of every
other result no later calculation used. It may also cite a value of the working only when that is a
different kind of quantity from the final one (a resistance in ohm, then a current in A). A step
that only repeats an earlier value fails (unless a later calc reads it, or it shows the value in
another unit), and so does a unit conversion done by hand. A step that only writes down one of the
question's numbers need not be cited. A step that reads only table constants (a molar mass) is kept
when a later calc reads it and the answer line does not cite it.

Then every digit in the text we would show must be accounted for. A number is allowed when it is
a filled slot, or one the learner typed in the question, or one in a fact card the answer cites
(S10). The answer line may also repeat the value of a slot cited in the same sentence. A step's
`say` may also name its own calc's numbers, the values that calc reads and its own value. Any
other sentence with a number in it is removed (a year, a constant, a made-up figure). A unit
written after a slot is dropped when it repeats the value's own unit; a different unit removes the
sentence, and "%" stays only on a value that was multiplied by 100.
If the main `answer` depended on a number that could not be checked, or nothing is left of it, the
result is `numbers_unchecked`: the steps without numbers and no answer line, so the screen can say
"I could not check the numbers for this one. Here is how to set it up."
"""

from __future__ import annotations

import math
import re
import unicodedata
from collections.abc import Callable
from dataclasses import dataclass, field, replace
from decimal import ROUND_HALF_UP, Decimal
from fractions import Fraction

from app.explain.answer_calc import (
    NAMED_COUNTS,
    PURE_NUMBERS,
    ZERO,
    CalcError,
    Dim,
    Grounding,
    Quantity,
    angle_power,
    constants_used,
    counts_chance,
    counts_named_in,
    depends_on_given,
    dmul,
    evaluate,
    literals,
    negated_literals,
    negated_powers,
    parse_unit_text,
    pure_mixes,
    slots_used,
    times_hundred,
    unit_factor,
)
from app.explain.answer_formulas import (
    answer_contradicts_table,
    step_confuses_layout,
)
from app.explain.answer_spec import SLOT, AnswerSpec
from app.explain.number_words import (
    hindi_numbers,
    hindi_words_to_digits,
    romanised_hindi_numbers,
    words_to_digits,
)
from app.factory.kernel.constants import atomic_mass, constant
from app.factory.kernel.exact import Reject

SIG_FIGS = 4
_DIGIT = re.compile(r"\d")
_SENTENCE = re.compile(r"(?<=[.!?।])\s+")
# A number written with group commas, read as ONE number. Indian: the last group has 3 digits and
# the ones before it 2 each ("1,20,000", "12,50,000"). Western: 3 each ("1,200,000"). With a space
# after a comma ("1, 20, 30") or a short last group ("(1,20)") it is a list.
_GROUPED = r"(?:\d{1,2}(?:,\d{2})+,\d{3}|\d{1,3}(?:,\d{3})+)(?!\d)"
_GROUPED_NUMBER = re.compile(rf"(?<![\d.]){_GROUPED}")
# A number as written in text: digits glued to letters count ("Ans48"), so do ".5", a leading sign
# ("-12" is not 12) and the vulgar fractions. Not counted: an exponent of a unit (m^2), and the
# digits of a chemical formula or a variable name (masked first, see `_MASK`).
_NUMBER = re.compile(
    r"(?<![\d^_])(?<!\*\*)(?<!\^-)(?<!\^−)"
    r"(?:(?<![\w)\]])[-−])?"
    rf"(?:(?:{_GROUPED}|\d+)(?:\.\d+)?|\.\d+|[½¼¾⅐-⅞↉])"
    r"(?:\s*(?:×|x|\*)\s*10\s*\^?\s*[-−]?\d+|[eE][-+−]?\d+)?"
)
# H2O, CO2, Ca(OH)2, H2SO4 and a variable such as x1: digits that are part of a name, not a number.
_MASK = re.compile(r"\b(?=[A-Za-z()]*\d)(?:[A-Z][a-z]?\d*|\([A-Za-z\d]+\)\d*)+\b|\b[a-z]\d{1,2}\b")
# "one" is everywhere in teaching prose ("one idea"); it counts only before a unit word.
_ONE_UNIT = re.compile(
    r"\bone\b(?!\s+(?:mole|metre|meter|second|hour|minute|gram|kilogram|litre|liter|ampere|ohm|"
    r"volt|newton|joule|watt|degree|percent|hundred|thousand|half|kg|cm|mm|km|m|g|s|A|V|W|J|N)\b)",
    re.IGNORECASE,
)
SLOT_NAME = re.compile(r"\bv[1-9]\b")
_SUPERSCRIPT = str.maketrans("⁰¹²³⁴⁵⁶⁷⁸⁹", "0123456789")


@dataclass
class CheckedStep:
    say: str
    value: str | None = None
    setup: str | None = (
        None  # "4 ohm + 6 ohm = 10 ohm": the sum as our code read it, so a wrong set-up shows
    )


@dataclass
class CheckedAnswer:
    answer: str
    steps: list[CheckedStep] = field(default_factory=list)
    nudge: str = ""
    check_question: str | None = None
    follow_ups: list[str] = field(default_factory=list)
    numbers_unchecked: bool = False
    topic_guess: str | None = None
    computed: dict[str, str] = field(default_factory=dict)  # slot -> shown value (for tests)
    answer_values: list[str] = field(default_factory=list)  # what filled the answer line's slots
    answer_percents: list[bool] = field(default_factory=list)  # "%" follows that slot, one each
    # every number our code worked out, also from a step that was dropped or a slot later
    # overwritten: none of them may show anywhere once the answer is held back
    held_numbers: set[str] = field(default_factory=set)


# The question asks for a NUMBER written as a × 10^n. "Write the quadratic in standard form" is
# about an expression, so "standard form" counts only next to a number. "Scientific notation" and
# "give your answer in ..." are always about numbers.
_STANDARD_ALWAYS = re.compile(
    r"\bscientific\s+(?:form|notation)\b|\banswer\s+in\s+standard\s+(?:form|notation)\b",
    re.IGNORECASE,
)
_STANDARD_OF_NUMBER = re.compile(
    r"\bstandard\s+(?:form|notation)\s+(?:of\s+|:\s*)[-−]?\d"  # "standard form of 3400"
    r"|(?<![\w^.])\d[\d,.]*(?:\s*[x×*]\s*10\s*\^\s*[-−]?\d+)?(?:\s+[A-Za-z/]+(?:\^\d)?)?,?"
    r"\s+(?:in|into|to)\s+standard\s+(?:form|notation)\b",  # "3400 m in standard form"
    re.IGNORECASE,
)
# An equation or an expression in a letter: then a digit before "in standard form" is part of it.
_EXPRESSION = re.compile(r"=|\b\d*[xy](?:\^|\b(?!\s*10\b))|\b\d+i\b")


def _wants_standard_form(question: str) -> bool:
    if _STANDARD_ALWAYS.search(question):
        return True
    return bool(_STANDARD_OF_NUMBER.search(question)) and not _EXPRESSION.search(question)


def format_standard(value: Fraction | float) -> str:
    """`3.4 × 10^3`. All the digits of an exact value of up to 12 digits are kept (the learner is
    rewriting a number, not rounding it); otherwise 4 significant figures. 1 to 10 stays plain."""
    if isinstance(value, Fraction):
        dec = Decimal(value.numerator) / Decimal(value.denominator)
        exact = Fraction(dec) == value and len(dec.normalize().as_tuple().digits) <= 12
    else:
        dec, exact = Decimal(repr(float(value))), False
    if dec == 0:
        return "0"
    if not exact:
        dec = dec.quantize(Decimal(1).scaleb(dec.adjusted() - (SIG_FIGS - 1)), ROUND_HALF_UP)
    exponent = dec.adjusted()
    mantissa = f"{dec.scaleb(-exponent).normalize():f}"
    return mantissa if exponent == 0 else f"{mantissa} × 10^{exponent}"


def format_value(value: Fraction | float) -> str:
    """The value to 4 significant figures, half up, no trailing zeros; scientific when it is very
    large or very small. Below a million no digit of the whole part is rounded away (12345.6 is
    12346)."""
    if isinstance(value, Fraction) and value.denominator == 1 and abs(value.numerator) < 10**9:
        return str(value.numerator)  # an exact whole number is shown in full: 2^10 is 1024
    dec = (
        Decimal(value.numerator) / Decimal(value.denominator)
        if isinstance(value, Fraction)
        else Decimal(repr(float(value)))
    )
    if dec == 0:
        return "0"
    exponent = dec.copy_abs().adjusted()
    place = exponent - (SIG_FIGS - 1)
    quantum = Decimal(1).scaleb(min(place, 0) if exponent < 6 else place)
    rounded = dec.quantize(quantum, rounding=ROUND_HALF_UP)
    if rounded.copy_abs().adjusted() != exponent:  # 9.996 became 10.0
        exponent += 1
    if exponent >= 6 or exponent <= -4:
        mantissa = rounded.scaleb(-exponent).quantize(Decimal(1).scaleb(-(SIG_FIGS - 1)))
        text = f"{mantissa.normalize():f}"
        return f"{text} × 10^{exponent}"
    text = f"{rounded:f}"
    if "." in text:
        text = text.rstrip("0").rstrip(".")
    return text


_SYMBOL = {
    "g_earth": "g",
    "R_gas": "R",
    "c_light": "c",
    "N_A": "N(A)",
    "e_charge": "e",
    "h_planck": "h",
    "G_grav": "G",
    "F_faraday": "F",
    "V_molar_stp": "V(m)",
    "K_celsius_offset": "T(0)",
}
_NAMED = re.compile(r"\b(?:M_[A-Z][a-z]?|[A-Za-z]+(?:_[A-Za-z]+)+)\b")
_SUPER = {"2": "²", "3": "³", "-1": "⁻¹", "-2": "⁻²", "-3": "⁻³"}


def _pretty(text: str) -> str:
    """Learner-facing signs: √ for sqrt, ² for ^2 and so on; other powers keep the ^."""
    text = text.replace("sqrt(", "√(")
    return re.sub(r"\^(-?[23]|-1)(?![\d.])", lambda m: _SUPER[m.group(1)], text)


# Turns per second or minute, and the factor that makes them radians.
_TURNS = re.compile(r"(?<![A-Za-z_])(?:rpm|[kMmunp]?Hz)(?![A-Za-z_])")
# the 2 of 2 * pi is bare: in "pi * 2 Hz" it is the frequency
_TWO_PI = re.compile(r"(?<![\w.])2\s*\*\s*pi\b|\bpi\s*\*\s*2(?![\w.])(?!\s*[A-Za-z])")


def _const_text(name: str) -> tuple[str, str] | None:
    """(the symbol, `value unit`) for a named constant of our table, or None."""
    try:
        if name.startswith("M_"):
            return f"M({name[2:]})", f"{atomic_mass(name[2:])} g/mol"
        const = constant(name)
    except Reject:
        return None
    mantissa, _, power = const.value.partition("e")
    value = f"{mantissa} × 10^{int(power)}" if power else mantissa
    unit = const.unit.replace("*", "·")
    return _SYMBOL.get(name, name), f"{value} {unit}"


def _readback(calc: str, shown: dict[str, str], value: str) -> str:
    """The calculation as our code ran it, with earlier results filled in: `12 V / 8 ohm = 1.5 A`.
    Rendered from the `calc` expression, never from the model's own words. A named constant is
    shown by its symbol with its value (`g (9.8 m/s²)`); a molar mass is listed after the sum."""

    def filled(match: re.Match[str]) -> str:
        value = shown.get(match.group(0))
        if value is None:
            return match.group(0)
        compound = " " in value or "×" in value or value.endswith("%")
        divided = calc[: match.start()].rstrip().endswith("/")
        raised = calc[match.end() :].lstrip().startswith("^")
        if (divided and compound) or (raised and (compound or value.startswith("-"))):
            return f"({value})"  # "1 ÷ (7.95 × 10^-4 s)", "(5 m)²"
        return value

    text = SLOT_NAME.sub(filled, calc)
    text = re.sub(r"₹\s*(\d+(?:\.\d+)?)", r"\1 rupees", text)
    masses: dict[str, str] = {}

    def name(match: re.Match[str]) -> str:
        if match.group(0) in NAMED_COUNTS:
            return str(NAMED_COUNTS[match.group(0)][0])
        info = _const_text(match.group(0))
        if info is None:
            return match.group(0)
        symbol, shown_value = info
        if match.group(0).startswith("M_"):
            masses[symbol] = shown_value
            return symbol
        return f"{symbol} ({shown_value})"

    text = _NAMED.sub(name, text)
    text = re.sub(r"\bfactorial\((\d+)\)", r"\1!", text)
    text = re.sub(r"\b(gcd|lcm|nCr|nPr)\(", lambda m: _FUNCTION_SIGNS[str(m.group(1))] + "(", text)
    text = text.replace(" * ", " × ").replace(" / ", " ÷ ")
    out = f"{text} = {value}"
    if masses:
        out += ", where " + ", ".join(f"{k} = {v}" for k, v in masses.items())
    return _pretty(out)


_DEGREE_UNITS = {"deg": " deg", "degree": " deg", "degrees": " deg", "°": "°"}
_FUNCTION_SIGNS = {"gcd": "HCF", "lcm": "LCM", "nCr": "C", "nPr": "P"}
# Words a model writes in `unit` for a plain number. The number is shown bare: the word is not ours.
_COUNT_LABELS = frozenset(
    "atoms molecules ions electrons particles students people ways ph".split()
)
_PERCENT_UNITS = ("%", "percent")
_MONEY_UNITS = ("₹", "rupee", "rupees", "Rupee", "Rupees", "Rs", "INR")


def _spaced_unit(unit: str) -> str:
    """ "kg m/s" is kg*m/s. A space after a "/" ("J/kg K") is ambiguous and left to fail."""
    text = re.sub(r"\s*([/*^])\s*", r"\1", unit)
    return text if re.search(r"/.*\s", text) else re.sub(r"\s+", "*", text)


def _show(
    q: Quantity, unit: str, standard: bool = False, angle: bool = False, hundred: bool = False
) -> str | None:
    """`3 A` for the quantity in the declared unit, or None when the unit does not fit. An angle
    (`angle`) is shown in degrees or radians only, and only an angle is shown in degrees."""
    if unit in _DEGREE_UNITS:
        if not angle:
            return None
        return format_value(float(q.value) / (math.pi / 180)) + _DEGREE_UNITS[unit]
    if angle and unit != "rad":
        return None
    unit = unit.strip()
    sign = ""
    if unit in _PERCENT_UNITS:  # only a value our code multiplied by 100 is a percentage
        if not hundred or q.dim != ZERO:
            return None
        unit, sign = "", "%"
    elif unit.lower() in _COUNT_LABELS and q.dim == ZERO:
        unit = ""
    elif unit in _MONEY_UNITS:
        unit = "rupees"
    names = [re.sub(r"\^-?\d$", "", n) for n in re.split(r"[*/]", _spaced_unit(unit))]
    if len(names) != len(set(names)):
        return None  # "m m" is m^2 written so that it reads as something else
    try:
        factor, dim = parse_unit_text(_spaced_unit(unit)) if unit else (Fraction(1), q.dim)
    except CalcError:
        return None
    if dim != q.dim or (not unit and q.dim != ZERO):
        return None
    value = q.value / factor if isinstance(q.value, Fraction) else q.value / float(factor)
    if isinstance(value, float) and not math.isfinite(value):
        return None
    text = format_standard(value) if standard else format_value(value)
    return f"{text}{sign} {unit}".strip()


def _ungrouped(text: str) -> str:
    """ "Rs 1,20,000" as "Rs 120000", so that no part of it is read as a number of its own."""
    return _GROUPED_NUMBER.sub(lambda m: m.group().replace(",", ""), text)


_SUPER_RUN = re.compile(r"(⁻?)([⁰¹²³⁴⁵⁶⁷⁸⁹]+)")
# A power: the letters just before the sign tell a unit (m^2, s^-2: not a number) from a variable
# or a plain base (x^12, 2^12, 10^48: the exponent is a number to account for).
_POWER = re.compile(r"([A-Za-z]*)\s*(?:\^|\*\*)\s*\(?\s*([-−]?\d+)")
_ORDINALS = {
    "first": 1, "second": 2, "third": 3, "fourth": 4, "fifth": 5, "sixth": 6, "seventh": 7,
    "eighth": 8, "ninth": 9, "tenth": 10, "eleventh": 11, "twelfth": 12, "thirteenth": 13,
    "fourteenth": 14, "fifteenth": 15, "sixteenth": 16, "seventeenth": 17, "eighteenth": 18,
    "nineteenth": 19, "twentieth": 20,
}  # fmt: skip
# the parts of a whole: half, quarter, third ... twentieth, hundredth, thousandth
_PARTS = {"half": 2, "halves": 2, "quarter": 4, "hundredth": 100, "thousandth": 1000} | {
    word: n for word, n in _ORDINALS.items() if n >= 3
}
_PART = (
    r"(?:half|halves|quarters?|(?:"
    + "|".join(sorted((w for w in _PARTS if w not in ("half", "halves", "quarter")), key=len))
    + r")s?)"
)
_NUMBER_WORD_VALUE = {"a": 1, "an": 1, "one": 1, "two": 2, "three": 3, "four": 4, "five": 5,
                      "six": 6, "seven": 7, "eight": 8, "nine": 9, "ten": 10}  # fmt: skip
_COUNT_WORD = "(?:" + "|".join(_NUMBER_WORD_VALUE) + ")"


def _part_of(word: str) -> int:
    """The n of "a nth": half is 2, twelfth is 12."""
    word = word.lower()
    return _PARTS.get(word) or _PARTS[word.removesuffix("s").replace("halve", "half")]


# Every fraction word, in any wording ("half the time", "one-half", "a third", "two thirds"): what
# a held-back value may be said as.
_FRACTION_ANY = re.compile(rf"\b(?:({_COUNT_WORD})[\s-]+)?({_PART})\b", re.IGNORECASE)
_PERCENT_OF = re.compile(
    r"(\d+(?:\.\d+)?)\s*(?:%|per\s*cent|percent|\u092a\u094d\u0930\u0924\u093f\u0936\u0924)",
    re.IGNORECASE,
)
# A fraction word is a value only where something says so: "is a third", "by a quarter", "than a
# half", or with a number word before it ("one-half", "two thirds"). "A third idea" and "a
# quarter turn" are not numbers (review round 3, findings 3 and 7).
_NOT_A_NOUN = (
    r"(?!\s+(?:idea|turn|law|step|way|part|person|time|row|place|of\s+(?:the\s+)?(?:way|turn)))"
)
_FRACTION_WORD = re.compile(
    r"\b(?:is|are|be|was|were|equals?|about|only|just|roughly|exactly|nearly|almost|than|by|to|at|"
    rf"becomes?|reach(?:es)?|left|drops?|falls?|rises?|grows?|reduced|increased|decreased)\s+"
    rf"{_COUNT_WORD}[\s-]+({_PART})\b{_NOT_A_NOUN}"
    rf"|\b(?:one|two|three|four|five|six|seven|eight|nine|ten)[\s-]+({_PART})\b{_NOT_A_NOUN}"
    r"|\b(?:is|are|be|equals?|was|exactly|about|only|just|roughly)\s+(half)\b"
    r"(?!\s+(?:of|the|an?|as|way|past|term|life))",
    re.IGNORECASE,
)
_SCALE_VALUES = {"lakh": 10**5, "crore": 10**7, "million": 10**6, "billion": 10**9,
                 "trillion": 10**12, "score": 20}  # fmt: skip
_SCALE_WORD = re.compile(
    r"(?<![\w.])(\d{1,30}(?:\.\d{1,30})?|an?)\s+(lakh|crore|million|billion|trillion)s?\b"
    r"|(?<![\w.])(\d{1,30}|an?)\s+(score)s?\b(?=\s*(?:[.,;:!?)]|$|and\b|or\b))",
    re.IGNORECASE,
)
# "x to the twelfth", "raised to the fifteenth power": an ordinal that is a power. "go to the
# third step" is not one, so the base must be a letter, digit or bracket, or "power" must follow.
_ORDINAL_POWER = re.compile(
    rf"(?:(?<![A-Za-z])[A-Za-z]|\d|\)|raised)\s+to\s+the\s+({'|'.join(_ORDINALS)})\b"
    r"(?=\s+power\b|\s*[.,;:!?)]|\s*$)",
    re.IGNORECASE,
)
# "the fourth metre": an ordinal right before a unit
_ORDINAL_UNIT = re.compile(
    rf"\b({'|'.join(_ORDINALS)})\s+(?:metres?|meters?|grams?|litres?|liters?|joules?|ohms?|volts?|"
    r"amperes?|newtons?|moles?|kg|cm|mm|km)\b",
    re.IGNORECASE,
)
_FOLD_VALUES = {
    "two": 2, "three": 3, "four": 4, "five": 5, "six": 6, "seven": 7, "eight": 8, "nine": 9,
    "ten": 10, "eleven": 11, "twelve": 12, "fifteen": 15, "twenty": 20, "thirty": 30,
    "forty": 40, "fifty": 50, "hundred": 100, "thousand": 1000,
}  # fmt: skip
_FOLD = re.compile(rf"\b({'|'.join(_FOLD_VALUES)})[\s-]?fold\b", re.IGNORECASE)
_ROMAN = re.compile(
    r"(?<![\w.])((?=[IVXLCDM]{2,}(?![\w]))M{0,3}(?:CM|CD|D?C{0,3})(?:XC|XL|L?X{0,3})(?:IX|IV|V?I{0,3}))"
    r"(?![\w])"
)
_ROMAN_VALUES = {"I": 1, "V": 5, "X": 10, "L": 50, "C": 100, "D": 500, "M": 1000}
_NOT_ROMAN = frozenset({"DC", "CD", "MC", "CC", "MM", "MD", "DM", "CM", "MIX", "XL", "XXL", "LI"})
# a letter and two or more digits stuck together (V48, y48): not a formula such as C12H22O11, which
# has several groups, and not the few well-known labels
_LETTER_DIGITS = re.compile(r"(?<![\w^_])([A-Za-z][a-z]?)(\d{2,})(?![\w(])")
_KNOWN_LABELS = frozenset({"B12", "C14", "C60", "U235", "U238"})
_SMALL_MULTIPLE = {"twice": "2", "double": "2", "doubled": "2", "doubles": "2", "thrice": "3",
                   "triple": "3", "tripled": "3", "triples": "3", "treble": "3",
                   "quadruple": "4", "quadrupled": "4"}  # fmt: skip
_SMALL_MULTIPLE_WORD = re.compile(r"\b(" + "|".join(_SMALL_MULTIPLE) + r")\b", re.IGNORECASE)


def _plain_digits(text: str) -> str:
    """Subscript, circled, roman and other numeric signs written as ordinary digits ("₄₈", "④⑧",
    "Ⅳ"). Vulgar fractions and the digits `\\d` already reads (Devanagari too) are left alone."""
    out = []
    for ch in text:
        if ch.isascii() or ch.isdecimal() or ch in _VULGAR:
            out.append(ch)
            continue
        number = unicodedata.numeric(ch, None)
        out.append(str(int(number)) if number is not None and number == int(number) else ch)
    return "".join(out)


_VULGAR = frozenset("½¼¾⅐⅑⅒⅓⅔⅕⅖⅗⅘⅙⅚⅛⅜⅝⅞↉")


# Labels, not values (round 4, finding 8): an electron configuration (1s2 2s2 2p6), an isotope
# (Carbon-14, U-235) and, in prose only, a whole pH on the scale (pH 7).
_ELECTRON_CONFIG = re.compile(r"(?<![\w.])[1-7][spdf]\d{1,2}(?!\w)(?!\.\d)")
_ELEMENT_NAMES = (
    "hydrogen|helium|lithium|carbon|nitrogen|oxygen|sodium|magnesium|phosphorus|sulphur|sulfur|"
    "chlorine|potassium|calcium|iron|cobalt|nickel|copper|zinc|strontium|iodine|caesium|cesium|"
    "barium|radium|radon|thorium|uranium|plutonium|polonium|technetium|lead|tritium|deuterium"
)
_ISOTOPE = re.compile(rf"(?<![\w.-])(?:(?i:{_ELEMENT_NAMES})|[A-Z][a-z]?)-(\d{{1,3}})(?![\w.-]|\d)")
_WHOLE_PH = re.compile(r"\bpH\s*(?:1[0-4]|\d)(?!\w)(?!\.\d)")
# a roman numeral after a name or a word that takes one: Louis XIV, Class XII, Chapter IX
_NUMBERED = re.compile(
    r"(?:\b(?i:class|chapter|part|king|queen|section|unit|volume|book|act|phase|group|step|pope)"
    r"|\b(?!(?:Then|Now|So|Next|Take|Use|Add|Subtract|Multiply|Divide|Find|Also|And|But|If|When|"
    r"After|Before|First|Second|Finally|Here|There|This|That|It|Is|Are|Was|Were|Be|To|Of|In|On|"
    r"At|By|For|With|From|The|A|An)\b)[A-Z][a-z]+)\s+$"
)


_NUCLIDE_SYMBOLS = frozenset({"U", "Pu", "Ra", "Th", "Sr", "Cs", "Tc", "Po", "Rn", "Co", "Am"})


def _is_isotope(match: re.Match[str]) -> bool:
    name = match.group(0).split("-")[0]
    if len(name) <= 2 and name not in _NUCLIDE_SYMBOLS:
        try:
            atomic_mass(name)
        except Reject:
            return False
    return 1 <= int(match.group(1)) <= 300


def _roman_value(token: str) -> int:
    total = 0
    for ch, nxt in zip(token, token[1:] + " ", strict=True):
        value = _ROMAN_VALUES[ch]
        total += -value if _ROMAN_VALUES.get(nxt, 0) > value else value
    return total


def _word_numbers(text: str, small_words: bool, loose: bool = False) -> list[str]:
    """Numbers spelled as a fraction or scale word: "a half", "a quarter", "one-half", "a lakh",
    "ten million", "a score", "fivefold", an ordinal power, a roman numeral from 11 up, a Hindi
    number word. The multiples (twice, double, triple) count only where small number words do."""
    found = [
        _canon(f"{1 / _part_of(next(g for g in m.groups() if g)):.6g}")
        for m in _FRACTION_WORD.finditer(text)
    ]
    if loose:
        found = _loose_values(text)
    for m in _SCALE_WORD.finditer(words_to_digits(_ONE_UNIT.sub("uno", text))):
        count, word = (m.group(1), m.group(2)) if m.group(1) else (m.group(3), m.group(4))
        lead = 1 if count.lower() in ("a", "an") else Decimal(count)
        found.append(str(int(lead * _SCALE_VALUES[word.lower()])))
    found += [str(_ORDINALS[m.group(1).lower()]) for m in _ORDINAL_POWER.finditer(text)]
    found += [str(_ORDINALS[m.group(1).lower()]) for m in _ORDINAL_UNIT.finditer(text)]
    found += [
        str(_FOLD_VALUES[m.group(1).lower()])
        for m in _FOLD.finditer(text)
        if small_words or loose or _FOLD_VALUES[m.group(1).lower()] > 10
    ]
    for m in _ROMAN.finditer(text):
        roman = _roman_value(m.group(1))
        if _NUMBERED.search(text[: m.start()]) and not loose:
            continue  # Louis XIV, Class XII
        if (roman > 10 or loose) and m.group(1) not in _NOT_ROMAN:
            found.append(str(roman))  # loose (a held value): III is 3, too
    for value in [
        *hindi_numbers(text),
        *romanised_hindi_numbers(text, english_too=loose),
    ]:  # prose reads only the larger ones, as for English words
        if small_words or loose or (value == int(value) and value > 10):
            found.append(format_value(value))
    if small_words:
        found += [_SMALL_MULTIPLE[m.group(1).lower()] for m in _SMALL_MULTIPLE_WORD.finditer(text)]
    return found


_CHARGE_SIGN = "\u207a\u207b+-\u2212"


def _is_ion(plain: str, power: re.Match[str]) -> bool:
    """The charge of an ion (Fe^3+, SO4^2-, Cu^2⁺): a chemical symbol (a capital letter and an
    optional lower-case one) or a masked formula, then a charge of 1 to 7 and its sign."""
    exponent, end = power.group(2), power.end(2)
    after = plain[end : end + 1]
    if after not in tuple(_CHARGE_SIGN) or plain[end + 1 : end + 2].isalnum():
        return False
    base = power.group(1)
    return (
        not exponent.startswith(("-", "\u2212"))
        and exponent in "1234567"
        and (not base or re.fullmatch(r"[A-Z][a-z]?", base) is not None)
    )


def _harmless_exponent(plain: str, power: re.Match[str]) -> bool:
    """PROSE ONLY. A square or cube of a letter or of a bracketed expression with a letter in it
    (a^2, v\u00b2, (x + 1)^3), and the charge of an ion: not a claim about a value. The answer lane
    does not use the square or cube exemption (round 4, finding 1): there `x^2` for `x^3 * x^4` is a
    wrong answer, so only an ion charge is exempt and every other power is checked against the
    question."""
    if _is_ion(plain, power):
        return True
    if power.group(2) not in ("2", "3"):
        return False
    if power.group(1):  # a letter base: a^2, mc^2
        return True
    before = plain[: power.start()].rstrip()
    if before.endswith(")"):
        depth, i = 0, len(before) - 1
        while i >= 0:
            depth += (before[i] == ")") - (before[i] == "(")
            if depth == 0:
                break
            i -= 1
        return any(ch.isalpha() for ch in before[max(i, 0) :])
    return False


_OPERAND = r"(\d+(?:\.\d+)?)"
# "3 out of 8", "3 in 8", "3 over 8", "3 by 8", "3:8", "3 ÷ 8", "3 / 8", "3⁄8", "3 बटा 8"
_RATIO = re.compile(
    rf"(?<![\d./]){_OPERAND}\s*(?:out\s+of|in|over|by|:|÷|/|⁄|बटा)\s*{_OPERAND}(?![\d/]|\.\d)",
    re.IGNORECASE,
)
_RATIO_REVERSED = re.compile(rf"{_OPERAND}\s*में\s*से\s*{_OPERAND}")  # "8 में से 3" is 3 of 8
_LATEX_FRAC = re.compile(rf"\\d?frac\s*\{{\s*{_OPERAND}\s*\}}\s*\{{\s*{_OPERAND}\s*\}}")


def _loose_values(text: str) -> list[str]:
    """Numbers said as a fraction word in any wording, as a/b (also "3 out of 8", "3 in 8", "3:8",
    a LaTeX fraction, "आठ में से तीन"), as a percent or as a Hindi word, spelled out or in digits,
    each written as `format_value` writes a value (so they compare with a held value). A ratio is
    read as the fraction and as its percent."""
    values: list[float] = []
    plain = hindi_words_to_digits(words_to_digits(text))
    pairs = [
        (float(m.group(1)), float(m.group(2)))
        for pattern in (_RATIO, _LATEX_FRAC)
        for m in pattern.finditer(plain)
    ] + [(float(m.group(2)), float(m.group(1))) for m in _RATIO_REVERSED.finditer(plain)]
    for top, bottom in pairs:
        if bottom:
            values += [top / bottom, 100 * top / bottom]
    values += [float(m.group(1)) / 100 for m in _PERCENT_OF.finditer(plain)]
    for m in _FRACTION_ANY.finditer(text):
        count = _NUMBER_WORD_VALUE.get((m.group(1) or "a").lower(), 1)
        values.append(count / _part_of(m.group(2)))
    return [format_value(v) for v in values]


def _numbers_in(
    text: str, small_words: bool = True, loose: bool = False, lane: bool = False
) -> list[str]:
    """The numbers written in `text`: digits (Devanagari too), vulgar fractions, and spelled-out
    English numbers from zero up ("two", "forty-eight"; "one" only before a unit). Also exponents
    (x^12, 10^48; not a unit's m^2), fraction and scale words ("a half", "a lakh") and odd digit
    forms (subscripts, circled digits, roman numerals).

    `small_words=False` leaves out the spelled words below eleven (prose routes, text_numbers).
    `loose=True` also reads what ordinary teaching text holds (a^2, an ion's charge, "a quarter
    turn"): for the numbers a learner typed and for the values held back.

    `lane=True` is the answer lane (round 4, finding 1): the square-or-cube exemption of a letter's
    power is off, so every exponent but an ion's charge counts as a number (and `powers_in` lists
    the base and exponent of each, to check against the question).

    TODO: Hindi and Nepali number words (needs a reviewed word list from a native speaker)."""
    return _scan(text, small_words, loose, lane)[0]


def powers_in(text: str) -> set[tuple[str, str]]:
    """The (base, exponent) of each power written in `text`, as the answer lane reads them: unit
    powers (m^2), ion charges and powers inside a number (3 x 10^-5) are left out."""
    return {(b, e) for b, e in _scan(text, True, False, True)[1]}


_RAISED_BRACKET = re.compile(
    r"\([^()]*\)\s*(?:\^|\*\*|[\u00b2\u00b3\u2070-\u2079])\s*\(?\s*[-\u2212]?\d*"
)


def asked_powers_of(question: str) -> frozenset[tuple[str, str]]:
    """The powers the learner wrote. One inside a bracket that is itself raised ((a^2)^4) does not
    count on its own: `a^2` is not the answer to `(a^2)^4`."""
    full = powers_in(question)
    inner: set[tuple[str, str]] = set()
    for group in _RAISED_BRACKET.finditer(question):
        inner |= powers_in(group.group(0)[: group.group(0).rindex(")")])
    return frozenset(full - (inner - powers_in(_RAISED_BRACKET.sub(" ", question))))


def _base_of(plain: str, power: re.Match[str]) -> str:
    """The base of a power: its letters, its digits or the bracketed expression before the sign."""
    if power.group(1):
        return power.group(1)
    before = plain[: power.start()].rstrip()
    if before.endswith(")"):
        depth, i = 0, len(before) - 1
        while i > 0:
            depth += (before[i] == ")") - (before[i] == "(")
            if depth == 0:
                break
            i -= 1
        return re.sub(r"\s+", "", before[i:])
    digits = re.search(r"\d+(?:\.\d+)?$", before)
    return digits.group(0) if digits else ""


def _scan(
    text: str, small_words: bool, loose: bool, lane: bool
) -> tuple[list[str], list[tuple[str, str]]]:
    powers: list[tuple[str, str]] = []
    text = _SUPER_RUN.sub(
        lambda m: "^" + m.group(1).replace("⁻", "-") + m.group(2).translate(_SUPERSCRIPT), text
    )
    text = _plain_digits(text)
    if not loose:  # the learner's own numbers (loose) keep every digit
        text = _ELECTRON_CONFIG.sub(" ", text)
        text = _ISOTOPE.sub(lambda m: " " if _is_isotope(m) else m.group(0), text)
        if not small_words and not lane:  # prose: "pure water has pH 7" is a fact
            text = _WHOLE_PH.sub(" ", text)
    glued = [m.group(2) for m in _LETTER_DIGITS.finditer(text) if m.group() not in _KNOWN_LABELS]
    plain = _MASK.sub(" ", text)
    matches = list(_NUMBER.finditer(plain))
    found = [m.group().strip() for m in matches] + glued
    for power in _POWER.finditer(plain):
        inside = any(m.start() <= power.start(2) < m.end() for m in matches)
        unit_power = bool(power.group(1)) and _is_unit(power.group(1))
        if unit_power and len(power.group(2).lstrip("-\u2212")) >= 2:
            found.append(power.group(2))  # m^48: no unit has a power like that
        elif not inside and not unit_power:
            if (
                loose
                or (lane and not _is_ion(plain, power))
                or not _harmless_exponent(plain, power)
            ):
                found.append(power.group(2))
                if lane and not _is_ion(plain, power):
                    powers.append((_base_of(plain, power), power.group(2).replace("\u2212", "-")))
    spelled = words_to_digits(_ONE_UNIT.sub("uno", plain))
    if spelled != plain:
        for m in _NUMBER.finditer(spelled):
            number = m.group().strip()
            if number in found:
                continue
            if not small_words and number.lstrip("-").isdigit() and abs(int(number)) <= 10:
                continue
            found.append(number)
    return found + _word_numbers(plain, small_words, loose), powers


def _canon(number: str) -> str:
    """`1,200`, `1200` and `1200.0` are the same number; `6.02 × 10^23` keeps its form."""
    text = "".join(
        str(unicodedata.decimal(ch)) if ch.isdigit() and not ch.isascii() else ch for ch in number
    )
    for ch in "½¼¾⅐⅑⅒⅓⅔⅕⅖⅗⅘⅙⅚⅛⅜⅝⅞↉":
        if ch in text:
            text = text.replace(ch, f"{unicodedata.numeric(ch):.6g}")
    text = text.replace(",", "").replace("−", "-").replace(" ", "").lstrip("+")
    text = re.sub(r"^(-?)\.", r"\g<1>0.", text)
    text = text.replace("*", "×").replace("x10", "×10")
    if "×" in text or re.search(r"\d[eE][-+]?\d", text):
        return text
    if "." in text:
        text = text.rstrip("0").rstrip(".")
    return text


# A class or grade the learner mentions is not a number of the problem ("class 11", "Class 12th",
# "grade 9", Hindi "कक्षा 11"). Only 1 to 12, and never before a count of people ("in a class 12
# students sat a test"). One pattern, here; the prose scan (text_numbers) uses it too.
_UNIT_WORDS = (
    r"(?:[munpkM]?(?:V|A|W|J|N|C|F|H|T|g|m|s|L|Hz|Pa|eV|ohm)|cm|km|dm|mm|h|min|day|mol|mmol|K|"
    r"rpm|rad|deg|atm|bar|cal|kcal|kWh)(?![A-Za-z])"
    r"|(?i:(?:milli|micro|nano|pico|kilo|mega|centi)?(?:volt|amp|ampere|ohm|watt|joule|newton|"
    r"pascal|coulomb|metre|meter|litre|liter|gram|hertz|second|mole)s?|tonnes?|tons?|kgs?|"
    r"minutes?|hours?|days?|weeks?|months?|years?|degrees?|percent|per\s+cent|times|"
    r"hundred|thousand|lakhs?|crores?|millions?|billions?|half|dozens?)\b"
    r"|[%°Ω×*^/]|x\s*10"
)
_CLASS_MENTION = re.compile(
    r"\b(?:class|grade|std\.?|standard)\s*(?:1[0-2]|[1-9])(?:st|nd|rd|th)?\b(?![.,]\d)"
    r"(?!\s+(?:students|pupils|children|boys|girls|kids|people|persons|candidates)\b)"
    rf"(?![\s-]*(?:{_UNIT_WORDS}))"  # "a standard 12 V battery" is a 12 V battery
    r"|(?:कक्षा|क्लास)\s*(?:1[0-2]|[1-9]|१[०-२]|[१-९])(?![\d०-९])(?!\s*(?:छात्र|विद्यार्थी|बच्च))",
    re.IGNORECASE,
)
# Model prose is held to more than the question: only "class N" / "grade N" (and Hindi), and never
# when a unit or a number word follows ("class 9 volts") or "a"/"an" leads ("a class 2 laser").
_PROSE_CLASS = re.compile(
    r"(?<!\ba )(?<!\ban )(?<!\bA )(?<!\bAn )"
    r"\b(?i:class|grade)\s+(?:1[0-2]|[1-9])(?:st|nd|rd|th)?\b(?![.,]\d)"
    r"(?!\s+(?i:students|pupils|children|boys|girls|kids|people|persons|candidates)\b)"
    rf"(?![\s-]*(?:{_UNIT_WORDS}))"
    r"|(?:कक्षा|क्लास)\s*(?:1[0-2]|[1-9]|१[०-२]|[१-९])(?![\d०-९])(?!\s*(?:छात्र|विद्यार्थी|बच्च))"
    rf"(?![\s-]*(?:{_UNIT_WORDS}))"
)
# Units a question can name without a number: "a mole", "per kWh". One of them may then appear in a
# calc (`N_A * 1 mol`), and "one mole" may be said in the answer.
_NAMED_ONES = (
    ("mol", re.compile(r"\bmoles?\b|\bmol\b|मोल", re.IGNORECASE)),
    ("kWh", re.compile(r"\bkwh\b", re.IGNORECASE)),
)
# never the tail of a longer number: "4.1 moles" and "-1 moles" are not "one mole"
_ONE_MOLE = re.compile(r"(?<![\d.,^\-−])\b(?:one|1)\s+moles?\b", re.IGNORECASE)
# A number with its unit (`3 x 10^-6 C`, `3 uC`, `3e-6 C`).
_QUANTITY = re.compile(
    r"(?<![\w.^\-−])(\d+(?:\.\d+)?|\.\d+)"
    r"(?:\s*[x×*]\s*10\s*\^\s*\(?\s*(-?\d+)\s*\)?|[eE]([+-]?\d+))?"
    r"\s*([A-Za-z]+)(?!\w)(?!\s*\^)(?!\s+[A-Za-z]+\^)"
)
_NEXT_FACTOR = re.compile(r"\s*[/*]\s*([A-Za-z]+)(?!\w)")
_SCI = re.compile(r"^(-?(?:\d+\.?\d*|\.\d+))(?:×10\^?(-?\d+)|[eE]([+-]?\d+))?$")
_SCI_GROUP = re.compile(
    r"(?<![\w.])(\d+\.?\d*|\.\d+)\s*[*x×]\s*10\s*\^\s*(\(\s*-?\d+\s*\)|-?\d+)(?![\d.])"
)


def _also_given(is_given: Callable[[str], bool], more: set[str]) -> Callable[[str], bool]:
    return lambda number: number in more or is_given(number)


# Questions where a base-10 log is meant. Anywhere else `log` is more likely a slip for `ln`.
_ABOUT_LOGS = re.compile(
    r"(?<!\ba )\blog(?:10|₁₀|s|arithm\w*)?\b(?!\s+of\s+(?:wood|timber))"  # not "a log of wood"
    r"|\bpH\b|\bpOH\b|\bpK[ab]?\b|\bdecibels?\b|\bdB\b|nernst|richter|लघुगणक",
    re.IGNORECASE,
)
_LOG10 = re.compile(r"(?<![A-Za-z_])log\s*\(")


def _question_numbers(question: str) -> list[str]:
    """The numbers of the problem: the class or grade the learner is in does not count."""
    return _numbers_in(
        _CLASS_MENTION.sub(" ", _MONEY_AHEAD.sub(r"\1 rupees", question)), loose=True
    )


def _exact(number: str) -> Fraction | None:
    """The exact value of `3e-6`, `3 x 10^-6`, `3 × 10^-6`, `3*10^-6` and plain numbers alike."""
    match = _SCI.match(_canon(number))
    if not match:
        return None
    exponent = int(match.group(2) or match.group(3) or 0)
    if abs(exponent) > 60:
        return None
    return Fraction(match.group(1)) * Fraction(10) ** exponent


def _key(number: str) -> str:
    """One key for one value: `3e-6` and `3 × 10^-6` are the same number."""
    value = _exact(number)
    return str(value) if value is not None else _canon(number)


def _plain_sci(calc: str, is_given: Callable[[str], bool]) -> str:
    """`3 * 10^-6 C` to `3e-6 C` when that group equals a number the question gave, so a unit may
    follow it. A group that is not a given number is left alone (a pure number carries no unit)."""

    def fix(match: re.Match[str]) -> str:
        before = calc[: match.start()].rstrip()
        if before.endswith(("/", "^")):  # `9 / 3 * 10^-6` is not 9 / 3e-6
            return match.group(0)
        exponent = match.group(2).strip("() ")
        text = f"{match.group(1)}e{exponent}"
        return text if is_given(text) else match.group(0)

    return _SCI_GROUP.sub(fix, calc)


def _is_unit(name: str) -> bool:
    try:
        unit_factor(name)
    except CalcError:
        return False
    return True


def _quantities(text: str) -> list[tuple[re.Match[str], str, tuple[Fraction, Dim]]]:
    """Each number written with one plain unit: (where, the number, (SI value, dimension)). A
    compound unit (`m/s`) is left alone."""
    found = []
    for match in _QUANTITY.finditer(text):
        number, power, exponent, unit = match.groups()
        after = _NEXT_FACTOR.match(text, match.end())
        if not _is_unit(unit) or (after and _is_unit(after.group(1))):
            continue
        power = power or exponent
        literal = f"{number}e{power}" if power else number
        value = _exact(literal)
        if value is None:
            continue
        scale, dim = unit_factor(unit)
        found.append((match, literal, (value * scale, dim)))
    return found


# The units a question writes next to its numbers, in words or signs.
_WORD_UNITS = {
    "metre": "m", "meter": "m", "second": "s", "sec": "s", "secs": "s", "minute": "min",
    "mins": "min", "hour": "h", "hr": "h", "hrs": "h", "days": "day", "gram": "g", "gm": "g",
    "kgs": "kg", "kilo": "kg", "litre": "L", "liter": "L", "l": "L", "ml": "mL", "volt": "V",
    "amp": "A", "ampere": "A", "watt": "W", "joule": "J", "newton": "N", "pascal": "Pa",
    "coulomb": "C", "mole": "mol", "hertz": "Hz", "kelvin": "K", "tesla": "T", "farad": "F",
    "henry": "H", "ohm": "ohm", "electronvolt": "eV", "calorie": "cal", "kilocalorie": "kcal",
    "degree": "deg",
    "radian": "rad", "M": "mol/L", "molar": "mol/L", "kmph": "km/h", "kph": "km/h", "mps": "m/s",
    "celsius": "K", "molal": "mol/kg",
}  # fmt: skip
_PREFIX_WORDS = {"milli": "m", "micro": "u", "nano": "n", "pico": "p", "kilo": "k", "mega": "M",
                 "centi": "c"}  # fmt: skip
_WRITTEN_NUMBER = re.compile(
    r"(?<![\w.^])(\d+(?:\.\d+)?|\.\d+)(?:\s*[x×*]\s*10\s*\^\s*\(?\s*([-−]?\d+)\s*\)?"
    r"|[eE]([+-]?\d+))?"
)
# the power may be written "m^2", "m2" (a sign of one to three letters) or "squared"
_UNIT_TERM = re.compile(
    r"(?:(square|sq|cubic|cu)\s+)?([A-Za-zµμΩΩ]+)(?:\^(-?\d)|([23²³])(?!\.?\d)| (squared|cubed))?"
)
_UNIT_JOIN = re.compile(r"\s*([/*])\s*|\s+(per)\s+|\s+(?=[A-Za-z]+(?:\^-\d|\s*/|\^\d))")


_PER_MOL_K = re.compile(r"\s+(?=(?:K|mol)(?![A-Za-z]))")
_BRACKETED = re.compile(r"/\s*\(\s*([A-Za-z]+)[\s*]+([A-Za-z]+)\s*\)")  # "J/(kg K)"


def _unit_word(word: str) -> str | None:
    """The calculator's name for a unit written as a sign or a word ("volts", "kilometres")."""
    for name in (word, word.lower(), word.lower().removesuffix("s")):
        if name in _WORD_UNITS:
            return _WORD_UNITS[name]
        if name == word and _is_unit(word):
            return word
        for prefix, sign in _PREFIX_WORDS.items():
            rest = _WORD_UNITS.get(name.removeprefix(prefix))
            if name.startswith(prefix) and rest and _is_unit(sign + rest):
                return sign + rest
    return word.lower() if _is_unit(word.lower()) and len(word) > 1 else None


def _term(match: re.Match[str]) -> tuple[Fraction, Dim] | None:
    shape, word, power, digit, after = match.groups()
    name = _unit_word(
        word.replace("µ", "u").replace("μ", "u").replace("Ω", "ohm").replace("Ω", "ohm")
    )
    if name is None:
        return None
    exponent = int(power or (digit or "").translate(_SUPERSCRIPT) or 1)
    if shape or after:
        exponent = 2 if (shape or after) in ("square", "sq", "squared") else 3
    try:
        factor, dim = parse_unit_text(name)
    except CalcError:
        return None
    return factor**exponent, dmul(ZERO, dim, exponent)


def _unit_at(text: str, pos: int) -> set[tuple[Fraction, Dim]]:
    """The unit written at `pos` ("km/h", "m s^-2", "kilometres per hour"); empty for none."""
    return _unit_span(text, pos)[0]


def _unit_span(text: str, pos: int) -> tuple[set[tuple[Fraction, Dim]], int]:
    """(the unit written at `pos`, where it ends); an empty set for none."""
    first = _UNIT_TERM.match(text, pos)
    value = _term(first) if first else None
    if first is None or value is None:
        return set(), pos
    factor, dim = value
    found: set[tuple[Fraction, Dim]] = set()
    pos = first.end()
    divided = False
    while join := _UNIT_JOIN.match(text, pos) or (divided and _PER_MOL_K.match(text, pos)):
        match = _UNIT_TERM.match(text, join.end())
        term = _term(match) if match else None
        if match is None or term is None:
            break
        below = join.re is _PER_MOL_K  # "J/kg K": the K divides too
        if not below and join.group(2) and match.group(2).lower() in ("day", "week", "month"):
            found.add((factor, dim))  # "3 h per day": hours, on a schedule
        sign = -1 if below or join.group(1) == "/" or join.group(2) else 1
        divided = sign == -1
        factor *= term[0] ** sign
        dim = dmul(dim, term[1], sign)
        pos = match.end()
    return found | {(factor, dim)}, pos


def _written_units(question: str) -> dict[str, frozenset[tuple[Fraction, Dim]]]:
    """For each number the question wrote, the units written next to it. A number with nothing
    recognised next to it has an empty set: it is a count and carries no unit. A question that
    writes no unit at all ("hypotenuse of 3 and 4") restricts nothing: empty."""
    text = _CLASS_MENTION.sub(" ", question)
    text = re.sub(r"[⁻]?[⁰¹²³⁴⁵⁶⁷⁸⁹]+", lambda m: "^" + m.group().translate(_SUPERSCRIPT), text)
    text = text.replace("⁻", "-").replace("µ", "u").replace("μ", "u")
    text = text.replace("Ω", "ohm").replace("Ω", "ohm").replace("·", "*")
    text = re.sub(r"°\s*C\b|\bdegrees?\s+(?:celsius|C)\b", " K", text)
    text = _BRACKETED.sub(r"/\1/\2", text)
    text = text.replace("°", " deg")
    text = re.sub(r"\bohm[\s-]+m\b", "ohm*m", text)  # the unit of resistivity
    text = _ungrouped(text)
    text = words_to_digits(_ONE_UNIT.sub("uno", text))
    written: dict[str, set[tuple[Fraction, Dim]]] = {}
    for match in _WRITTEN_NUMBER.finditer(text):
        number, power, exponent = match.groups()
        power = (power or exponent or "").replace("−", "-")
        units = written.setdefault(_key(f"{number}e{power}" if power else number), set())
        units |= _unit_at(text, re.compile(r"[\s-]*").match(text, match.end()).end())  # type: ignore[union-attr]
    if not any(written.values()):
        return {}
    return {key: frozenset(units) for key, units in written.items()}


def _as_asked(calc: str, question: str, is_given: Callable[[str], bool]) -> str:
    """`3 uC` to `3e-6 C` when the question gave exactly that quantity with another prefix, so the
    calc may use it. Only an exactly equal value of the same dimension is rewritten."""
    asked: dict[tuple[Fraction, object], str] = {}
    for match, literal, quantity in _quantities(question.replace("µ", "u").replace("μ", "u")):
        asked.setdefault(quantity, f"{literal} {match.group(4)}")
    out, last = [], 0
    for match, literal, quantity in _quantities(calc):
        if quantity in asked and not is_given(literal):
            out += [calc[last : match.start()], asked[quantity]]
            last = match.end()
    return "".join(out) + calc[last:]


_CURRENCY_SIGN = r"(?:₹|\bRs\b\.?|\bINR\b)"
# "Rs 800" and "₹800" to "800 rupees", so the unit sits after its number. Left alone before "lakh"
# and the like, which change the value.
_MONEY_AHEAD = re.compile(
    _CURRENCY_SIGN
    + r"\s*(\d[\d,]*(?:\.\d+)?)(?![\d,.]*\s*(?:lakh|crore|thousand|million|billion|hundred|k\b))"
)
_SIGN_BEFORE = re.compile(_CURRENCY_SIGN + r"\s*$")


def _sentences(text: str) -> list[str]:
    return [s for s in _SENTENCE.split(text.strip()) if s]


_VALUE_UNIT = re.compile(r"^-?\d+(?:\.\d+)?(?:\s*×\s*10\^-?\d+)?\s*(.*)$")
_GAP = re.compile(r"-|\s*")
_NOT_AFTER_UNIT = r"(?![A-Za-z^²³0-9])(?!\s*/)(?!\s+per\b)"
_TEMPERATURE = re.compile(
    r"\s*(?:°\s*[CF]\b|(?:(?i:degrees?)\s+)?(?i:celsius|fahrenheit|centigrade)\b"
    r"|(?i:degrees?)\s+[CF]\b)"
)
_DEGREES = re.compile(r"\s*°|[\s-]*(?:degrees?|deg)(?![A-Za-z])")
_TIMES_TEN = re.compile(r"\s*(?:%|(?:×|x|\*)\s*10\b)")
_TIMES_POWER = re.compile(r"\s*(?:×|x|\*)\s*10\s*\^")  # it would change the value's size


_PERCENT = re.compile(r"[\s-]*(?:%|(?:percent(?:age)?|per\s+cent)(?![A-Za-z])|प्रतिशत)")
# units the calculator does not know, which must not be left standing beside a value
_OTHER_UNITS = re.compile(
    r"[\s-]*(?:[MGm]Wh|m?Ah|hp|mph|psi|lbs?|ft|inch(?:es)?|miles?|tonnes?|quintals?)(?![A-Za-z])"
)
# "per day", "/s", "each": the words make the value a rate, or one of a share
_PER = re.compile(r"\s*(?:/|(?:per|each|every)(?![A-Za-z]))\s*([A-Za-z]+)?")


def _after_value(text: str, unit: str, percent: bool = False) -> int | None:
    """How much of the text after a slot only repeats the value's `unit`: 0 when it names no unit,
    None when it names another one (the sentence then claims something our code did not work out).
    `percent`: the value was multiplied by 100, so "%" may follow it.
    """
    if sign := _PERCENT.match(text):
        if unit == "%":  # the value already says it
            return None if _PER.match(text, sign.end()) else sign.end()
        return 0 if percent and not unit and not _PER.match(text, sign.end()) else None
    if _OTHER_UNITS.match(text):
        return None
    if per := _PER.match(text):
        return per.end() if _own_denominator(unit, per.group(1)) else None
    end = _unit_words(text, unit)
    if end is None or not end:
        return end
    if after := _PER.match(text, end):  # "m/s per second", "5 kg each"
        return after.end() if _own_denominator(unit, after.group(1)) else None
    words = text[:end]
    if "/" not in unit and re.search(r"/|(?<![A-Za-z])per(?![A-Za-z])", words):
        return None  # "kWh per day" says more than "kWh"
    return end


def _own_denominator(unit: str, word: str | None) -> bool:
    """Is `word` the unit the value is already divided by (the "s" of "m/s")?"""
    name = _unit_word(word) if word else None
    if name is None or "/" not in unit:
        return False
    try:
        return parse_unit_text(unit.rsplit("/", 1)[1]) == parse_unit_text(name)
    except CalcError:
        return False


def _unit_words(text: str, unit: str) -> int | None:
    """`_after_value` for the words that name a unit."""
    if unit and unit not in _DEGREE_UNITS:
        parts = r"(?:\s*[*·]\s*|\s+)".join(re.escape(p) for p in unit.split("*"))
        if same := re.match(rf"[\s-]*{parts}{_NOT_AFTER_UNIT}", text):
            return same.end()
    if _TEMPERATURE.match(text):
        return None if unit else 0
    if degrees := _DEGREES.match(text):
        return degrees.end() if unit in _DEGREE_UNITS else None
    if _TIMES_POWER.match(text) or (unit and _TIMES_TEN.match(text)):
        return None
    pos = _GAP.match(text).end()  # type: ignore[union-attr]
    found, end = _unit_span(text, pos)
    word = text[pos:end]
    if not found or (word[:1].isupper() and _MASK.match(word)):  # "H2" is a formula, not a unit
        return 0
    if unit and unit not in _DEGREE_UNITS:
        try:
            if parse_unit_text(unit) in found:
                return end
        except CalcError:
            return None
    return None


def _trim_units(
    sentence: str, shown: dict[str, str], percent: frozenset[str] = frozenset()
) -> str | None:
    """The sentence with a repeated unit taken out after each slot ("{v1} cm" where the value is
    "21 cm"); None when the words after a slot name a different unit, or when the sentence says
    percent anywhere ("the efficiency in percent is {v1}") and cites a plain number that was not
    multiplied by 100."""
    if _SAYS_PERCENT.search(SLOT.sub(" ", sentence)):
        for slot in SLOT.finditer(sentence):
            value = shown.get(slot.group(1))
            match = _VALUE_UNIT.match(value) if value else None
            if match and not match.group(1).strip() and slot.group(1) not in percent:
                return None
    for slot in reversed(list(SLOT.finditer(sentence))):
        value = shown.get(slot.group(1))
        match = _VALUE_UNIT.match(value) if value else None
        if match is None:
            continue
        if money := _SIGN_BEFORE.search(sentence[: slot.start()]):
            if match.group(1).strip() != "rupees":
                return None  # "₹{v1}" where the value is not money
            sentence = sentence[: money.start()] + sentence[slot.start() :]
            slot = SLOT.search(sentence, money.start())  # type: ignore[assignment]
        rest = sentence[slot.end() :]
        cut = _after_value(rest, match.group(1).strip(), slot.group(1) in percent)
        if cut is None:
            return None
        sentence = sentence[: slot.end()] + sentence[slot.end() + cut :]
    return sentence


def _fill(text: str, shown: dict[str, str]) -> tuple[str, bool]:
    """Put each slot's value in; returns (text, True when a slot had no value)."""
    missing = False

    def put(match: re.Match[str]) -> str:
        nonlocal missing
        value = shown.get(match.group(1))
        if value is None:
            missing = True
            return match.group(0)
        return value

    return SLOT.sub(put, text), missing


def _value_numbers(value: str | None) -> set[str]:
    """The numbers of a shown value ("5 × 10^-5 C"), as `_canon` writes them."""
    return {_canon(n) for n in _numbers_in(value or "")}


# What may stand around a slot (review round 3, finding 1). This is an ALLOW-LIST: a slot passes
# only where nothing beside it can change the number it shows. The sentence is read after NFKC and
# with zero-width characters and emphasis marks removed, and every dash written as "-".
_ZERO_WIDTH = {ord(c): None for c in "\u200b\u200c\u200d\u2060\ufeff"}
_DASHES = {
    ord(c): "-" for c in "\u2010\u2011\u2012\u2013\u2014\u2015\u2212\u2043\ufe58\ufe63\uff0d"
}
_MARK = "\ue000"  # stands for one slot in the text that is read
_TOKEN_BREAK = re.compile(
    r"[\s.,;:!?()\[\]\"'\u201c\u201d\u2018\u2019\u00ab\u00bb=*/\u00d7\u00f7+^|।-]+"
)
_CLAUSE_END = re.compile(r"[.,;:!?)\]।]")
# words that, nearest before a slot, change the value it shows (or the claim made about it)
_BEFORE_DENY = frozenset(
    "minus negative plus positive twice thrice double doubled triple tripled treble quadruple "
    "reciprocal inverse opposite negation half halve times multiple multiples sqrt root square "
    "cube quarter third fourth fifth tenth fraction percent part log ln exp sin cos tan abs "
    "absolute squared cubed over by into x power exponent raised factorial than not no never "
    "lakh lakhs lac "
    "lacs crore crores million billion thousand hundred score dozen gross mn bn "
    "ऋणात्मक माइनस ऋण "
    "धन गुना लाख करोड़ "
    "हज़ार हजार आधा "
    "चौथाई वर्ग घन "
    "दोगुना तिगुना "
    "aadha adha minus rin lakh crore hazaar hazar guna".split()
)
# the words of `_BEFORE_DENY` that never label a value ("Percent: {v1}" is a label, "minus: {v1}"
# is not): kept as the sign or the multiplier when a colon, comma or quote stands between
_SIGN_OR_MULTIPLIER = frozenset(
    "minus negative plus positive twice thrice double doubled triple tripled treble quadruple "
    "reciprocal inverse opposite negation half halve times not never over by "
    "ऋणात्मक माइनस ऋण दोगुना तिगुना rin".split()
)
# words that may be skipped to find the nearest one ("minus about {v1}", "twice the {v1}")
_FILLERS = frozenset(
    "about approximately roughly around nearly the a an of only exactly just as much many".split()
)
# words that, within three words after a slot, change the value it shows
_AFTER_DENY = frozenset(
    "squared cubed halved doubled tripled factorial lac lacs lakh lakhs crore crores million "
    "millions billion billions trillion thousand thousands hundred hundreds dozen dozens gross "
    "score base power exponent raised multiplied divided plus minus mod modulo mn bn k "
    "गुना लाख करोड़ हज़ार "
    "हजार आधा चौथाई "
    "वर्ग घन दोगुना "
    "तिगुना दुगना "
    "तिहाई aadha adha guna hazaar hazar".split()
)
# the word right after a slot (and its unit) may be one of these
_AFTER_OK = frozenset(
    "and or but because so which that is are was were when if then in on at for of to per from "
    "as with while has have will can gives means since where whereas also too only exactly "
    "approximately roughly about long tall high wide deep thick away apart each altogether total "
    "seconds second metres metre meters meter "
    "है हैं और या में का "
    "की के को से पर तो कि "
    "था थे थी होगा होगी "
    "ने भी बनता बनती".split()
)
# what a word before a spaced dash must not be for the dash to be a label ("Answer - {v1}")
_LINKING = frozenset(
    "is are was were be equals equal gives give get becomes of to and or by from than as at".split()
)
_OPEN_CLOSE = {"(": ")", "[": "]"}
_QUOTES = "\"'\u201c\u201d\u2018\u2019\u00ab\u00bb"
_SIGNS_BEFORE = set("+-\u00b1~*/\u00d7\u00f7^\u221a\u221b%<>\u2248|\\&#@_")


def _words(text: str) -> list[str]:
    return [w for w in _TOKEN_BREAK.split(text.lower()) if w]


def _bad_before(before: str, whole_number: bool = False, negative: bool = False) -> bool:
    """Does what stands before a slot (already stripped of the bracket around it) change it?
    `whole_number`: the slot holds a bare whole number (no unit, sign or scale), so it may be the
    exponent of a letter or a bracket (`x^{v1}`; round 4, finding 1). `negative`: the slot shows a
    negative value, so "negative: {v1}" says what it shows."""
    if not before:
        return False
    direct = before[-1]
    if before.rstrip().endswith(
        "\u2248"
    ):  # "I \u2248 {v1}": approximately, then what the line says
        rest = before.rstrip()[:-1].rstrip()  # ("~" stays a sign: it also means "not" and minus)
        return bool(rest) and _bad_before(rest + " ", whole_number, negative)
    if direct == "^" and whole_number:
        return not (len(before) > 1 and (before[-2].isalpha() or before[-2] in ")]"))
    if direct in _QUOTES and len(before) > 1:  # a quote is transparent: -"{v1}" is -{v1}
        return _bad_before(before[:-1] or " ", whole_number, negative)
    if not direct.isspace():
        if direct == ":":  # "Answer: {v1}", but not "20:{v1}"
            return len(before) > 1 and (before[-2].isdigit() or before[-2] == _MARK)
        return direct not in "=" + _QUOTES
    text = before.rstrip()
    if not text:
        return False
    last = text[-1]
    if last == "-":  # a spaced dash is a label ("Answer - {v1}"), never a minus
        head = text[:-1]
        if not head or not head[-1].isspace():
            return True
        words = _words(head)
        return (
            not words
            or len(words[-1]) < 3
            or words[-1] in _LINKING
            or any(ch.isdigit() for ch in words[-1])
        )
    if last in ":,;" and (_words(text[:-1]) or [""])[-1] in _SIGN_OR_MULTIPLIER:
        return not (
            negative and _words(text[:-1])[-1] == "negative"
        )  # "minus: {v1}", "minus, {v1}": the colon or comma does not undo the sign
    if last in "=:,;.!?।" or last in _QUOTES or last in ")]":
        return False  # a boundary: what is before it does not touch the slot
    if last in _SIGNS_BEFORE or last in "([{" or last.isdigit() or last == _MARK:
        return True
    words = _words(text)
    skipped = 0
    while words and words[-1] in _FILLERS and skipped < 4:
        words.pop()
        skipped += 1
    if not words:
        return False
    return words[-1] in _BEFORE_DENY or any(ch.isdigit() for ch in words[-1])


# words that say "divided by" or "into" only when a number follows them
_RELATION = frozenset({"over", "by", "into", "upon"})


def _is_number_word(word: str) -> bool:
    """A digit, a slot or a spelled number: what follows "over" in a ratio."""
    return (
        any(ch.isdigit() for ch in word)
        or _MARK in word
        or words_to_digits(word) != word
        or word in ("one", "half", "quarter")
    )


_AFTER_PHRASE = re.compile(r"^(?:and|but)\s+(?:a\s+)?(?:half|negative|minus)\b")


def _bad_tail(tail: str) -> bool:
    """After a comma: no word that scales the value comes next ("{v1}, squared")."""
    clause = re.split(r"[.;:!?)\]।]", tail, maxsplit=1)[0]
    words = _words(clause)
    return any(w in _AFTER_DENY for w in words[:3]) or bool(_AFTER_PHRASE.match(" ".join(words)))


def _bad_after(after: str, has_unit: bool, percent: bool = False) -> bool:
    """Does what stands after a slot (and the unit it takes) change what it shows?"""
    if not after:
        return False
    first = after[0]
    if not first.isspace():
        if first == ".":
            return after[1:2].isdigit() or after[1:2] == _MARK
        if first == ",":
            return (
                bool(re.match(r",\s*(?:0{3}|\ue000)", after))
                and after[1:2] != " "
                or _bad_tail(after[1:])
            )
        if first == ":":
            return after[1:2].isdigit() or after[1:2] == _MARK
        if first == "'":
            return after[1:2].isalpha()
        if first == "%":
            return not percent  # only a value that was multiplied by 100 may carry it
        return first not in ";!?)]\u201d\u2019\u00bb।" + '"'
    rest = after.lstrip()
    if not rest:
        return False
    first = rest[0]
    if (
        first == "-"
    ):  # a spaced dash before a word is a pair around a clause, before a number a minus
        return not (rest[1:2].isspace() and rest[1:].lstrip()[:1].isalpha())
    if first == "(":
        rest = rest[1:].lstrip()
        first = rest[:1]
        if first.isdigit():
            return False
    if first == ",":
        return _bad_tail(rest[1:])
    if not first or _CLAUSE_END.match(first):
        return False
    if not first.isalpha() and not ("ऀ" <= first <= "ॿ" and not first.isdigit()):
        return True  # a digit, another slot, or a symbol (x, /, +, ^ ...)
    clause = _CLAUSE_END.split(rest, maxsplit=1)[0]
    words = _words(clause)
    if not words:
        return False
    if any(w in _AFTER_DENY for w in words[:3]) or _AFTER_PHRASE.match(" ".join(words)):
        return True
    if words[0] == "times" and len(words) > 1:
        return True  # "{v1} times 6", "{v1} times as many"
    if words[0] == "per" and len(words) > 1 and words[1] in ("cent", "centum"):
        return True
    if words[0] in _RELATION:  # "{v1} over 12" is a ratio; "{v1} over the trip" is not
        if len(words) < 2:
            return True
        nxt = words[2] if len(words) > 2 and words[1] in ("a", "an") else words[1]
        return _is_number_word(nxt)
    if words[0] in _AFTER_OK or words[0] == "times":
        return False
    # Any other ordinary word may follow (round 4, finding 2): "{v1} flows through the resistor".
    # What changes a value is a scale word (`_AFTER_DENY`), a digit, a sign or another slot, all
    # refused above; a one- or two-letter word is refused as well ("{v1} x 3").
    return len(words[0]) < 3 or any(ch.isdigit() for ch in words[0])


def _slot_misread(
    sentence: str, shown: dict[str, str] | None = None, percent: frozenset[str] = frozenset()
) -> bool:
    """Does something beside a slot in `sentence` (units already trimmed) change what it shows?"""
    text = unicodedata.normalize("NFKC", sentence.translate(_ZERO_WIDTH))
    text = text.translate(_DASHES)
    text = re.sub(r"[*`$]", "", text)
    names = SLOT.findall(text)
    text = SLOT.sub(_MARK, text)
    for index, name in enumerate(names):
        start = [m.start() for m in re.finditer(_MARK, text)][index]
        low, high = start, start + 1
        while True:  # a bracket round the slot and nothing else: look at what is outside it
            left, right = text[:low].rstrip(), text[high:].lstrip()
            if left[-1:] in _OPEN_CLOSE and right[:1] == _OPEN_CLOSE[left[-1]]:
                low, high = len(left) - 1, len(text) - len(right) + 1
            else:
                break
        value = (shown or {}).get(name)
        unit = _VALUE_UNIT.match(value) if value else None
        unit_text = unit.group(1).strip() if unit else ""
        whole = (
            value is not None and re.fullmatch(r"\d+", value) is not None and name not in percent
        )
        negative = value is not None and value.startswith("-")
        if _bad_before(text[:low], whole, negative) or _bad_after(
            text[high:], bool(unit_text), name in percent
        ):
            return True
    return False


def _clean_text(
    text: str,
    shown: dict[str, str],
    allowed: set[str],
    free: re.Pattern[str] | None = None,
    percent: frozenset[str] = frozenset(),
    own_values: bool = False,
    asked_powers: frozenset[tuple[str, str]] = frozenset(),
    own_exponents: frozenset[str] = frozenset(),
) -> tuple[str, bool, bool]:
    """The sentences of `text` whose slots all have values and whose numbers are all accounted
    for, with the slots filled. Returns (text, a sentence needed a value we do not have, a sentence
    held a number nobody computed). Both kinds of sentence are removed. `free` is a phrase whose
    number is not a claim ("one mole", when the question is about a mole). With `own_values` a
    sentence may also repeat the value of a slot it holds. `own_exponents` are the exponents of a
    step's own calculation (its `say` may write the formula it ran: `pi r^2`). A power (x^2, x²)
    stays only when the same base and exponent are in `asked_powers`, the question's own (round 4,
    finding 1)."""
    kept: list[str] = []
    missing_any = False
    stray_any = False
    text = re.sub(r"\bRs\.\s*(?=\{v|\d)", "Rs ", text)  # not the end of a sentence
    for sentence in _sentences(text):
        trimmed = _trim_units(sentence, shown, percent)
        filled, missing = _fill(trimmed if trimmed is not None else sentence, shown)
        said = trimmed if trimmed is not None else sentence
        scanned = free.sub(" ", said) if free else said
        numbers = {_canon(n) for n in _numbers_in_unfilled(scanned, shown)}
        unasked = any(
            power not in asked_powers and power[1] not in own_exponents
            for power in powers_in(SLOT.sub(" ", scanned))
        )
        ok = allowed
        if own_values:
            ok = allowed.union(*(_value_numbers(shown.get(n)) for n in SLOT.findall(sentence)))
        stray = (
            trimmed is None or unasked or not numbers <= ok or _slot_misread(said, shown, percent)
        )
        if missing or stray:
            missing_any = missing_any or missing
            stray_any = stray_any or stray
            continue
        kept.append(filled)
    return " ".join(kept), missing_any, stray_any


_STOP = frozenset(
    "every might would could should about there their these those which where other think "
    "while after before because first second again always never little thing things".split()
)


def _key_words(text: str, question: str) -> set[str]:
    """Content words (five letters or more) of `text` that the question did not already use."""
    asked = set(re.findall(r"[a-z]{5,}", question.lower()))
    return {w for w in re.findall(r"[a-z]{5,}", text.lower()) if w not in _STOP and w not in asked}


def _clean_nudge(
    text: str,
    shown: dict[str, str],
    allowed: set[str],
    answer: str,
    question: str,
    held: set[str] | None = None,
    asked_powers: frozenset[tuple[str, str]] = frozenset(),
) -> str:
    """The nudge asks; it must not tell. Slots are never filled here, and a sentence is removed when
    it holds a slot, a number nobody computed, a computed value, or two or more of the answer's key
    words."""
    computed = {_canon(n) for value in shown.values() for n in _numbers_in(value)} | (held or set())
    answer_words = _key_words(SLOT.sub(" ", answer), question)
    kept: list[str] = []
    for sentence in _sentences(text):
        if SLOT.search(sentence):
            continue
        numbers = {_canon(n) for n in _numbers_in(sentence, lane=True)}
        if numbers & computed or any(n not in allowed for n in numbers):
            continue
        if not powers_in(sentence) <= asked_powers:
            continue
        if len(_key_words(sentence, question) & answer_words) >= 2:
            continue
        kept.append(sentence)
    return " ".join(kept)


def _numbers_in_unfilled(sentence: str, shown: dict[str, str]) -> list[str]:
    """The numbers the model wrote itself: slots are taken out first (their values are ours)."""
    return _numbers_in(SLOT.sub(" ", sentence), lane=True)


def _restates(calc: str, result: Quantity, slots: dict[str, Quantity]) -> bool:
    """`v1`, `v1 * 1`, `v1 + 0`: an earlier value again, dressed as a new step."""
    read = set(slots_used(calc))
    if len(read) != 1 or any(_exact(n) not in (0, 1) for n in literals(calc)):
        return False
    return result == slots.get(read.pop())


_ONE_NUMBER = re.compile(
    r"-?\s*((?:\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+)?)((?:\s*[*/]?\s*[A-Za-z]+(?:\^-?\d)?)*)"
)


def _writes_down(calc: str, is_given: Callable[[str], bool], value: str) -> bool:
    """`5 cm`, `-30 cm`: one of the question's numbers, shown in the unit it was written in, and
    nothing worked out. "72 km/h" shown as 20 m/s is a conversion, so a result."""
    match = _ONE_NUMBER.fullmatch(calc.strip())
    if not match or not is_given(match.group(1)):
        return False
    if not all(_is_unit(name) for name in re.findall(r"[A-Za-z]+", match.group(2))):
        return False
    shown = _VALUE_UNIT.match(value)
    written, unit = match.group(2).strip(), shown.group(1).strip() if shown else ""
    if written == unit:
        return True
    try:
        return parse_unit_text(_spaced_unit(written)) == parse_unit_text(_spaced_unit(unit))
    except CalcError:
        return False


def _carries_result(
    spec: AnswerSpec,
    calcs: list[str],
    valued: set[int],
    slots: dict[str, Quantity],
    written_down: set[int],
) -> bool:
    """With working, is the answer line about its end? `valued` are the steps whose calc gave a
    value. The line holds the slot of the last calculation, which has a value, and of every other
    value that no later calculation used or overwrote. A value that was used may be cited only when
    its dimension differs from the final one's. `written_down` steps only hold one of the question's
    numbers: they are nobody's result."""
    steps = [i for i, calc in enumerate(calcs) if calc]
    if not steps:
        return True
    cited = set(SLOT.findall(spec.answer))
    final = spec.steps[steps[-1]].value_slot
    if steps[-1] not in valued or final not in cited:
        return False
    made: dict[str, int] = {}  # slot -> the last step that calculated it
    for i in steps:
        if slot := spec.steps[i].value_slot:
            made[slot] = i

    def used(slot: str | None, after: int) -> bool:
        return any(slot in SLOT_NAME.findall(calcs[i]) for i in steps if i > after)

    for i in valued:
        slot = spec.steps[i].value_slot
        if slot is None:
            return False  # a result the answer line cannot name
        if i not in written_down and made[slot] == i and slot not in cited and not used(slot, i):
            return False
    return all(
        not used(slot, made.get(slot, -1))
        or (slot in slots and final in slots and slots[slot].dim != slots[final].dim)
        for slot in cited
    )


# Factors that convert one unit into another. The calculator converts units itself.
_CONVERSIONS = frozenset({10, 60, 24, 1000, 3600, 86400, 1_000_000})  # 10: mm to cm (bi001)
_SAYS_PERCENT = re.compile(r"%|percent|per\s*cent|प्रतिशत", re.IGNORECASE)


def _converts_by_hand(
    calc: str, result: Quantity, question: str, is_given: Callable[[str], bool]
) -> bool:
    """`200 mL / 1000` shown in L: a measured value multiplied or divided by a conversion factor
    the question did not write. A count (`24 * 60 * 60`) has no dimension and is left alone; 100 is
    a factor too unless the question is about percent."""
    if result.dim == ZERO:
        return False
    factors = _CONVERSIONS if _SAYS_PERCENT.search(question) else _CONVERSIONS | {100}
    return any(not is_given(n) and _exact(n) in factors for n in literals(calc))


def _same_scale(a: str, b: str) -> bool:
    """Do two shown values carry units of the same size? Then repeating one converts nothing."""
    units: list[tuple[Fraction, Dim] | None] = []
    for value in (a, b):
        match = _VALUE_UNIT.match(value)
        unit = match.group(1).strip() if match else ""
        if unit in ("", "%") or unit in _DEGREE_UNITS:
            units.append(None)
            continue
        try:
            units.append(parse_unit_text(_spaced_unit(unit)))
        except CalcError:
            return True
    return units[0] == units[1]


def _setup_steps(steps: list[CheckedStep]) -> list[CheckedStep]:
    """The steps that hold no number: the words of the set-up."""
    return [CheckedStep(s.say) for s in steps if not s.value and not _DIGIT.search(s.say)]


def withhold_answer(checked: CheckedAnswer, question: str) -> CheckedAnswer:
    """The set-up only, when the second solve did not agree (ADR 0006): no answer line, no check
    question, and no step, follow-up or topic with a computed value or with a number the question
    did not give (number words too)."""
    asked = {_canon(n) for n in _question_numbers(question)}
    # "two resistors" makes 2 a number of the question: a computed 2 is still not to be repeated
    values = [*checked.computed.values(), *(s.value for s in checked.steps)]
    computed = {n for value in values for n in _value_numbers(value)} | checked.held_numbers

    def safe(text: str) -> bool:
        return _hides(text, asked, computed)

    return CheckedAnswer(
        answer="",
        steps=[s for s in _setup_steps(checked.steps) if safe(s.say)],
        nudge=checked.nudge if safe(checked.nudge) else "",  # "" shows the generic nudge
        follow_ups=[t for t in checked.follow_ups if safe(t)],
        numbers_unchecked=True,
        topic_guess=checked.topic_guess if safe(checked.topic_guess or "") else None,
    )


def _rounded_forms(numbers: set[str]) -> set[str]:
    """The held numbers and their roundings (0.3333 also as 0.333 and 0.33): a held value said a
    little rounder is still the held value."""
    forms = set(numbers)
    for number in numbers:
        try:
            value = float(number)
        except ValueError:
            continue
        forms |= {_canon(f"{value:.{digits}g}") for digits in range(2, 7)}
    return forms


def _hides(text: str, allowed: set[str], hidden: set[str]) -> bool:
    """Is `text` free of every number the learner did not give and of every held-back value, said
    as digits, words, a/b, a percent or a Hindi word (`loose` reading)?"""
    numbers = {_canon(n) for n in _numbers_in(text, loose=True)}
    return numbers <= allowed and not numbers & _rounded_forms(hidden)


def _held_numbers(result: Quantity) -> set[str]:
    try:
        return {_canon(n) for n in _numbers_in(format_value(result.value))}
    except (ArithmeticError, ValueError):
        return set()


def check_spec(
    spec: AnswerSpec, question: str = "", fact_numbers: set[str] | None = None
) -> CheckedAnswer | None:
    """Check and fill an AnswerSpec. None when nothing safe is left to show."""
    question = _MONEY_AHEAD.sub(r"\1 rupees", _ungrouped(question))
    allowed = {_canon(n) for n in _question_numbers(question)} | {
        _canon(n) for n in (fact_numbers or set())
    }
    allowed_exact = {_exact(n) for n in allowed} - {None}
    asked_powers = asked_powers_of(question)

    def is_given(number: str) -> bool:
        return _canon(number) in allowed or _exact(number) in allowed_exact

    slots: dict[str, Quantity] = {}
    grounded_slots: set[str] = set()
    unit_ones = frozenset(name for name, pattern in _NAMED_ONES if pattern.search(question))
    written = _written_units(question)
    counts = counts_named_in(question)
    grounding = Grounding(is_given, _key, unit_ones=unit_ones, written=written, counts=counts)
    written_down: set[int] = set()
    chance_slots: set[str] = set()  # values built on a count of cards, faces or sides
    free = _ONE_MOLE if "mol" in unit_ones else None
    # "one" may be used or ignored: a question whose only number is 1 rests on a constant too
    question_has_numbers = any(_exact(n) != 1 for n in _question_numbers(question))
    standard_form = _wants_standard_form(question)
    final_slots = set(SLOT.findall(spec.answer))
    turn_slots: set[str] = set()  # values counted in turns (rpm, Hz), not yet in radians
    shown: dict[str, str] = {}
    angle_slots: set[str] = set()
    # `{v1} / 2` in a calc means `v1 / 2`
    calcs = [SLOT.sub(r"\1", step.calc or "").strip() for step in spec.steps]
    # per step kept: its words, value, read-back, the slots' values then, the numbers its words may
    # use beyond the question's, and the slots that are percentages
    worked: list[
        tuple[str, str | None, str | None, dict[str, str], set[str], frozenset[str], frozenset[str]]
    ] = []
    percent: set[str] = set()  # slots whose calc multiplied by 100
    valued: set[int] = set()  # steps whose calc gave a value
    failed_numbers = False
    steps_stray = False
    held: set[str] = set()  # the value of every calc that ran, kept or not
    for index, (step, written_calc) in enumerate(zip(spec.steps, calcs, strict=True)):
        value: str | None = None
        setup: str | None = None
        grounded = False
        own: set[str] = set()
        exponents: frozenset[str] = frozenset()
        if written_calc:
            try:
                # Every number in a calc is the learner's, a fact card's, a pure number from one
                # list, or a constant written by name (g_earth, N_A). A number the model wrote
                # from memory is not a computed value (ADR 0006).
                calc = _as_asked(_plain_sci(written_calc, is_given), question, is_given)
                lits = literals(calc)
                # "-0.76 V": the question's negative number, written with its minus
                negative = {
                    n for n in negated_literals(calc) if not is_given(n) and is_given(f"-{n}")
                }
                given = is_given if not negative else _also_given(is_given, negative)
                if any(is_given(f"-{n}") for n in negated_powers(calc)):
                    raise CalcError("a negative number is raised to a power in brackets")
                if any(not given(n) and n not in PURE_NUMBERS for n in lits):
                    raise CalcError("a number that is not from the question")
                if not question_has_numbers and pure_mixes(calc, given):
                    raise CalcError("a number built from pure numbers")
                # Units enter only through a given number, a named constant or an earlier step;
                # a pure number is a bare multiplier, divisor or exponent (ADR 0006).
                if _LOG10.search(calc) and not _ABOUT_LOGS.search(question):
                    raise CalcError("log is base 10, and the question is not about logs")
                local = replace(grounding, is_given=given)
                result = evaluate(calc, slots, local)
                held |= _held_numbers(result)
                # a later calc reads this value and the answer line does not: it is working
                working = step.value_slot not in final_slots and any(
                    step.value_slot in SLOT_NAME.findall(c) for c in calcs[index + 1 :]
                )
                repeats = _restates(calc, result, slots)
                if _converts_by_hand(calc, result, question, given):
                    raise CalcError("a unit converted by hand")
                revolutions = not _TWO_PI.search(calc) and (
                    bool(_TURNS.search(calc)) or bool(turn_slots & set(slots_used(calc)))
                )
                if revolutions and re.search(r"rad|deg|°", step.unit or ""):
                    raise CalcError("revolutions are not radians without 2 * pi")
                # The answer must move when a number the question gave moves (`20 s / 20 s` does
                # not). A question with no numbers rests on a named constant or a fact-card number.
                grounded = depends_on_given(
                    calc,
                    slots,
                    grounded_slots,
                    local,
                    include_constants=not question_has_numbers,
                    chance_slots=frozenset(chance_slots),
                )
                # A molar mass as its own step: a table value, used further on. It is the same
                # sum as writing it inside the later calc, and it grounds nothing by itself.
                table_value = (
                    not grounded
                    and working
                    and bool(constants_used(calc) - set(NAMED_COUNTS))
                    and depends_on_given(
                        calc,
                        slots,
                        grounded_slots,
                        local,
                        include_constants=True,
                        chance_slots=frozenset(chance_slots),
                    )
                )
                if not (grounded or table_value):
                    raise CalcError("the step uses nothing the question gave")
                standard = standard_form and step.value_slot in final_slots
                power = angle_power(calc, slots, angle_slots)
                if power is None:
                    raise CalcError("an angle and a bare number cannot be added")
                angle = power == 1 and result.dim == ZERO
                hundred = times_hundred(calc, given)
                text = _show(result, step.unit or "", standard, angle, hundred)
                if text is not None and repeats and not working:
                    before = shown.get(slots_used(calc)[0], "")
                    if _same_scale(text, before):
                        raise CalcError("the step only repeats an earlier value")
                if text is not None and step_confuses_layout(question, result):
                    text = None  # the right sum for the wrong circuit
            except CalcError:
                text = None
            if text is None:
                failed_numbers = True
                if step.value_slot:  # an earlier value under this name is out of date
                    slots.pop(step.value_slot, None)
                    shown.pop(step.value_slot, None)
                continue  # the step is dropped, and any slot it would have set stays empty
            value = text
            valued.add(index)
            if _writes_down(calc, given, text):
                written_down.add(index)
            setup = _readback(written_calc, shown, text)
            exponents = frozenset(m.group(2).replace("\u2212", "-") for m in _POWER.finditer(calc))
            own = {_canon(n) for n in lits} | _value_numbers(text)
            own |= {str(NAMED_COUNTS[n][0]) for n in constants_used(calc) if n in NAMED_COUNTS}
            own = own.union(*(_value_numbers(shown.get(n)) for n in slots_used(calc)))
            if step.value_slot:
                if counts_chance(calc) or chance_slots & set(slots_used(calc)):
                    chance_slots.add(step.value_slot)
                else:
                    chance_slots.discard(step.value_slot)
                slots[step.value_slot] = result
                if grounded:
                    grounded_slots.add(step.value_slot)
                if revolutions:
                    turn_slots.add(step.value_slot)
                shown[step.value_slot] = text
                if hundred:
                    percent.add(step.value_slot)
                else:
                    percent.discard(step.value_slot)
                if angle:
                    angle_slots.add(step.value_slot)
                else:
                    angle_slots.discard(step.value_slot)
        worked.append((step.say, value, setup, dict(shown), own, frozenset(percent), exponents))
    steps: list[CheckedStep] = []
    for say_text, value, setup, shown_then, own, percent_then, exponents_then in worked:
        say, missing, stray = _clean_text(
            say_text,
            shown_then,
            allowed | own,
            free,
            percent_then,
            asked_powers=asked_powers,
            own_exponents=exponents_then,
        )
        failed_numbers = failed_numbers or missing or stray
        steps_stray = steps_stray or stray
        if say:
            steps.append(CheckedStep(say, value, setup))
    percents = frozenset(percent)
    # the answer line is the claim: the question's numbers and the values of the slots it holds
    answer, answer_missing, answer_stray = _clean_text(
        spec.answer, shown, allowed, free, percents, own_values=True, asked_powers=asked_powers
    )
    if not _carries_result(spec, calcs, valued, slots, written_down):
        answer_missing = True
    used = [slots[name] for name in SLOT.findall(spec.answer) if name in slots]
    if answer_contradicts_table(question, used):
        answer_missing = True  # the sum may be right but it is not the quantity our table gives
    nudge = _clean_nudge(spec.nudge, shown, allowed, answer, question, held, asked_powers)
    question_line, _, _ = _clean_text(
        spec.check_question or "", shown, allowed, free, percents, asked_powers=asked_powers
    )
    follow_ups = [
        t
        for t in (
            _clean_text(f, shown, allowed, free, percents, asked_powers=asked_powers)[0]
            for f in spec.follow_ups
        )
        if t
    ]
    topic = _clean_text(spec.topic_guess or "", {}, allowed, asked_powers=asked_powers)
    topic_guess = topic[0] if topic[0] and not topic[1] and not topic[2] else None
    if answer_missing or answer_stray or (failed_numbers and not answer):
        # the answer needs, or held, a number we could not check: set-up only, no answer line
        # a value held back must show nowhere: the other lines go through the same filter
        # as in `withhold_answer`, with every value worked out so far
        hidden = held | {_canon(n) for value in shown.values() for n in _numbers_in(value)}

        def safe(text: str) -> bool:
            return _hides(text, allowed, hidden)

        return CheckedAnswer(
            answer="",
            steps=[s for s in _setup_steps(steps) if safe(s.say)],
            nudge=nudge if safe(nudge) else "",
            check_question=None,
            follow_ups=[t for t in follow_ups if safe(t)],
            numbers_unchecked=True,
            topic_guess=topic_guess if safe(topic_guess or "") else None,
            held_numbers=hidden,
        )
    if not answer:
        return None
    return CheckedAnswer(
        answer=answer,
        steps=steps,
        nudge=nudge,
        check_question=question_line or None,
        follow_ups=follow_ups,
        numbers_unchecked=steps_stray,  # a working sentence was removed: say the page is trimmed
        topic_guess=topic_guess,
        computed=dict(shown),
        held_numbers=held,
        answer_values=[shown[n] for n in SLOT.findall(spec.answer) if n in shown],
        answer_percents=[
            bool(_PERCENT.match(spec.answer, m.end()))
            for m in SLOT.finditer(spec.answer)
            if m.group(1) in shown
        ],
    )
