"""The number check for the answer lane (ADR 0006, slice S4). Correctness-critical.

Rule: no number on screen that our code did not compute. The model sets a problem up; this module
works every number out again and fills the slots. With no AI mark on answers, this check is what
stands in for one.

For each step with a `calc`: the expression is evaluated by `answer_calc` (exact fractions, units
as dimension vectors). The result must have the dimension of the step's `unit`. The shown value is
the result converted to that unit and rounded to 3 significant figures. A step that fails is
dropped, and so is any later step that needed its value.

Then every digit in the text we would show must be accounted for. A number is allowed when it is
a filled slot, or one the learner typed in the question, or one in a fact card the answer cites
(S10). Any other sentence with a number in it is removed (a year, a constant, a made-up figure).
If the main `answer` depended on a number that could not be checked, or nothing is left of it, the
result is `numbers_unchecked`: the steps without numbers and no answer line, so the screen can say
"I could not check the numbers for this one. Here is how to set it up."
"""

from __future__ import annotations

import math
import re
import unicodedata
from collections.abc import Callable
from dataclasses import dataclass, field
from decimal import ROUND_HALF_UP, Decimal
from fractions import Fraction

from app.explain.answer_calc import (
    PURE_NUMBERS,
    CalcError,
    Grounding,
    Quantity,
    depends_on_given,
    evaluate,
    literals,
    parse_unit_text,
    pure_mixes,
)
from app.explain.answer_formulas import (
    answer_contradicts_table,
    step_confuses_layout,
)
from app.explain.answer_spec import SLOT, AnswerSpec
from app.explain.number_words import words_to_digits
from app.factory.kernel.constants import atomic_mass, constant
from app.factory.kernel.exact import Reject

