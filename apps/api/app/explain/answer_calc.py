"""A small, closed calculator for the `calc` field of an AnswerSpec step (ADR 0006, slice S4).

Not Python and not sympy: a tokenizer and a recursive-descent parser over a fixed grammar, so there
is nothing to inject into. It works on exact fractions (`factory/kernel/exact.frac`) and keeps a
dimension vector (`factory/kernel/units`), so `12 V / 4 ohm` is `3 A` and `12 V * 4 ohm` is refused
as an answer in amperes. Anything outside the grammar raises `CalcError`; the caller then drops
the step. The kernel itself is only read, never changed.

Grammar (whitespace between a number and a unit means multiply):
    expr   = term (("+" | "-") term)*          both sides must have the same dimension
    term   = unary (("*" | "/") unary)*
    unary  = "-" unary | power
    power  = atom ("^" unary)?                 the exponent must be a plain number
    atom   = number unit* | "(" expr ")" unit* | func "(" expr ")" | unit+ | slot
    func   = sin cos tan sqrt ln log exp abs   (sin/cos/tan take an angle: deg or rad, or a bare
                                                number read as radians)
           gcd lcm factorial nCr nPr           (exact whole numbers only; arguments split by ",")
A `slot` is v1..v9, the value of an earlier step. A named count (`die_faces`) is a small whole
number from `NAMED_COUNTS`, allowed only when the question names the thing. An exponent may be a
simple fraction (`^(1/3)`). Money (rupees) is a unit of its own dimension with a factor of 1.
"""

from __future__ import annotations

import math
import re
from collections.abc import Callable
from dataclasses import dataclass, replace
from fractions import Fraction

from app.factory.kernel.constants import atomic_mass, constant
from app.factory.kernel.exact import Reject, frac, rational_sqrt
from app.factory.kernel.units import parse_unit

# The kernel's six dimensions and one more, money: rupees must never mix with a physical unit.
Dim = tuple[int, ...]
ZERO: Dim = (0,) * 7
_MONEY: Dim = (0,) * 6 + (1,)


def dmul(a: Dim, b: Dim, power: int = 1) -> Dim:
    return tuple(x + power * y for x, y in zip(a, b, strict=True))


def is_money(dim: Dim) -> bool:
    return dim[6] != 0


def _kernel_unit(name: str) -> tuple[Fraction, Dim]:
    factor, dim = parse_unit(name)
    return factor, (*dim, 0)


MAX_CALC_CHARS = 200
MAX_TOKENS = 90
MAX_DEPTH = 12
MAX_EXPONENT = 12
MAX_DIGITS = 80  # of a numerator or denominator: no huge numbers
# the same limit in bits, so that a size is never read by turning a huge whole number into text
MAX_BITS = 267
MAX_POWER_BITS = 4096  # the size a power may grow to while it is worked out


class CalcError(ValueError):
    """The calculation is outside the grammar, or not meaningful (units, domain, size)."""


@dataclass(frozen=True)
class Quantity:
    """A value in SI units with its dimension. `exact` values are Fractions; others are floats
    (after sin, cos, ln, a non-square root or an angle in degrees)."""

    value: Fraction | float
    dim: Dim = ZERO

    @property
    def exact(self) -> bool:
        return isinstance(self.value, Fraction)


@dataclass(frozen=True)
class Grounding:
    """What a calc may take its numbers and units from (ADR 0006, round 5). `is_given` says whether
    a written number is the learner's or a fact card's; `canon` is the key for one number.
    `unit_ones` are units the question names by themselves ("a mole", "per kWh"): one of them may be
    written without a number from the question.
    `written` maps the key of a number the question wrote to the units written next to it, as
    (SI factor, dimension): such a number may carry one of those units and no other, and a bare
    count carries none. A number with no entry (a fact card's) is not restricted. Money is stricter:
    a currency may only follow a number the question wrote as money.
    `counts` are the named counts the question allows.
    `factors` (a number's key, or a slot name, to a multiplier) is only for the sensitivity test."""

    is_given: Callable[[str], bool]
    canon: Callable[[str], str]
    factors: dict[str, Fraction] | None = None
    unit_ones: frozenset[str] = frozenset()
    written: dict[str, frozenset[tuple[Fraction, Dim]]] | None = None
    counts: frozenset[str] = frozenset()


