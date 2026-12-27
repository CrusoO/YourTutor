"""The second guard of the answer lane: solve twice (ADR 0006). Correctness-critical.

A second model call solves the same question without seeing the first reply. This module holds its
reply shape and the comparison in code. The number check (`answer_check`) proves the arithmetic;
this looks for a wrong formula or set-up. It proves nothing when both runs make the same mistake.

Every value cited in the answer line must match one of the second solve's values: same dimension,
and equal to within 1% in SI units (two whole plain numbers must be equal). Two or more cited
values of one dimension must also come in the same order as the second solve's. A reply with more
values of a dimension than the answer line cites is a spread of guesses: no match. Anything that
cannot be read is no match.
"""

from __future__ import annotations

import json
import math
import re
from collections import Counter
from collections.abc import Sequence
from dataclasses import dataclass
from itertools import permutations
from pathlib import Path
from typing import Any

from pydantic import BaseModel, ConfigDict, Field, ValidationError, field_validator

from app.explain.answer_calc import ZERO, CalcError, parse_unit_text
from app.explain.answer_check import (
    _BRACKETED,
    _COUNT_LABELS,
    _DEGREE_UNITS,
    _MONEY_UNITS,
    _PERCENT_UNITS,
    _SUPERSCRIPT,
    _spaced_unit,
)

PROMPT_FILE = Path(__file__).parent / "prompts" / "answer_check.v2.md"
PROMPT_VERSION = "answer_check/v2"
MAX_TOKENS = 500
MAX_WORKING_CHARS = 800
MAX_VALUES = 3
REL_TOL = 0.01
SAME_TOL = 1e-9  # one value written in two units
ZERO_TOL = 1e-9  # only for an answer of 0: a tiny value (a charge) gets no absolute slack

# The API's JSON Schema subset has no `maxItems`: the model class below holds the limit.
SECOND_SCHEMA: dict[str, Any] = {
    "type": "object",
    "properties": {
        # first, so that the model works before it commits to a value (it writes in this order)
        "working": {"type": "string"},
        "values": {
            "type": "array",
            "items": {
                "type": "object",
                "properties": {
                    "value": {"type": "number"},
                    "unit": {"type": "string"},
                    "label": {"type": "string"},
                },
                "required": ["value", "unit", "label"],
                "additionalProperties": False,
            },
        },
        "can_solve": {"type": "boolean"},
    },
    "required": ["working", "values", "can_solve"],
    "additionalProperties": False,
}


class SecondValue(BaseModel):
    model_config = ConfigDict(extra="ignore", strict=True)

    value: float = Field(allow_inf_nan=False)
    unit: str = Field(max_length=40)
    # a word or two of the question's own ("larger"): lets the answer line be compared by name
    label: str = Field(default="", max_length=40)


class SecondSolve(BaseModel):
    model_config = ConfigDict(extra="ignore", strict=True)

    # Only there so the model has room to work: never compared, shown, logged or stored.
    working: str = Field(default="", repr=False)
    values: list[SecondValue] = Field(max_length=MAX_VALUES)
    can_solve: bool

    @field_validator("working", mode="before")
    @classmethod
    def _cut(cls, text: Any) -> Any:
        """A long working is cut, not refused: the values are what counts."""
        return text[:MAX_WORKING_CHARS] if isinstance(text, str) else text


def parse_second(text: str) -> SecondSolve | None:
    """The second solve in a model reply, or None when it is not valid JSON of the right shape."""
    try:
        return SecondSolve.model_validate(json.loads(text))
    except (ValueError, ValidationError, RecursionError, MemoryError):
        return None  # also a reply nested so deep that the JSON reader gives up


@dataclass(frozen=True)
class _Read:
    """A quantity in SI units. The kind is the dimension, or "angle" (in radians), so that an angle
    never matches a bare number. `whole` is a plain number written as a whole one (a count)."""

    value: float
    kind: object
    whole: bool = False


_SHOWN = re.compile(r"^(-?\d+(?:\.\d+)?)(?:\s*×\s*10\^(-?\d+))?\s*(.*)$")
_POWER_SIGN = re.compile(r"⁻?[⁰¹²³⁴⁵⁶⁷⁸⁹]+")