SIG_FIGS = 3
_DIGIT = re.compile(r"\d")
_SENTENCE = re.compile(r"(?<=[.!?।])\s+")
# A number as written in text: digits glued to letters count ("Ans48"), so do ".5", a leading sign
# ("-12" is not 12) and the vulgar fractions. Not counted: an exponent of a unit (m^2), and the
# digits of a chemical formula or a variable name (masked first, see `_MASK`).
_NUMBER = re.compile(
    r"(?<![\d^_])(?<!\*\*)"
    r"(?:(?<![\w)\]])[-−])?"
    r"(?:(?:\d{1,3}(?:,\d{3})+|\d+)(?:\.\d+)?|\.\d+|[½¼¾⅐-⅞↉])"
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


def format_value(value: Fraction | float) -> str:
    """The value to 3 significant figures, half up, no trailing zeros; scientific when it is very
    large or very small."""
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
    quantum = Decimal(1).scaleb(exponent - (SIG_FIGS - 1))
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
_SUPER = {"2": "²", "3": "³", "-1": "⁻¹", "-2": "⁻²"}


def _pretty(text: str) -> str:
    """Learner-facing signs: √ for sqrt, ² for ^2 and so on; other powers keep the ^."""
    text = text.replace("sqrt(", "√(")
    return re.sub(r"\^(-?[23]|-1)(?![\d.])", lambda m: _SUPER[m.group(1)], text)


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
    text = SLOT_NAME.sub(lambda m: shown.get(m.group(0), m.group(0)), calc)
    masses: dict[str, str] = {}

    def name(match: re.Match[str]) -> str:
        info = _const_text(match.group(0))
        if info is None:
            return match.group(0)
        symbol, shown_value = info
        if match.group(0).startswith("M_"):
            masses[symbol] = shown_value
            return symbol
        return f"{symbol} ({shown_value})"

    text = _NAMED.sub(name, text)
    text = text.replace(" * ", " × ").replace(" / ", " ÷ ")
    out = f"{text} = {value}"
    if masses:
        out += ", where " + ", ".join(f"{k} = {v}" for k, v in masses.items())
    return _pretty(out)


def _show(q: Quantity, unit: str) -> str | None:
    """`3 A` for the quantity in the declared unit, or None when the unit does not fit."""
    try:
        factor, dim = parse_unit_text(unit) if unit else (Fraction(1), q.dim)
    except CalcError:
        return None
    if dim != q.dim or (not unit and q.dim != (0, 0, 0, 0, 0, 0)):
        return None
    value = q.value / factor if isinstance(q.value, Fraction) else q.value / float(factor)
    if isinstance(value, float) and not math.isfinite(value):
        return None
    text = format_value(value)
    return f"{text} {unit}".strip()


def _numbers_in(text: str, small_words: bool = True) -> list[str]:
    """The numbers written in `text`: digits (Devanagari too), vulgar fractions, and spelled-out
    English numbers from zero up ("two", "forty-eight"; "one" only before a unit).

    `small_words=False` leaves out the spelled words below eleven (prose routes, text_numbers).

    TODO: Hindi and Nepali number words (needs a reviewed word list from a native speaker)."""
    plain = _MASK.sub(" ", text.translate(_SUPERSCRIPT))
    found = [m.group().strip() for m in _NUMBER.finditer(plain)]
    spelled = words_to_digits(_ONE_UNIT.sub("uno", plain))
    if spelled != plain:
        for m in _NUMBER.finditer(spelled):
            number = m.group().strip()
            if number in found:
                continue
            if not small_words and number.lstrip("-").isdigit() and abs(int(number)) <= 10:
                continue
            found.append(number)
    return found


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
# "grade 9", Hindi "कक्षा 11"). One list, here.
_CLASS_MENTION = re.compile(
    r"\b(?:class|grade|std|standard)\s*[\d]{1,2}(?:st|nd|rd|th)?\b|(?:कक्षा|क्लास)\s*[\d०-९]{1,2}",
    re.IGNORECASE,
)
_SCI = re.compile(r"^(-?(?:\d+\.?\d*|\.\d+))(?:×10\^?(-?\d+)|[eE]([+-]?\d+))?$")
_SCI_GROUP = re.compile(
    r"(?<![\w.])(\d+\.?\d*|\.\d+)\s*[*x×]\s*10\s*\^\s*(\(\s*-?\d+\s*\)|-?\d+)(?![\d.])"
)


def _question_numbers(question: str) -> list[str]:
    """The numbers of the problem: the class or grade the learner is in does not count."""
    return _numbers_in(_CLASS_MENTION.sub(" ", question))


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


def _sentences(text: str) -> list[str]:
    return [s for s in _SENTENCE.split(text.strip()) if s]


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


def _clean_text(text: str, shown: dict[str, str], allowed: set[str]) -> tuple[str, bool, bool]:
    """The sentences of `text` whose slots all have values and whose numbers are all accounted
    for, with the slots filled. Returns (text, a sentence needed a value we do not have, a sentence
    held a number nobody computed). Both kinds of sentence are removed."""
    kept: list[str] = []
    missing_any = False
    stray_any = False
    for sentence in _sentences(text):
        filled, missing = _fill(sentence, shown)
        stray = any(_canon(n) not in allowed for n in _numbers_in_unfilled(sentence, shown))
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
    text: str, shown: dict[str, str], allowed: set[str], answer: str, question: str
) -> str:
    """The nudge asks; it must not tell. Slots are never filled here, and a sentence is removed when
    it holds a slot, a number nobody computed, a computed value, or two or more of the answer's key
    words."""
    computed = {_canon(n) for value in shown.values() for n in _numbers_in(value)}
    answer_words = _key_words(SLOT.sub(" ", answer), question)
    kept: list[str] = []
    for sentence in _sentences(text):
        if SLOT.search(sentence):
            continue
        numbers = {_canon(n) for n in _numbers_in(sentence)}
        if numbers & computed or any(n not in allowed for n in numbers):
            continue
        if len(_key_words(sentence, question) & answer_words) >= 2:
            continue
        kept.append(sentence)
    return " ".join(kept)


def _numbers_in_unfilled(sentence: str, shown: dict[str, str]) -> list[str]:
    """The numbers the model wrote itself: slots are taken out first (their values are ours)."""
    return _numbers_in(SLOT.sub(" ", sentence))