# Counts that are part of what a thing is: (value, what the prompt calls it). A calc may use one
# only when the question names the thing (`counts_named_in`). Not yet reviewed by the owner.
NAMED_COUNTS: dict[str, tuple[int, str]] = {
    "cards_in_deck": (52, "cards in a pack"),
    "suits_in_deck": (4, "suits"),
    "cards_in_suit": (13, "cards of one suit"),
    "cards_of_each_rank": (4, "kings, or aces, or sevens"),
    "face_cards_in_deck": (12, "face cards"),
    "red_cards_in_deck": (26, "red cards, or black cards"),
    "die_faces": (6, "faces of a die"),
    "coin_sides": (2, "sides of a coin"),
    "days_in_week": (7, "days in a week"),
    "months_in_year": (12, "months in a year"),
}
_CARD_COUNTS = tuple(n for n in NAMED_COUNTS if "card" in n or "suit" in n)
_CHANCE_COUNTS = frozenset({*_CARD_COUNTS, "die_faces", "coin_sides"})
# Beside a count of cards, faces or sides, the only pure numbers: "without replacement" takes one
# away, "a king or a queen" doubles, a percentage needs 100. A number of favourable outcomes the
# model counted in its head (`3 / die_faces`) is not one of them.
_BESIDE_CHANCE = frozenset({"0", "1", "2", "100"})
# (the question names the thing, and nothing that would change the count)
_COUNT_RULES: tuple[tuple[tuple[str, ...], str, str], ...] = (
    (
        _CARD_COUNTS,
        r"\b(?:deck|pack)\s+of\s+(?:52\b|(?:playing\s+)?cards\b)|\bplaying\s+cards\b",
        r"remov|missing|\blost\b|joker|discard|\badded\b|taken\s+out|\bdecks\b|\bpacks\b",
    ),
    (
        ("die_faces",),
        r"\bdice\b|\b(?:a|one|the|fair|each|single)\s+die\b",
        r"sided|faced|\bfaces?\b|hedr|numbered|marked|loaded|biased|unfair",
    ),
    (
        ("coin_sides",),
        r"\bcoins?\b(?=.*(?:toss|flip|head|tail))|(?:toss|flip)\w*\b.*\bcoins?\b",
        r"biased|unfair|loaded|both\s+sides|(?:two|double)[\s-]*headed",
    ),
    (
        ("days_in_week",),
        r"\bweek(?:s|ly)?\b",
        r"\bworking\b|\bschool\s+days\b|\bdays?\s+(?:a|per|each|in\s+a|every)\s+week\b",
    ),
    (("months_in_year",), r"\bmonth(?:s|ly)?\b", r"\blunar\b"),
)


def counts_named_in(question: str) -> frozenset[str]:
    """The named counts this question allows."""
    out: set[str] = set()
    for names, wanted, unless in _COUNT_RULES:
        if re.search(wanted, question, re.IGNORECASE | re.DOTALL) and not re.search(
            unless, question, re.IGNORECASE
        ):
            out.update(names)
    return frozenset(out)


_PREFIXED = {
    "k": "1000",
    "M": "1000000",
    "m": "1/1000",
    "u": "1/1000000",
    "n": "1/1000000000",
    "p": "1/1000000000000",
}
# Units the kernel table lacks, written with the kernel's own units (name -> (factor, expression)).
_EXTRA_BASE = {
    "V": ("1", "W/A"),
    "ohm": ("1", "W/A^2"),
    "Hz": ("1", "1/s"),
    "F": ("1", "C*C/J"),
    "H": ("1", "J/A^2"),
    "T": ("1", "N/A/m"),
    "Wb": ("1", "N*m/A"),
    "eV": ("1602176634/10000000000000000000000000000", "J"),  # 1.602176634e-19 J
    "atm": ("101325", "Pa"),
    "bar": ("100000", "Pa"),
    "rad": ("1", "1"),
    # The kernel's own litre has the dimension of length^4 (its table is pinned, so it is not edited
    # here): a litre is a volume, and these two rows take its place in this calculator.
    "L": ("1/1000", "m*m*m"),
    "mL": ("1/1000000", "m*m*m"),
    "kWh": ("3600000", "J"),
    "cal": ("4184/1000", "J"),  # the thermochemical calorie
    "kcal": ("4184", "J"),
    "dm": ("1/10", "m"),
    "day": ("86400", "s"),
    # revolutions per minute, counted like Hz; an angular speed needs 2 * pi (see answer_check)
    "rpm": ("1/60", "1/s"),
    "Wh": ("3600", "J"),
    "dioptre": ("1", "1/m"),
    "diopter": ("1", "1/m"),
}
# One currency, exact, no physical dimension. No paise and no other currency: no exchange rate.
_MONEY_NAMES = ("rupee", "rupees", "Rupee", "Rupees", "Rs", "INR")
_EXTRA_PREFIX_OK = ("V", "ohm", "Hz", "F", "H", "T", "Wb", "eV")
_BASE_PREFIX_OK = ("A", "N", "Pa", "J", "W", "C", "g", "m", "s", "L")


def _extra_units() -> dict[str, tuple[Fraction, Dim]]:
    table: dict[str, tuple[Fraction, Dim]] = {n: (Fraction(1), _MONEY) for n in _MONEY_NAMES}
    for name, (scale, expr) in _EXTRA_BASE.items():
        factor, dim = _kernel_unit(expr)
        table[name] = (Fraction(scale) * factor, dim)
    for name in _EXTRA_PREFIX_OK:
        factor, dim = table[name]
        for prefix, scale in _PREFIXED.items():
            table[prefix + name] = (factor * Fraction(scale), dim)
    for name in _BASE_PREFIX_OK:
        factor, dim = table[name] if name in table else _kernel_unit(name)
        for prefix in _PREFIXED:
            full = prefix + name
            if full in _EXTRA_BASE or _kernel_has(full):
                continue
            table[full] = (factor * Fraction(_PREFIXED[prefix]), dim)
    return table


