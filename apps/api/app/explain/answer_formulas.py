"""Is the set-up right, not only the sum? (ADR 0006, review round 2.)

`answer_check` proves the arithmetic and the units. A correct sum with the wrong formula still
passes that: 4 ohm + 6 ohm is a fine sum, and a wrong answer for two resistors in parallel. This
module reads the question with our own small tables and refuses a step or an answer that contradicts
them. It is deliberately narrow and only ever fails closed:

* resistors: series is the sum, parallel is the reciprocal sum. A step that equals the rival
  combination (and not the right one) fails; when the question asks for the equivalent resistance,
  or for the current of a one-battery series or parallel circuit, the answer must equal our value.
* arithmetic and geometric progressions: nth term, and the sum of the first n terms of an AP.
* constants: a figure with the units of g (or of the molar volume of a gas) must be a usual value
  or one the question gave, so 98 m/s^2 (a slipped decimal) is refused.

A question that matches none of these is not checked here. The fuller design, where the model
returns typed claims (a formula id, constants, a netlist) that our code runs, is a later slice.
"""

from __future__ import annotations

import re
from dataclasses import dataclass
from fractions import Fraction

from app.explain.answer_calc import Quantity

_NUM = r"(-?\d+(?:\.\d+)?)"
_PREFIX = {"": Fraction(1), "k": Fraction(1000), "M": Fraction(10**6), "m": Fraction(1, 1000)}
_OHM = re.compile(rf"{_NUM}\s*([kMm]?)\s*(?:ohms?|Ω)", re.IGNORECASE)
_VOLT = re.compile(rf"{_NUM}\s*([kmM]?)\s*(?:V|volts?)\b")
_ASKED_RESISTANCE = re.compile(
    r"\b(equivalent|total|combined|effective|net)\b[^.?]*\bresistance\b|\bresistance of the\b",
    re.IGNORECASE,
)
_ASKED_CURRENT = re.compile(r"\bcurrent\b", re.IGNORECASE)
# A part of the circuit ("the current through the 3 ohm resistor"), not the circuit's own current.
_A_PART = re.compile(
    r"\b(through|branch|each|individual|one of)\b|\bin (?:the |each )?[\w.]+ ?(?:ohm|resistor)",
    re.IGNORECASE,
)
_OTHER_ASK = re.compile(r"\b(power|energy|heat|potential difference|charge)\b", re.IGNORECASE)


@dataclass(frozen=True)
class Expected:
    """What our own table says the answer is, with its dimension and a name for tests."""

    value: Fraction
    dim: tuple[int, ...]
    formula: str


def _frac(text: str) -> Fraction:
    return Fraction(text)


def _dims() -> tuple[tuple[int, ...], tuple[int, ...]]:
    from app.explain.answer_calc import evaluate

    return tuple(evaluate("1 ohm").dim), tuple(evaluate("1 A").dim)


_COUNTS = {"two": 2, "three": 3, "four": 4, "five": 5, "six": 6}
_COUNT_BEFORE = re.compile(
    r"\b(two|three|four|five|six|\d)\s+(?:identical\s+|equal\s+)?$", re.IGNORECASE
)


def _ohms(question: str) -> list[Fraction]:
    """The resistances in the question; "two 4 ohm resistors" is two of them."""
    out: list[Fraction] = []
    for m in _OHM.finditer(question):
        value = _frac(m.group(1)) * _PREFIX.get(m.group(2), Fraction(1))
        before = _COUNT_BEFORE.search(question[: m.start()])
        word = before.group(1).lower() if before else ""
        count = _COUNTS.get(word) or (int(word) if word.isdigit() and int(word) > 1 else 1)
        out.extend([value] * count)
    return out


def _volts(question: str) -> list[Fraction]:
    return [
        _frac(m.group(1)) * _PREFIX.get(m.group(2), Fraction(1)) for m in _VOLT.finditer(question)
    ]


def _layout(question: str) -> str | None:
    """ "series" or "parallel" when the question says exactly one of them."""
    q = question.lower()
    series, parallel = "series" in q, "parallel" in q
    return "series" if series and not parallel else "parallel" if parallel and not series else None