def check_spec(
    spec: AnswerSpec, question: str = "", fact_numbers: set[str] | None = None
) -> CheckedAnswer | None:
    """Check and fill an AnswerSpec. None when nothing safe is left to show."""
    allowed = {_canon(n) for n in _question_numbers(question)} | {
        _canon(n) for n in (fact_numbers or set())
    }
    allowed_exact = {_exact(n) for n in allowed} - {None}

    def is_given(number: str) -> bool:
        return _canon(number) in allowed or _exact(number) in allowed_exact

    slots: dict[str, Quantity] = {}
    grounded_slots: set[str] = set()
    grounding = Grounding(is_given, _key)
    question_has_numbers = bool(_question_numbers(question))
    shown: dict[str, str] = {}
    steps: list[CheckedStep] = []
    failed_numbers = False
    steps_stray = False
    for step in spec.steps:
        value: str | None = None
        setup: str | None = None
        grounded = False
        if step.calc:
            try:
                # Every number in a calc is the learner's, a fact card's, a pure number from one
                # list, or a constant written by name (g_earth, N_A). A number the model wrote
                # from memory is not a computed value (ADR 0006).
                calc = _plain_sci(step.calc, is_given)
                lits = literals(calc)
                if any(not is_given(n) and n not in PURE_NUMBERS for n in lits):
                    raise CalcError("a number that is not from the question")
                if not question_has_numbers and pure_mixes(calc, is_given):
                    raise CalcError("a number built from pure numbers")
                # Units enter only through a given number, a named constant or an earlier step;
                # a pure number is a bare multiplier, divisor or exponent (ADR 0006).
                result = evaluate(calc, slots, grounding)
                # The answer must move when a number the question gave moves (`20 s / 20 s` does
                # not). A question with no numbers rests on a named constant or a fact-card number.
                grounded = depends_on_given(
                    calc,
                    slots,
                    grounded_slots,
                    grounding,
                    include_constants=not question_has_numbers,
                )
                if not grounded:
                    raise CalcError("the step uses nothing the question gave")
                text = _show(result, step.unit or "")
                if text is not None and step_confuses_layout(question, result):
                    text = None  # the right sum for the wrong circuit
            except CalcError:
                text = None
            if text is None:
                failed_numbers = True
                continue  # the step is dropped, and any slot it would have set stays empty
            value = text
            setup = _readback(step.calc, shown, text)
            if step.value_slot:
                slots[step.value_slot] = result
                if grounded:
                    grounded_slots.add(step.value_slot)
                shown[step.value_slot] = text
        say, missing, stray = _clean_text(step.say, shown, allowed)
        failed_numbers = failed_numbers or missing or stray
        steps_stray = steps_stray or stray
        if say:
            steps.append(CheckedStep(say, value, setup))
    answer, answer_missing, answer_stray = _clean_text(spec.answer, shown, allowed)
    used = [slots[name] for name in SLOT.findall(spec.answer) if name in slots]
    if answer_contradicts_table(question, used):
        answer_missing = True  # the sum may be right but it is not the quantity our table gives
    nudge = _clean_nudge(spec.nudge, shown, allowed, answer, question)
    question_line, _, _ = _clean_text(spec.check_question or "", shown, allowed)
    follow_ups = [t for t in (_clean_text(f, shown, allowed)[0] for f in spec.follow_ups) if t]
    topic = _clean_text(spec.topic_guess or "", {}, allowed)
    topic_guess = topic[0] if topic[0] and not topic[1] and not topic[2] else None
    if answer_missing or answer_stray or (failed_numbers and not answer):
        # the answer needs, or held, a number we could not check: set-up only, no answer line
        return CheckedAnswer(
            answer="",
            steps=[CheckedStep(s.say) for s in steps if not s.value and not _DIGIT.search(s.say)],
            nudge=nudge,
            check_question=None,
            follow_ups=follow_ups,
            numbers_unchecked=True,
            topic_guess=topic_guess,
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
    )