def _kernel_has(name: str) -> bool:
    try:
        parse_unit(name)
    except Reject:
        return False
    return True


_EXTRA = _extra_units()
_NUMBER = re.compile(r"(?:\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+)?")
_IDENT = re.compile(r"[A-Za-z]+(?:_[A-Za-z]+)*")
# The only numbers a calc may hold that are not the learner's, a fact card's or a table constant:
# pure numbers for formulas (half, squares, cubes, percent, thousand) and the degree-radian factor.
# One list, here. A constant (g, N_A, a molar mass) is written by name and looked up (below).
PURE_NUMBERS = frozenset(
    {str(n) for n in range(13)}
    | {"24", "32", "60", "90", "180", "360", "3600", "0.5", "100", "1000"}
)
_ANGLE_UNITS = ("deg", "rad")  # dimensionless
# A pure number is written as an angle only inside sin, cos or tan, or when it is one of the angles
# a formula names (right, straight, full turn): never to turn a ratio into "degrees".
_FORMULA_ANGLES = ("90", "180", "360")
_TRIG = ("sin", "cos", "tan")
INTEGER_FUNCS = ("gcd", "lcm", "factorial", "nCr", "nPr")
_FUNCS = ("sin", "cos", "tan", "sqrt", "ln", "log", "exp", "abs", *INTEGER_FUNCS)
_SLOT = re.compile(r"v[1-9]")
_SPACE = re.compile(r"\s+")


def unit_factor(name: str) -> tuple[Fraction, Dim]:
    """One unit name to (SI factor, dimension); the kernel's table first, then the extras."""
    if name in _EXTRA:
        return _EXTRA[name]
    try:
        return _kernel_unit(name)
    except Reject as exc:
        raise CalcError(f"unknown unit {name!r}") from exc


def parse_unit_text(text: str) -> tuple[Fraction, Dim]:
    """`m/s^2`, `kg*m/s^2`, `V/m`: left to right like the kernel (each * or / applies to the next
    factor), with the extra units too."""
    if not text or len(text) > 40:
        raise CalcError("bad unit")
    tokens = re.split(r"([*/])", text.replace(" ", ""))
    factor, dim, op = Fraction(1), ZERO, "*"
    for index, token in enumerate(tokens):
        if index % 2 == 1:
            op = token
            continue
        match = re.fullmatch(r"([A-Za-z]+|1)(?:\^(-?\d))?", token)
        if not match:
            raise CalcError("bad unit")
        scale, base = (Fraction(1), ZERO) if match.group(1) == "1" else unit_factor(match.group(1))
        power = int(match.group(2) or 1) * (1 if op == "*" else -1)
        factor *= scale**power
        dim = dmul(dim, base, power)
    return factor, dim


def _tokens(text: str) -> list[tuple[str, str]]:
    text = _SPACE.sub(" ", text.strip())
    text = re.sub(r"₹\s*(\d+(?:\.\d+)?)", r"\1 rupees", text).replace("₹", "rupees")
    if not text or len(text) > MAX_CALC_CHARS:
        raise CalcError("empty or too long")
    out: list[tuple[str, str]] = []
    pos = 0
    while pos < len(text):
        ch = text[pos]
        if ch == " ":
            pos += 1
            continue
        num = _NUMBER.match(text, pos)
        if num:
            out.append(("num", num.group()))
            pos = num.end()
            continue
        ident = _IDENT.match(text, pos)
        if ident:
            word = ident.group()
            # a slot is v1..v9; `v1` has a digit, so match it before the letters-only pattern
            slot = _SLOT.match(text, pos)
            if slot and not text[slot.end() : slot.end() + 1].isalnum():
                out.append(("slot", slot.group()))
                pos = slot.end()
                continue
            if "_" in word:  # a constant by name, from the reviewed table (g_earth, N_A, M_Fe)
                out.append(("const", word))
            else:
                out.append(("id", word))
            pos = ident.end()
            continue
        if ch in "+-*/^(),":
            out.append((ch, ch))
            pos += 1
            continue
        raise CalcError(f"character {ch!r} is not allowed")
    if len(out) > MAX_TOKENS:
        raise CalcError("too long")
    return out


