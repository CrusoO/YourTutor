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
A `slot` is v1..v9, the value of an earlier step.
"""

from __future__ import annotations

import math
import re
from collections.abc import Callable
from dataclasses import dataclass, replace
from fractions import Fraction

from app.factory.kernel.constants import atomic_mass, constant
from app.factory.kernel.exact import Reject, frac, rational_sqrt
from app.factory.kernel.units import ZERO, Dim, dmul, parse_unit

MAX_CALC_CHARS = 200
MAX_TOKENS = 90
MAX_DEPTH = 12
MAX_EXPONENT = 12
MAX_DIGITS = 80  # of a numerator or denominator: no huge numbers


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
    count carries none. A number with no entry (a fact card's) is not restricted.
    `factors` (a number's key, or a slot name, to a multiplier) is only for the sensitivity test."""

    is_given: Callable[[str], bool]
    canon: Callable[[str], str]
    factors: dict[str, Fraction] | None = None
    unit_ones: frozenset[str] = frozenset()
    written: dict[str, frozenset[tuple[Fraction, Dim]]] | None = None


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
}
_EXTRA_PREFIX_OK = ("V", "ohm", "Hz", "F", "H", "T", "Wb", "eV")
_BASE_PREFIX_OK = ("A", "N", "Pa", "J", "W", "C", "g", "m", "s", "L")


def _extra_units() -> dict[str, tuple[Fraction, Dim]]:
    table: dict[str, tuple[Fraction, Dim]] = {}
    for name, (scale, expr) in _EXTRA_BASE.items():
        factor, dim = parse_unit(expr)
        table[name] = (Fraction(scale) * factor, dim)
    for name in _EXTRA_PREFIX_OK:
        factor, dim = table[name]
        for prefix, scale in _PREFIXED.items():
            table[prefix + name] = (factor * Fraction(scale), dim)
    for name in _BASE_PREFIX_OK:
        factor, dim = table[name] if name in table else parse_unit(name)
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
_FUNCS = ("sin", "cos", "tan", "sqrt", "ln", "log", "exp", "abs")
_SLOT = re.compile(r"v[1-9]")
_SPACE = re.compile(r"\s+")


def unit_factor(name: str) -> tuple[Fraction, Dim]:
    """One unit name to (SI factor, dimension); the kernel's table first, then the extras."""
    if name in _EXTRA:
        return _EXTRA[name]
    try:
        return parse_unit(name)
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
        if ch in "+-*/^()":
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
                inner = self.expr()
                self.trig -= word in _TRIG
                if self.peek() != ")":
                    raise CalcError("missing )")
                self.take()
                return _function(word, inner)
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
        if len(str(abs(value.numerator))) > MAX_DIGITS or len(str(value.denominator)) > MAX_DIGITS:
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
            return _bounded(Quantity(base.value**n, _dim_pow(base.dim, n)))
        return _bounded(Quantity(float(base.value) ** n, _dim_pow(base.dim, n)))
    if exponent == Fraction(1, 2):
        return _function("sqrt", base)
    raise CalcError("only whole and one-half exponents")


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
    except (CalcError, ZeroDivisionError, OverflowError, RecursionError) as exc:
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
    except (CalcError, ArithmeticError, RecursionError):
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
    anchors = given | (used_slots & grounded_slots)
    if include_constants:  # a question with no numbers: a named constant is what it rests on
        anchors |= constants
    neutral = given & {"0"}
    if "1" in given and not _has_unit_after(text, "1", grounding.canon):
        neutral.add("1")
    neutral |= {name for name in used_slots if name in slots and _is_zero(slots[name].value)}
    moved: set[str] = set()
    for key in given | used_slots | constants:
        factors = {**(grounding.factors or {}), key: Fraction(11, 10)}
        bumped = replace(grounding, factors=factors)
        try:
            other = evaluate(text, slots, bumped).value
        except CalcError:
            moved.add(key)
            continue
        if _differs(base, other):
            moved.add(key)
        elif key not in neutral:
            return False
    return bool(moved & anchors)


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