def _read(value: float, unit: str, power_of_ten: bool = False) -> _Read | None:
    unit = _POWER_SIGN.sub(
        lambda m: "^" + m.group().replace("⁻", "-").translate(_SUPERSCRIPT), unit.strip()
    )
    unit = unit.replace("µ", "u").replace("μ", "u").replace("Ω", "ohm").replace("Ω", "ohm")
    unit = _BRACKETED.sub(r"/\1/\2", unit.replace("·", "*"))
    # a value written as a × 10^n is a size, not a count
    whole = not power_of_ten and float(value).is_integer()
    if unit in _DEGREE_UNITS:
        return _Read(math.radians(value), "angle")
    if unit == "rad":
        return _Read(value, "angle")
    if unit in _PERCENT_UNITS:
        return _Read(value / 100, ZERO, whole)
    if unit in _MONEY_UNITS:
        unit = "rupees"
    if not unit or unit.lower() in _COUNT_LABELS:
        return _Read(value, ZERO, whole)
    try:
        factor, dim = parse_unit_text(_spaced_unit(unit))
    except CalcError:
        return None
    return _Read(value * float(factor), dim, whole and dim == ZERO)


def _read_shown(shown: str, percent: bool) -> _Read | None:
    """A value as the answer line shows it ("5 × 10^-5 C"). A bare value with "%" or "percent"
    right after its slot (`percent`) is read as a percentage."""
    match = _SHOWN.match(shown.strip())
    if match is None:
        return None
    power = match.group(2)
    value = float(match.group(1)) * 10.0 ** int(power or 0)
    unit = match.group(3) or ("%" if percent else "")
    return _read(value, unit, power is not None)


def _close(mine: _Read, other: _Read) -> bool:
    if mine.kind != other.kind:
        return False
    if mine.whole and other.whole:
        return mine.value == other.value  # 99 students are not 100
    if mine.value == 0:
        return abs(other.value) <= ZERO_TOL
    return math.isclose(mine.value, other.value, rel_tol=REL_TOL, abs_tol=0.0)


def _per_kind(reads: list[_Read]) -> Counter[object]:
    """How many different values there are of each kind: 10 m/s and 36 km/h are one."""
    seen: list[_Read] = []
    for read in reads:
        if not any(
            read.kind == s.kind and math.isclose(read.value, s.value, rel_tol=SAME_TOL)
            for s in seen
        ):
            seen.append(read)
    return Counter(read.kind for read in seen)


# Words that make the order of values matter: "the larger and the smaller", "first and second".
# A STRONG word says it alone. A WEAK word ("maximum", "first", "second") is in many questions that
# ask for one value ("the maximum height", "after the first hour"): it orders the answer only when
# a second order word qualifies the other value ("the maximum and the minimum").
_STRONG_ORDER = re.compile(
    r"\b(?:larger|smaller|largest|smallest|bigger|biggest|greater|greatest|less|lesser|former|"
    r"latter|older|oldest|younger|youngest|elder|eldest|higher|highest|lower|lowest|taller|"
    r"shorter|heavier|lighter|faster|slower|respectively)\b"
    r"|बड़ा|बड़ी|छोटा|छोटी|पहला|पहली|दूसरा|दूसरी|क्रमशः",
    re.IGNORECASE,
)
_WEAK_ORDER = re.compile(
    r"\b(?:least|more|most|first|second|third|maximum|minimum|max|min|initial|final|upper)\b",
    re.IGNORECASE,
)


def _asks_order(question: str) -> bool:
    if _STRONG_ORDER.search(question):
        return True
    return len({m.group(0).lower() for m in _WEAK_ORDER.finditer(question)}) >= 2