class _Parser:
    def __init__(
        self,
        tokens: list[tuple[str, str]],
        slots: dict[str, Quantity],
        grounding: Grounding | None = None,
    ) -> None:
        self.tokens = tokens
        self.pos = 0
        self.slots = slots
        self.depth = 0
        self.grounding = grounding  # None: the older, permissive reading (used by the formulas)
        self.angle_scale = Fraction(1)  # only `angle_power` changes it
        self.trig = 0  # how many sin / cos / tan brackets we are inside

    def unit_ahead(self, offset: int = 0) -> bool:
        index = self.pos + offset
        return index < len(self.tokens) and _is_unit_token(self.tokens[index])

    def units_after_one(self, value: Quantity) -> Quantity:
        name = self.take()[1]
        scale, dim = self.unit_power(name)
        return Quantity(_combine(value.value, scale, "*"), dmul(value.dim, dim))

    def unit_group(self, value: Quantity) -> Quantity:
        """`20 m/s`, `3 kg*m/s^2`: a unit expression written right after a number the question
        gave. A `/` or `*` followed by another unit stays inside the group."""
        value = self.units_after(value)
        while self.peek() in ("*", "/") and self.unit_ahead(1):
            op = self.take()[0]
            name = self.take()[1]
            scale, dim = self.unit_power(name)
            if op == "/":
                value = Quantity(_combine(value.value, scale, "/"), dmul(value.dim, dim, -1))
            else:
                value = Quantity(_combine(value.value, scale, "*"), dmul(value.dim, dim))
            value = self.units_after(value)
        return value

    def given_unit_group(self, text: str, value: Quantity) -> Quantity:
        """The number `text` with the unit group written after it, when the question wrote that
        unit next to that number. An angle (deg, rad) has no dimension and is always allowed."""
        assert self.grounding is not None
        group = self.unit_group(Quantity(Fraction(1)))
        written = self.grounding.written
        allowed = written.get(self.grounding.canon(text)) if written is not None else None
        if is_money(group.dim) and (group.value, group.dim) not in (allowed or ()):
            raise CalcError("the question did not write this number as money")
        if allowed is not None and frac(text) == 0 and not allowed:
            allowed = None  # "from 0 to 20 m/s": nothing is nothing in any unit
        if allowed is not None and (group.value, group.dim) != (1, ZERO):
            angle = group.dim == ZERO and group.value == math.pi / 180
            named_one = text == "1" and any(
                (group.value, group.dim) == unit_factor(name) for name in self.grounding.unit_ones
            )
            if not (angle or named_one or (group.value, group.dim) in allowed):
                raise CalcError("the question did not write that unit next to this number")
        return Quantity(_combine(value.value, group.value, "*"), dmul(value.dim, group.dim))

    def peek(self) -> str:
        return self.tokens[self.pos][0] if self.pos < len(self.tokens) else "end"

    def take(self) -> tuple[str, str]:
        tok = self.tokens[self.pos]
        self.pos += 1
        return tok

    def parse(self) -> Quantity:
        result = self.expr()
        if self.peek() != "end":
            raise CalcError("unexpected text after the expression")
        return result

    def expr(self) -> Quantity:
        self.depth += 1
        if self.depth > MAX_DEPTH:
            raise CalcError("too deep")
        left = self.term()
        while self.peek() in ("+", "-"):
            op = self.take()[0]
            right = self.term()
            if left.dim != right.dim:
                raise CalcError("cannot add or subtract different units")
            left = Quantity(_combine(left.value, right.value, op), left.dim)
        self.depth -= 1
        return _bounded(left)

    def term(self) -> Quantity:
        left = self.unary()
        while self.peek() in ("*", "/"):
            op = self.take()[0]
            right = self.unary()
            if op == "/":
                if _is_zero(right.value):
                    raise CalcError("division by zero")
                left = Quantity(
                    _combine(left.value, right.value, "/"), dmul(left.dim, right.dim, -1)
                )
            else:
                left = Quantity(_combine(left.value, right.value, "*"), dmul(left.dim, right.dim))
            left = _bounded(left)
        return left

    def unary(self) -> Quantity:
        if self.peek() == "-":
            self.take()
            inner = self.unary()
            return Quantity(-inner.value, inner.dim)
        return self.power()

    def power(self) -> Quantity:
        base = self.atom()
        if self.peek() == "^":
            self.take()
            exponent = self.unary()
            if exponent.dim != ZERO or not exponent.exact:
                raise CalcError("the exponent must be a plain number")
            base = _power(base, exponent.value)  # type: ignore[arg-type]
        return base

    def units_after(self, value: Quantity) -> Quantity:
        """`12 V`, `(3 m/s)` then `^2`: unit names directly after a value multiply it."""
        while self.peek() == "id" and self.tokens[self.pos][1] not in _FUNCS:
            name = self.take()[1]
            scale, dim = self.unit_power(name)
            value = Quantity(_combine(value.value, scale, "*"), dmul(value.dim, dim))
        return value

    def unit_power(self, name: str) -> tuple[Fraction | float, Dim]:
        if name == "deg":
            scale: Fraction | float = math.pi / 180
            dim = ZERO
        else:
            scale, dim = unit_factor(name)
        if name in _ANGLE_UNITS:
            scale = _combine(scale, self.angle_scale, "*")
        if self.peek() == "^":
            # a unit's own power binds tighter than anything: m^2, s^-1
            save = self.pos
            self.take()
            sign = 1
            if self.peek() == "-":
                self.take()
                sign = -1
            if self.peek() == "num" and re.fullmatch(r"\d", self.tokens[self.pos][1]):
                exp = sign * int(self.take()[1])
                powered = scale**exp if isinstance(scale, Fraction) else float(scale) ** exp
                return powered, _dim_pow(dim, exp)
            self.pos = save
        return scale, dim

    def atom(self) -> Quantity:
        kind = self.peek()
        if kind == "num":
            text = self.take()[1]
            try:
                value: Quantity = Quantity(frac(text))
            except Reject as exc:
                raise CalcError("bad number") from exc
            _bounded(value)  # a literal of hundreds of digits is not a number of a school problem
            if self.grounding is None:
                return self.units_after(value)
            if not self.grounding.is_given(text):
                if text == "1" and self.peek() == "id":
                    if self.tokens[self.pos][1] in self.grounding.unit_ones:
                        return self.units_after_one(value)  # "a mole", "per kWh"
                if self.peek() == "id" and self.tokens[self.pos][1] in _ANGLE_UNITS:
                    if not (self.trig or text in _FORMULA_ANGLES):
                        raise CalcError("a pure number cannot be made an angle here")
                    return self.units_after_one(value)  # an angle has no dimension
                if self.unit_ahead():
                    raise CalcError("a pure number cannot carry a unit")
                return value
            factor = (self.grounding.factors or {}).get(self.grounding.canon(text))
            if factor is not None:
                value = Quantity(value.value * factor)
            return self.given_unit_group(text, value)
        if kind == "(":
            self.take()
            inner = self.expr()
            if self.peek() != ")":
                raise CalcError("missing )")
            self.take()
            if self.grounding is not None:
                if self.unit_ahead():
                    raise CalcError("a unit cannot follow a bracket")
                return inner
            return self.units_after(inner)
        if kind == "slot":
            name = self.take()[1]
            if name not in self.slots:
                raise CalcError(f"{name} has no value")
            slot = self.slots[name]
            factor = (self.grounding.factors or {}).get(name) if self.grounding else None
            if factor is not None:
                slot = Quantity(_combine(slot.value, factor, "*"), slot.dim)
            return slot
        if kind == "const":
            name = self.take()[1]
            if name in NAMED_COUNTS:
                if self.grounding is not None and name not in self.grounding.counts:
                    raise CalcError("the question does not name what this counts")
                const = Quantity(Fraction(NAMED_COUNTS[name][0]))
            else:
                const = _constant(name)
            factor = (self.grounding.factors or {}).get(name) if self.grounding else None
            if factor is not None:
                const = Quantity(_combine(const.value, factor, "*"), const.dim)
            return const
        if kind == "id":
            word = self.tokens[self.pos][1]
            if word == "pi":
                self.take()
                if self.grounding is not None:
                    return Quantity(math.pi)
                return self.units_after(Quantity(math.pi))
            if word in _FUNCS:
                self.take()
                if self.peek() != "(":
                    raise CalcError("a function needs (")
                self.take()
                self.trig += word in _TRIG
                args = [self.expr()]
                while self.peek() == ",":
                    self.take()
                    args.append(self.expr())
                self.trig -= word in _TRIG
                if self.peek() != ")":
                    raise CalcError("missing )")
                self.take()
                if word in INTEGER_FUNCS:
                    return _integer_function(word, args)
                if len(args) != 1:
                    raise CalcError(f"{word} takes one value")
                return _function(word, args[0])
            if self.grounding is not None:
                if word in self.grounding.unit_ones:
                    return self.units_after_one(Quantity(Fraction(1)))
                raise CalcError("a unit must follow a number the question gave")
            return self.units_after(Quantity(Fraction(1)))
        raise CalcError("expected a number, a unit or (")