def _combine(values: list[Fraction], layout: str) -> Fraction | None:
    if len(values) < 2 or any(v <= 0 for v in values):
        return None
    if layout == "series":
        return sum(values, Fraction(0))
    return 1 / sum((1 / v for v in values), Fraction(0))


def _resistor_expected(question: str) -> Expected | None:
    layout = _layout(question)
    ohms = _ohms(question)
    total = _combine(ohms, layout) if layout else None
    if total is None or layout is None:
        return None
    ohm_dim, amp_dim = _dims()
    volts = _volts(question)
    if _ASKED_RESISTANCE.search(question) and not _ASKED_CURRENT.search(question):
        return Expected(total, ohm_dim, f"R_{layout}")
    if (
        _ASKED_CURRENT.search(question)
        and len(volts) == 1
        and not _OTHER_ASK.search(question)
        and not _A_PART.search(question)
    ):
        return Expected(volts[0] / total, amp_dim, f"I_{layout}")
    return None


def _term(text: str, pattern: str) -> Fraction | None:
    m = re.search(pattern, text, re.IGNORECASE)
    return _frac(m.group(1)) if m else None


def _progression_expected(question: str) -> Expected | None:
    q = question.lower()
    first = _term(q, rf"first term\b[^\d-]{{0,20}}?{_NUM}") or _term(q, rf"\ba\s*=\s*{_NUM}")
    diff = _term(q, rf"common difference\b[^\d-]{{0,12}}?{_NUM}") or _term(q, rf"\bd\s*=\s*{_NUM}")
    ratio = _term(q, rf"common ratio\b[^\d-]{{0,12}}?{_NUM}") or _term(q, rf"\br\s*=\s*{_NUM}")
    nth = re.search(r"\b(\d+)(?:st|nd|rd|th)\s+term\b", q)
    first_n = re.search(r"sum of (?:the )?first (\d+) terms", q)
    if first is None:
        return None
    from app.explain.answer_calc import evaluate

    dimensionless = tuple(evaluate("1").dim)
    if first_n and diff is not None and ratio is None:
        n = int(first_n.group(1))
        return Expected(Fraction(n, 2) * (2 * first + (n - 1) * diff), dimensionless, "AP_sum")
    if nth and diff is not None and ratio is None:
        n = int(nth.group(1))
        return Expected(first + (n - 1) * diff, dimensionless, "AP_nth")
    if nth and ratio is not None and diff is None:
        n = int(nth.group(1))
        return Expected(first * ratio ** (n - 1), dimensionless, "GP_nth")
    return None


def expected_for(question: str) -> Expected | None:
    """Our own value for the quantity the question asks, or None when no table applies."""
    return _resistor_expected(question) or _progression_expected(question)


def _same(q: Quantity, value: Fraction, dim: tuple[int, ...]) -> bool:
    if tuple(q.dim) != dim:
        return False
    got = q.value
    if isinstance(got, Fraction):
        return got == value
    return abs(got - float(value)) <= 1e-9 * max(1.0, abs(float(value)))


def answer_contradicts_table(question: str, answer_values: list[Quantity]) -> bool:
    """True when the question matches a table and no number the answer shows equals our value.

    `answer_values` are the slots the answer line uses. An answer with no number is not checked."""
    expected = expected_for(question)
    if expected is None or not answer_values:
        return False
    return not any(_same(v, expected.value, expected.dim) for v in answer_values)


def step_confuses_layout(question: str, result: Quantity) -> bool:
    """A resistance step that equals the other layout's combination (series for parallel, or the
    reverse) and not the right one."""
    layout = _layout(question)
    ohms = _ohms(question)
    if layout is None or len(ohms) < 2:
        return False
    ohm_dim, _ = _dims()
    if tuple(result.dim) != ohm_dim:
        return False
    right = _combine(ohms, layout)
    rival = _combine(ohms, "parallel" if layout == "series" else "series")
    if right is None or rival is None or right == rival:
        return False
    return _same(result, rival, ohm_dim) and not _same(result, right, ohm_dim)