def agrees(
    shown: list[str],
    values: list[SecondValue],
    percent: Sequence[bool] = (),
    answer: str = "",
    question: str = "",
) -> bool:
    """Does every value in the answer line match one of the second solve's values, with no spare
    values on the second side? `percent` says, for each shown value, that "%" follows its slot.
    `answer` (the line as shown) and `question` decide how two or more values of one dimension are
    compared: by the label the second solve gave each, where the label is in the answer line;
    otherwise by position when the question names an order ("larger", "first"); otherwise as a
    set."""
    mine = [
        _read_shown(text, index < len(percent) and percent[index])
        for index, text in enumerate(shown)
    ]
    others = [_read(v.value, v.unit) for v in values]
    cited = [read for read in mine if read is not None]
    solved = [read for read in others if read is not None]
    if not shown or len(cited) < len(mine) or len(solved) < len(others):
        return False
    if _per_kind(solved) - _per_kind(cited):  # more of a dimension than the answer line cites
        return False
    if not all(any(_close(m, o) for o in solved) for m in cited):
        return False
    labels = [v.label.strip().lower() for v in values]  # `others` has no None: checked above
    places = _places(shown, answer)
    ordered = _asks_order(question)
    names = _names(answer, places) if places is not None and len(places) == len(cited) else None
    for kind in {read.kind for read in cited}:
        idx = [i for i, read in enumerate(cited) if read.kind == kind]
        if len(idx) >= 2 and names is not None and _names_each(names, idx):
            # The line gives each value its own name (x = 4 and y = 6, the larger is 12): the
            # second solve's values must pair with those names, or nothing is shown.
            verdict = _by_label(cited, solved, labels, places, answer, kind)
            if verdict is None:
                verdict = _by_question_order(cited, solved, names, idx, question, kind)
            if not verdict:
                return False
        elif ordered and not _same_order(cited, solved, kind):
            return False  # no names in the line: the order the question asks for, else a set
    return True


# Words that are not a name for a value: they link, introduce or collect it ("the roots are 2 and
# 3"), or say that it is an answer.
_NOT_NAMES = frozenset(
    "a an the is are was were be been being am equals equal equate gets get got gives give given "
    "has have had having then so thus hence we you i it its this that these those there here "
    "and or nor but of to for in on at by as with from than also too only both either each "
    "which what who whom whose when where while if not no yes now therefore answer answers "
    "solution solutions result results value values number numbers root roots final total "
    "comes come becomes become makes make takes take means mean about approximately roughly "
    "है हैं और या का की के को से में पर तो कि था थे थी हुआ हुई ने भी "
    "hai hain aur ya ka ki ke ko se mein par".split()
)
_WORD = re.compile(r"[^\W\d_]+(?:'[^\W\d_]+)?")


def _tokens(text: str) -> set[str]:
    """The words of a stretch of the answer line that could name a value."""
    words = [w.lower().removesuffix("'s") for w in _WORD.findall(text)]
    # a plural right before "are" collects the values ("the angles are 50 and 60"): not a name
    collective = {
        words[i] for i in range(len(words) - 1) if words[i + 1] in ("are", "were", "hain", "हैं")
    }
    return {w for w in words if w not in _NOT_NAMES and w not in collective}


def _names(answer: str, places: list[tuple[int, int]] | None) -> list[set[str]] | None:
    """For each value of the line, the name words in the stretch before it and after it (up to the
    neighbouring values)."""
    if places is None:
        return None
    out: list[set[str]] = []
    for i, (start, end) in enumerate(places):
        before = answer[places[i - 1][1] if i else 0 : start]
        after = answer[end : places[i + 1][0] if i + 1 < len(places) else len(answer)]
        out.append(_tokens(before) | _tokens(after))
    return out


def _names_each(names: list[set[str]], mine: list[int]) -> bool:
    """Does the line give every one of these values a name of its own? "x = 2 or x = 3" and "the
    roots are 2 and 3" do not: the values are a list, and the order does not matter."""
    chosen = [names[i] for i in mine]
    return all(chosen) and len(set().union(*chosen)) >= len(mine)