def _constant(name: str) -> Quantity:
    """A constant by name from the reviewed table (`app/factory/kernel/constants.py`): `g_earth`,
    `N_A`, or `M_Fe` for a molar mass. Anything else is not a constant."""
    try:
        if name.startswith("M_"):
            value, unit = atomic_mass(name[2:]), "g/mol"
        else:
            const = constant(name)
            value, unit = const.value, const.unit
        factor, dim = parse_unit_text(unit)
        return Quantity(frac(value) * factor, dim)
    except (Reject, CalcError) as exc:
        raise CalcError(f"{name} is not a constant in our table") from exc


def literals(text: str) -> list[str]:
    """The numbers written into a calc."""
    return [tok for kind, tok in _tokens(text) if kind == "num"]


def _is_unit_token(tok: tuple[str, str]) -> bool:
    return tok[0] == "id" and tok[1] not in _FUNCS and tok[1] not in ("pi", "deg")


def pure_mixes(text: str, is_given: Callable[[str], bool]) -> bool:
    """True when two pure numbers (not given, or pi) meet through an operator, brackets ignored:
    `100 * 3 + 4 * 10`. A question with no numbers may use one pure number at a time as a plain
    multiplier, divisor or exponent of a named constant, never a number built from pure ones."""
    previous = ""  # "pure", "op" or "other" (a constant, a given number, a slot)
    before_op = ""
    for kind, tok in _tokens(text):
        if kind in ("(", ")") or (kind == "id" and (tok in _FUNCS or tok in _ANGLE_UNITS)):
            continue
        if kind in "+-*/^":
            if previous != "op":
                before_op = previous
            previous = "op"
            continue
        pure = (kind == "num" and not is_given(tok)) or (kind == "id" and tok == "pi")
        if pure and previous == "op" and before_op == "pure":
            return True
        before_op, previous = previous, "pure" if pure else "other"
    return False


def negated_literals(text: str) -> set[str]:
    """The numbers of a calc that are written with a unary minus everywhere they appear."""
    tokens = _tokens(text)
    negated: set[str] = set()
    bare: set[str] = set()
    for index, (kind, tok) in enumerate(tokens):
        if kind != "num":
            continue
        unary = (
            index > 0
            and tokens[index - 1][0] == "-"
            and (index == 1 or tokens[index - 2][0] in ("+", "-", "*", "/", "(", ","))
        )
        (negated if unary else bare).add(tok)
    return negated - bare


def counts_chance(text: str) -> bool:
    """Does the calc name a count of cards, faces or sides?"""
    return any(kind == "const" and tok in _CHANCE_COUNTS for kind, tok in _tokens(text))


def negated_powers(text: str) -> set[str]:
    """The numbers written `-n^...`: the minus applies after the power, so `-3^2` is -9."""
    tokens = _tokens(text)
    return {
        tok
        for index, (kind, tok) in enumerate(tokens)
        if kind == "num"
        and index > 0
        and tokens[index - 1][0] == "-"
        and (index == 1 or tokens[index - 2][0] in ("+", "-", "*", "/", "(", ","))
        and index + 1 < len(tokens)
        and tokens[index + 1][0] == "^"
    }


def times_hundred(text: str, is_given: Callable[[str], bool]) -> bool:
    """Is the whole calc "something * 100" (or "100 * something")? Only then is its value a
    percentage: not `20 / (50 * 100)` or `x * 100 / 100`. This reads the shape, not the ratio."""
    tokens = _tokens(text)
    depth = 0
    factors: list[list[str]] = [[]]
    operators: list[str] = []
    previous = ""
    for kind, tok in tokens:
        depth += (kind == "(") - (kind == ")")
        if depth == 0 and kind in ("+", "-") and previous in ("num", "id", "const", "slot", ")"):
            return False
        if depth == 0 and kind in ("*", "/"):
            operators.append(kind)
            factors.append([])
        else:
            factors[-1].append(tok)
        previous = kind
    if not operators:
        return False
    only_one = sum(tok == "100" for _, tok in tokens) == 1
    if operators[-1] == "*" and factors[-1] == ["100"]:
        return only_one or is_given("100")  # "30 / 100 * 100" when the question says 100
    return operators[0] == "*" and factors[0] == ["100"] and only_one


def constants_used(text: str) -> set[str]:
    """The named constants and counts of a calc."""
    return {tok for kind, tok in _tokens(text) if kind == "const"}


def slots_used(text: str) -> list[str]:
    """The earlier-step values (v1..v9) a calc reads."""
    return [tok for kind, tok in _tokens(text) if kind == "slot"]


def _dim_pow(dim: Dim, exp: int) -> Dim:
    return tuple(x * exp for x in dim)  # type: ignore[return-value]


def _is_zero(value: Fraction | float) -> bool:
    return value == 0


def _combine(a: Fraction | float, b: Fraction | float, op: str) -> Fraction | float:
    if isinstance(a, Fraction) and isinstance(b, Fraction):
        if op == "+":
            return a + b
        if op == "-":
            return a - b
        if op == "*":
            return a * b
        return a / b
    x, y = float(a), float(b)
    if op == "+":
        return x + y
    if op == "-":
        return x - y
    if op == "*":
        return x * y
    return x / y


def _bounded(q: Quantity) -> Quantity:
    value = q.value
    if isinstance(value, Fraction):
        if (
            abs(value.numerator).bit_length() > MAX_BITS
            or value.denominator.bit_length() > MAX_BITS
        ):
            raise CalcError("number too large")
    elif not math.isfinite(value) or abs(value) > 1e200:
        raise CalcError("number out of range")
    return q


def _power(base: Quantity, exponent: Fraction) -> Quantity:
    if exponent.denominator == 1:
        n = int(exponent)
        if abs(n) > MAX_EXPONENT:
            raise CalcError("exponent too large")
        if n < 0 and _is_zero(base.value):
            raise CalcError("division by zero")
        if isinstance(base.value, Fraction):
            size = max(abs(base.value.numerator).bit_length(), base.value.denominator.bit_length())
            if size * abs(n) > MAX_POWER_BITS:
                raise CalcError("number too large")
            return _bounded(Quantity(base.value**n, _dim_pow(base.dim, n)))
        return _bounded(Quantity(float(base.value) ** n, _dim_pow(base.dim, n)))
    if exponent == Fraction(1, 2):
        return _function("sqrt", base)
    return _root_power(base, exponent)


def _nth_root(value: int, n: int) -> int | None:
    """The exact n-th root of a whole number >= 0, or None."""
    guess = round(value ** (1 / n))
    return next((r for r in (guess - 1, guess, guess + 1) if r >= 0 and r**n == value), None)