def _by_question_order(
    cited: list[_Read],
    solved: list[_Read],
    names: list[set[str]],
    mine: list[int],
    question: str,
    kind: object,
) -> bool:
    """No label paired the values with the second solve's. Last resort: the values in the order the
    question first names them, against the second solve's own order. That order is only the
    question's when it is not the smallest-first default, so a list that ascends proves nothing
    (it may be either): then nothing is shown. A name the question does not contain: nothing."""
    low = question.lower()
    ranks: list[int] = []
    for i in mine:
        spots = [
            m.start()
            for word in names[i]
            if (m := re.search(rf"(?<!\w){re.escape(word)}(?:s|'s)?(?!\w)", low))
        ]
        if not spots:
            return False
        ranks.append(min(spots))
    if len(set(ranks)) < len(ranks):
        return False
    theirs = [read for read in solved if read.kind == kind]
    in_order = [cited[i] for _, i in sorted(zip(ranks, mine, strict=True))]
    if len(theirs) != len(in_order):
        return False
    if all(a.value < b.value for a, b in zip(theirs, theirs[1:], strict=False)):
        return False
    return all(_close(a, b) for a, b in zip(in_order, theirs, strict=True))


def _places(shown: list[str], answer: str) -> list[tuple[int, int]] | None:
    """Where each shown value stands in the answer line (they come in the order of the line)."""
    spots: list[tuple[int, int]] = []
    at = 0
    for text in shown:
        found = answer.find(text, at)
        if found < 0:
            return None
        spots.append((found, found + len(text)))
        at = found + len(text)
    return spots


_LABEL_FILLER = frozenset({"value", "of", "the", "a", "an", "number", "answer"})


def _label_spot(label: str, answer: str) -> tuple[int, int] | None:
    """Where a label is in the answer line, as a whole word (or words), upper or lower case: the
    whole label ("larger number"), else its core without "value of" and "the" ("x" for "value of
    x", "the x"), else one of its words of 4 letters or more. A label that is in the line twice, or
    not at all, has no place."""
    low = answer.lower()
    core = " ".join(w for w in label.split() if w not in _LABEL_FILLER)
    for word in dict.fromkeys(
        [label, core, *[w for w in core.split() if len(w) >= 4]]
    ):  # longest first
        if not word:
            continue
        found = list(re.finditer(rf"(?<!\w){re.escape(word)}(?:s|'s)?(?!\w)", low))
        if len(found) == 1:
            return found[0].start(), found[0].end()
        if found:
            return None  # twice: it cannot say which value it names
    return None


def _by_label(
    cited: list[_Read],
    solved: list[_Read],
    labels: list[str],
    places: list[tuple[int, int]] | None,
    answer: str,
    kind: object,
) -> bool | None:
    """Compare the values of one dimension by label. None when two or more values are cited and
    some cannot be paired with a label (then position or the set decides); False when the line
    puts a label next to a value that is not the one the second solve gave under it."""
    mine = [i for i, read in enumerate(cited) if read.kind == kind]
    if len(mine) < 2 or places is None or len(places) != len(cited):
        return None
    named = [
        (spot, read)
        for label, read in zip(labels, solved, strict=True)
        if label and read.kind == kind and (spot := _label_spot(label, answer))
    ]
    if not named or len(named) > len(mine):
        return None

    def gap(spot: tuple[int, int], i: int) -> int:
        return max(places[i][0] - spot[1], spot[0] - places[i][1], 0)

    # each label goes to the value it stands nearest to, no value taken twice; a tie is no pair
    plans = sorted(
        (sum(gap(spot, i) for (spot, _), i in zip(named, pick, strict=True)), pick)
        for pick in permutations(mine, len(named))
    )
    if len(plans) > 1 and plans[0][0] == plans[1][0]:
        return None
    best = plans[0][1]
    if not all(_close(cited[i], read) for (_, read), i in zip(named, best, strict=True)):
        return False
    paired = set(best)
    return True if paired >= set(mine) else None


def _same_order(cited: list[_Read], solved: list[_Read], kind: object) -> bool:
    """Values of one dimension cited in the answer line come in the order the second solve gave
    them (the prompt asks for the order of the question): "the larger is 8 and the smaller is 12"
    is not "12, 8". A value cited twice may sit on one solved value."""
    mine = [read for read in cited if read.kind == kind]
    theirs = [read for read in solved if read.kind == kind]
    at = 0
    for read in mine if len(mine) > 1 else []:
        found = next((i for i in range(at, len(theirs)) if _close(read, theirs[i])), None)
        if found is None:
            return False
        at = found
    return True