def _root_power(base: Quantity, exponent: Fraction) -> Quantity:
    """`^(1/3)`, `^(2/3)`: a simple fraction, of a value that is not negative, whose unit has a
    root (the cube root of cm^3 is cm)."""
    p, q = exponent.numerator, exponent.denominator
    if q > MAX_EXPONENT or abs(p) > MAX_EXPONENT:
        raise CalcError("only simple fractions as exponents")
    if any(d * p % q for d in base.dim):
        raise CalcError("cannot take this root of this unit")
    dim = tuple(d * p // q for d in base.dim)
    if base.value < 0:
        raise CalcError("root of a negative number")
    if p < 0 and _is_zero(base.value):
        raise CalcError("division by zero")
    if isinstance(base.value, Fraction):
        top = _nth_root(base.value.numerator, q)
        bottom = _nth_root(base.value.denominator, q)
        if top is not None and bottom is not None:
            return _bounded(Quantity(Fraction(top, bottom) ** p, dim))
    return _bounded(Quantity(float(base.value) ** (p / q), dim))


def _integer_function(name: str, args: list[Quantity]) -> Quantity:
    """gcd, lcm, factorial, nCr, nPr on exact whole numbers, small enough to be cheap."""
    values: list[int] = []
    for arg in args:
        v = arg.value
        if arg.dim != ZERO or not isinstance(v, Fraction) or v.denominator != 1 or v < 0:
            raise CalcError(f"{name} needs whole numbers")
        values.append(int(v))
    if name in ("gcd", "lcm"):
        if not 2 <= len(values) <= 6 or not all(1 <= v <= 10**12 for v in values):
            raise CalcError(f"{name} needs two to six positive whole numbers")
        out = math.gcd(*values) if name == "gcd" else math.lcm(*values)
    elif name == "factorial":
        if len(values) != 1 or values[0] > 50:
            raise CalcError("factorial needs one whole number up to 50")
        out = math.factorial(values[0])
    else:
        if len(values) != 2 or not values[1] <= values[0] <= 100:
            raise CalcError(f"{name} needs n and r with r <= n <= 100")
        out = math.comb(*values) if name == "nCr" else math.perm(*values)
    return _bounded(Quantity(Fraction(out)))


def _angle(q: Quantity) -> float:
    if q.dim != ZERO:
        raise CalcError("an angle has no units")
    return float(q.value)


def _function(name: str, arg: Quantity) -> Quantity:
    if name == "abs":
        magnitude: Fraction | float = -arg.value if arg.value < 0 else arg.value
        return Quantity(magnitude, arg.dim)
    if name == "sqrt":
        if any(d % 2 for d in arg.dim):
            raise CalcError("cannot take the square root of this unit")
        half = tuple(d // 2 for d in arg.dim)
        if float(arg.value) < 0:
            raise CalcError("square root of a negative number")
        if isinstance(arg.value, Fraction):
            exact = rational_sqrt(arg.value)
            if exact is not None:
                return Quantity(exact, half)  # type: ignore[arg-type]
        return Quantity(math.sqrt(float(arg.value)), half)  # type: ignore[arg-type]
    if arg.dim != ZERO:
        raise CalcError(f"{name} needs a plain number or an angle")
    x = float(arg.value)
    try:
        if name == "sin":
            out = math.sin(x)
        elif name == "cos":
            out = math.cos(x)
        elif name == "tan":
            out = math.tan(x)
        elif name == "ln":
            out = math.log(x)
        elif name == "log":
            out = math.log10(x)
        else:
            out = math.exp(x)
    except (ValueError, OverflowError) as exc:
        raise CalcError(f"{name} is not defined here") from exc
    return _bounded(Quantity(_snap(name, x, out)))


def _snap(name: str, x: float, out: float) -> Fraction | float:
    """sin(30 deg) is 1/2, not 0.49999999999999994: snap a result within 1e-12 of a simple
    fraction (denominator up to 12) to that exact fraction, so exact sums stay exact."""
    if name in ("sin", "cos", "tan"):
        guess = Fraction(out).limit_denominator(12)
        if abs(float(guess) - out) < 1e-12:
            return guess
    return out


def evaluate(
    text: str, slots: dict[str, Quantity] | None = None, grounding: Grounding | None = None
) -> Quantity:
    """The value and dimension of `text`. Raises CalcError for anything not allowed. With a
    `grounding`, a unit may only follow a number the question gave (or a named constant or an
    earlier step's value): never a pure number, a bracket or on its own."""
    try:
        return _bounded(_Parser(_tokens(text), slots or {}, grounding).parse())
    except (
        CalcError,
        ZeroDivisionError,
        OverflowError,
        RecursionError,
        ValueError,
        MemoryError,
    ) as exc:
        if isinstance(exc, CalcError):
            raise
        raise CalcError(type(exc).__name__) from exc


def angle_power(text: str, slots: dict[str, Quantity], angle_slots: set[str]) -> int | None:
    """How an already checked calc grows with its angles. Every `deg`, `rad` and earlier angle is
    made 10% larger: 1 means the result is an angle, 0 that it does not depend on the size of the
    angle (a ratio, or no angle at all). None means angles and bare numbers were added together
    (`360 - v1`), which means nothing. A function (sin, ln, ...) may give any growth: 0 then."""
    step = Fraction(11, 10)
    bumped = {
        name: Quantity(_combine(q.value, step, "*"), q.dim) if name in angle_slots else q
        for name, q in slots.items()
    }
    try:
        base = evaluate(text, slots)
        parser = _Parser(_tokens(text), bumped)
        parser.angle_scale = step
        other = _bounded(parser.parse()).value
    except (CalcError, ArithmeticError, RecursionError, ValueError, MemoryError):
        return None
    for power in (1, 0, 2, -1, -2, 3, -3):
        if not _differs(_combine(base.value, step**power, "*"), other):
            return power if base.value != 0 or power == 0 else 0
    used_function = any(kind == "id" and tok in _FUNCS for kind, tok in _tokens(text))
    return 0 if used_function else None


def depends_on_given(
    text: str,
    slots: dict[str, Quantity],
    grounded_slots: set[str],
    grounding: Grounding,
    include_constants: bool = False,
    chance_slots: frozenset[str] = frozenset(),
) -> bool:
    """Does every value in the calc do some work, and does the result rest on the question?

    Each distinct given value (and fact-card number), named constant and earlier step's value is
    raised by 10% in all of its places at once. One that changes nothing is padding
    (`x * N_A / N_A`, `20 s / 20 s`), and the answer is no. A given 0 is exempt (a zero cannot be
    raised by a share), and so is a 1 written without a unit; a 1 with a unit is a quantity. At
    least one of the values that moves the result must be the question's (or a grounded step's);
    a question with no numbers may rest on a constant instead (`include_constants`)."""
    base = evaluate(text, slots, grounding).value
    given = {grounding.canon(t) for t in _value_literals(text) if grounding.is_given(t)}
    used_slots = set(slots_used(text))
    constants = {tok for kind, tok in _tokens(text) if kind == "const"}
    counts = constants & set(NAMED_COUNTS)
    if (counts_chance(text) or used_slots & chance_slots) and (
        any(not grounding.is_given(t) and t not in _BESIDE_CHANCE for t in _value_literals(text))
        # 3 built as 2 + 1 is still a count made up; "1 - p" is how a complement is written
        or pure_mixes(re.sub(r"^\s*1\s*-", "", text), grounding.is_given)
    ):
        return False
    # a named count is there because the question named the thing: the result may rest on it
    anchors = given | (used_slots & grounded_slots) | counts
    whole = any(kind == "id" and tok in INTEGER_FUNCS for kind, tok in _tokens(text))
    if include_constants:  # a question with no numbers: a named constant is what it rests on
        anchors |= constants
    neutral = given & {"0"}
    if "1" in given and not _has_unit_after(text, "1", grounding.canon):
        neutral.add("1")
    neutral |= {name for name in used_slots if name in slots and _is_zero(slots[name].value)}
    moved: set[str] = set()
    for key in given | used_slots | constants:
        bumps = [Fraction(11, 10)]
        value = _plain_value(key, slots) if whole else None
        if value:
            # gcd and friends take whole numbers, so a value is moved by whole steps
            bumps = [(value + d) / value for d in (1, -1, 2, -2, 7)]
        changed = False
        for bump in bumps:
            bumped = replace(grounding, factors={**(grounding.factors or {}), key: bump})
            try:
                other = evaluate(text, slots, bumped).value
            except CalcError:
                # outside the integer functions a bump that breaks the sum shows it mattered;
                # inside them it shows nothing (gcd(x, 1) refuses 10.5 whether x matters or not)
                changed = changed or not whole
                continue
            changed = changed or _differs(base, other)
        if changed:
            moved.add(key)
        elif key not in neutral:
            return False
    return bool(moved & anchors)


def _plain_value(key: str, slots: dict[str, Quantity]) -> Fraction | None:
    """The number behind a sensitivity key: an earlier value, a count, or a given number."""
    if key in slots:
        value = slots[key].value
        return value if isinstance(value, Fraction) else None
    if key in NAMED_COUNTS:
        return Fraction(NAMED_COUNTS[key][0])
    try:
        return Fraction(key)
    except ValueError:
        return None


def _value_literals(text: str) -> list[str]:
    """The numbers of a calc that are values: the power of a unit (the 3 of "cm^3") is not one."""
    tokens = _tokens(text)
    out: list[str] = []
    for index, (kind, tok) in enumerate(tokens):
        if kind != "num":
            continue
        back = index - 2 if index and tokens[index - 1][0] == "-" else index - 1
        if back >= 1 and tokens[back][0] == "^" and _is_unit_token(tokens[back - 1]):
            continue
        out.append(tok)
    return out


def _has_unit_after(text: str, key: str, canon: Callable[[str], str]) -> bool:
    """Is the number with this key written with a unit anywhere in the calc?"""
    tokens = _tokens(text)
    return any(
        kind == "num" and canon(tok) == key and _is_unit_token(after)
        for (kind, tok), after in zip(tokens, tokens[1:], strict=False)
    )


def _differs(a: Fraction | float, b: Fraction | float) -> bool:
    if isinstance(a, Fraction) and isinstance(b, Fraction):
        return a != b
    scale = max(abs(float(a)), abs(float(b)), 1e-300)
    return abs(float(a) - float(b)) > 1e-9 * scale
