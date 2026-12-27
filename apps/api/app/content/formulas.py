"""Symbolic formula check: every formula claim is proved or tested with sympy, with no book.

The offline book check compares wording, so it cannot match a formula (the symbols and superscripts
never line up with the extracted text). A formula claim lives here instead, in
`content/cbse/<class>/<subject>/formulas/<chapter>.yaml`, with a plain-words `claim` for learners
and a machine `check` that this module proves or tests. Nothing here reads a book, calls a model or
touches the network. Run: `python -m app.content.formulas` from apps/api (exit 1 on any failure).

Check kinds (every expression is sympy syntax with explicit `*`):
- identity:   lhs == rhs. Symbolic zero is the proof; random points in `range` back it up.
              Options: positive (symbols that are positive), functions (undefined functions such as
              u, v), integers (var: [lo, hi] swept exactly) with an optional `where` condition.
- derivative: d(of)/d(wrt) == equals.        - integral: d(antiderivative)/d(wrt) == integrand.
- definite:   integral of integrand from lower to upper == equals.
- sum:        sum of term over index from lower to upper == equals; also checked exactly for the
              integer `count` variable from 1 to 15.
- solutions:  each of `roots` makes `equation` zero.
- minimum:    the minimum of expr over wrt (where the derivative is zero) == equals.
- limit:      limit of `of` as var -> to == equals.
- derived:    the `conclusion` equation follows from the `given` equations once the `eliminate`
              symbols are removed (proved by ideal membership, so it is exact). `nonzero` lists
              symbols that may be cancelled because they are not zero (a mass, a current).
- dimensions: with each symbol in `vars` given a unit, both sides of lhs == rhs have the same
              physical dimension (sympy.physics.units).
- value:      `expr` (written with units) converted to the unit `to` equals the number `equals`
              within `tol` (relative, default 0.001).
- balanced:   the `reaction` (for example "CH4 + 2O2 -> CO2 + 2H2O") has the same atoms on both
              sides.
- molar_mass: the formula's molar mass, from a small table of standard atomic masses, equals
              `equals` within `tol` (absolute, default 0.6 g/mol, so a rounded textbook value
              passes).
A matrix identity is an identity whose two sides are sympy Matrix expressions.
"""

from __future__ import annotations

import argparse
import itertools
import random
import re
import sys
from dataclasses import dataclass, field
from pathlib import Path
from typing import Any

import sympy as sp
import yaml
from sympy.core.function import AppliedUndef
from sympy.parsing.sympy_parser import parse_expr
from sympy.physics import units as su
from sympy.physics.units import convert_to
from sympy.physics.units.systems.si import SI

SAMPLE_POINTS = 8
TOLERANCE = 1e-7
DEFAULT_RANGE = (0.1, 0.9)
KINDS = {
    "identity", "derivative", "integral", "definite", "sum", "solutions", "minimum", "limit",
    "derived", "dimensions", "value", "balanced", "molar_mass",
}  # fmt: skip


class CheckError(Exception):
    """The formula is false, or the check is malformed."""


@dataclass
class Result:
    id: str
    method: str


@dataclass
class Report:
    results: list[Result] = field(default_factory=list)
    failures: list[str] = field(default_factory=list)


def _ns(spec: dict[str, Any]) -> dict[str, Any]:
    ns: dict[str, Any] = {}
    for name in spec.get("positive") or []:
        ns[name] = sp.Symbol(name, positive=True)
    for name in spec.get("functions") or []:
        ns[name] = sp.Function(name)
    return ns


# Only these sympy names are known to an expression. Every other word is a plain symbol, so single
# letters such as E, I, N, Q, S and beta (which sympy itself uses) stay free for physics and
# chemistry.
ALLOWED = (
    "sin cos tan cot sec csc sinh cosh tanh asin acos atan acot exp log sqrt Abs pi oo Rational "
    "Integer Float Matrix eye zeros ones Derivative Integral Sum diff integrate binomial "
    "factorial ff expand simplify Symbol Function Dummy floor ceiling sign Max Min"
).split()
GLOBALS = {name: getattr(sp, name) for name in ALLOWED}


def _p(text: Any, ns: dict[str, Any]) -> Any:
    text = str(text)
    if "__" in text or "import" in text:
        raise CheckError(f"expression not allowed: {text!r}")
    return parse_expr(
        text, local_dict=dict(ns), global_dict={**GLOBALS, "__builtins__": {}}, evaluate=True
    )


def _is_zero(expr: Any) -> bool:
    if isinstance(expr, sp.MatrixBase):
        return all(_is_zero(e) for e in expr)
    for step in (sp.simplify, lambda e: sp.simplify(sp.expand(sp.expand_trig(e))), sp.trigsimp):
        try:
            if step(expr) == 0:
                return True
        except Exception:  # noqa: BLE001  (sympy can fail on odd input; try the next step)
            continue
    return False


def _numeric_ok(diff: Any, spec: dict[str, Any]) -> bool | None:
    """True if the difference is ~0 at random points, False if not, None if it cannot be tested."""
    if isinstance(diff, sp.MatrixBase) or diff.has(AppliedUndef):
        return None
    symbols = sorted(diff.free_symbols, key=str)
    low, high = spec.get("range") or DEFAULT_RANGE
    rng = random.Random(20261226)
    good = 0
    for _ in range(SAMPLE_POINTS * 3):
        point = {s: sp.Float(rng.uniform(low, high)) for s in symbols}
        try:
            value = complex(sp.N(diff.subs(point)))
        except (TypeError, ValueError, ZeroDivisionError):
            continue
        if value != value or abs(value) == float("inf"):
            continue
        if abs(value) > TOLERANCE:
            return False
        good += 1
        if good >= SAMPLE_POINTS:
            return True
    return True if good >= 4 else None


def _prove(diff: Any, spec: dict[str, Any], what: str) -> str:
    symbolic = _is_zero(diff)
    numeric = _numeric_ok(diff, spec)
    if numeric is False:
        raise CheckError(f"{what}: the two sides differ at a test point")
    if symbolic:
        return "symbolic" + (" + numeric" if numeric else "")
    if numeric:
        return "numeric only"
    raise CheckError(f"{what}: could neither be simplified to zero nor tested")


def _identity(check: dict[str, Any]) -> str:
    ns = _ns(check)
    lhs, rhs = _p(check["lhs"], ns), _p(check["rhs"], ns)
    ints = check.get("integers")
    if ints:
        names = list(ints)
        where = _p(check["where"], ns) if check.get("where") else None
        syms = {n: sp.Symbol(n) for n in names}
        tested = 0
        for combo in itertools.product(*[range(ints[n][0], ints[n][1] + 1) for n in names]):
            point = {syms[n]: v for n, v in zip(names, combo, strict=True)}
            if where is not None and not bool(where.subs(point)):
                continue
            if sp.simplify(lhs.subs(point) - rhs.subs(point)) != 0:
                raise CheckError(f"identity fails at {dict(zip(names, combo, strict=True))}")
            tested += 1
        if tested < 5:
            raise CheckError("identity: fewer than 5 integer cases were tested")
        return f"exact over {tested} integer cases"
    if isinstance(lhs, sp.MatrixBase) or isinstance(rhs, sp.MatrixBase):
        return _prove(lhs - rhs, check, "matrix identity")
    if lhs.has(sp.Derivative) or rhs.has(sp.Derivative):
        lhs, rhs = lhs.doit(), rhs.doit()
    return _prove(lhs - rhs, check, "identity")


def _derivative(check: dict[str, Any]) -> str:
    ns = _ns(check)
    wrt = ns.get(str(check["wrt"])) or sp.Symbol(str(check["wrt"]))
    ns[str(check["wrt"])] = wrt
    return _prove(sp.diff(_p(check["of"], ns), wrt) - _p(check["equals"], ns), check, "derivative")


def _integral(check: dict[str, Any]) -> str:
    ns = _ns(check)
    wrt = ns.get(str(check["wrt"])) or sp.Symbol(str(check["wrt"]))
    ns[str(check["wrt"])] = wrt
    diff = sp.diff(_p(check["antiderivative"], ns), wrt).doit() - _p(check["integrand"], ns).doit()
    return _prove(diff, check, "integral")


def _definite(check: dict[str, Any]) -> str:
    ns = _ns(check)
    wrt = ns.get(str(check["wrt"])) or sp.Symbol(str(check["wrt"]))
    ns[str(check["wrt"])] = wrt
    value = sp.integrate(
        _p(check["integrand"], ns), (wrt, _p(check["lower"], ns), _p(check["upper"], ns))
    )
    return _prove(value - _p(check["equals"], ns), check, "definite integral")


def _sum(check: dict[str, Any]) -> str:
    ns = _ns(check)
    count = str(check["count"])
    n = ns.get(count) or sp.Symbol(count, integer=True)
    ns[count] = n
    index = ns.get(str(check["index"])) or sp.Symbol(str(check["index"]), integer=True)
    ns[str(check["index"])] = index
    term, lower, upper = _p(check["term"], ns), _p(check["lower"], ns), _p(check["upper"], ns)
    target = _p(check["equals"], ns)
    exact = 0
    for value in range(1, 16):
        point = {n: value}
        total = sum(
            term.subs({index: k}).subs(point)
            for k in range(int(lower.subs(point)), int(upper.subs(point)) + 1)
        )
        gap = sp.expand(total - target.subs(point))
        if gap != 0 and sp.simplify(gap) != 0:
            raise CheckError(f"sum fails for {count} = {value}")
        exact += 1
    symbolic = False
    if not term.has(sp.binomial) and not term.has(sp.factorial):
        try:
            symbolic = _is_zero(sp.summation(term, (index, lower, upper)) - target)
        except Exception:  # noqa: BLE001
            symbolic = False
    return f"exact for {count} = 1..{exact}" + (" + symbolic" if symbolic else "")


def _solutions(check: dict[str, Any]) -> str:
    ns = _ns(check)
    wrt = ns.get(str(check["wrt"])) or sp.Symbol(str(check["wrt"]))
    ns[str(check["wrt"])] = wrt
    equation = _p(check["equation"], ns)
    methods = [
        _prove(equation.subs(wrt, _p(root, ns)), check, f"root {root!r}") for root in check["roots"]
    ]
    return "; ".join(sorted(set(methods)))


def _minimum(check: dict[str, Any]) -> str:
    ns = _ns(check)
    wrt = ns.get(str(check["wrt"])) or sp.Symbol(str(check["wrt"]))
    ns[str(check["wrt"])] = wrt
    expr = _p(check["expr"], ns)
    stationary = sp.solve(sp.diff(expr, wrt), wrt)
    if len(stationary) != 1:
        raise CheckError(f"minimum: expected one stationary point, found {len(stationary)}")
    if sp.simplify(sp.diff(expr, wrt, 2).subs(wrt, stationary[0])) == 0:
        raise CheckError("minimum: second derivative is zero")
    return _prove(expr.subs(wrt, stationary[0]) - _p(check["equals"], ns), check, "minimum")


def _limit(check: dict[str, Any]) -> str:
    ns = _ns(check)
    var = ns.get(str(check["var"])) or sp.Symbol(str(check["var"]))
    ns[str(check["var"])] = var
    value = sp.limit(_p(check["of"], ns), var, _p(check["to"], ns))
    return _prove(value - _p(check["equals"], ns), check, "limit")


UNIT_NAMES = (
    "meter second kilogram gram newton joule watt ampere volt ohm coulomb kelvin mole pascal hertz "
    "farad henry tesla weber liter radian candela"
).split()
ATOMIC_MASS = {
    "H": 1.008, "He": 4.003, "Li": 6.94, "C": 12.011, "N": 14.007, "O": 15.999, "F": 18.998,
    "Na": 22.990, "Mg": 24.305, "Al": 26.982, "Si": 28.085, "P": 30.974, "S": 32.06,
    "Cl": 35.45, "K": 39.098, "Ca": 40.078, "Cr": 51.996, "Mn": 54.938, "Fe": 55.845,
    "Cu": 63.546, "Zn": 65.38, "Br": 79.904, "Ag": 107.87, "I": 126.90, "Ba": 137.33,
    "Pb": 207.2,
}  # fmt: skip


def _unit_ns(check: dict[str, Any]) -> dict[str, Any]:
    ns = _ns(check)
    for name in UNIT_NAMES:
        ns[name] = getattr(su, name)
    return ns


def _dim(expr: Any) -> dict[Any, Any]:
    """Base dimensions of a unit expression, such as {mass: 1, length: 2, time: -2} for joules."""
    system = SI.get_dimension_system()
    return dict(system.get_dimensional_dependencies(SI.get_dimensional_expr(expr)))


def _dimensions(check: dict[str, Any]) -> str:
    ns = _unit_ns(check)
    lhs, rhs = _p(check["lhs"], ns), _p(check["rhs"], ns)
    subs = {sp.Symbol(str(k)): _p(v, ns) for k, v in (check.get("vars") or {}).items()}
    left, right = _dim(lhs.subs(subs)), _dim(rhs.subs(subs))
    if left != right:
        raise CheckError(f"dimensions differ: {left} on the left, {right} on the right")
    return "dimensionless on both sides" if not left else "same dimension"


def _value(check: dict[str, Any]) -> str:
    ns = _unit_ns(check)
    target = _p(check["to"], ns)
    got = convert_to(_p(check["expr"], ns), target)
    number = float(sp.N(got / target))
    want = float(check["equals"])
    tol = float(check.get("tol", 0.001))
    if abs(number - want) > tol * max(abs(want), 1e-12):
        raise CheckError(f"value: got {number:.6g} {check['to']}, expected {want:g}")
    return f"value {number:.4g} {check['to']}"


def _equation(text: str, ns: dict[str, Any]) -> Any:
    left, _, right = str(text).partition("=")
    if not right:
        raise CheckError(f"not an equation: {text!r}")
    return _p(left, ns) - _p(right, ns)


def _derived(check: dict[str, Any]) -> str:
    ns = _ns(check)
    given = [_equation(g, ns) for g in check["given"]]
    conclusion = _equation(check["conclusion"], ns)
    eliminate = [sp.Symbol(str(e)) for e in check["eliminate"]]
    rest = list(given)
    for var in eliminate:
        for i, eq in enumerate(rest):
            if eq.has(var):
                solved = sp.solve(eq, var)
                if not solved:
                    raise CheckError(f"derived: cannot solve a given equation for {var}")
                rest = [sp.together(e.subs(var, solved[0])) for j, e in enumerate(rest) if j != i]
                break
        else:
            raise CheckError(f"derived: no given equation contains {var}")
    polys = [sp.numer(sp.together(e)) for e in rest if sp.numer(sp.together(e)) != 0]
    target = sp.numer(sp.together(conclusion))
    for name in check.get("nonzero") or []:
        target = target * _p(name, ns)
    atoms = set().union(*[p.atoms(sp.Function) for p in [*polys, target]])
    dummies = {a: sp.Dummy(f"f{i}") for i, a in enumerate(sorted(atoms, key=str))}
    polys = [p.xreplace(dummies) for p in polys]
    target = target.xreplace(dummies)
    gens = sorted(set().union(*[p.free_symbols for p in [*polys, target]]), key=str)
    if not polys:
        remainder = target
    else:
        remainder = sp.groebner(polys, *gens, order="grevlex").reduce(target)[1]
    if sp.expand(remainder) != 0:
        raise CheckError("derived: the conclusion does not follow from the given equations")
    return "derived exactly"


def _atoms(formula: str) -> dict[str, int]:
    """Atom counts of a formula such as Ca(OH)2 or Al2(SO4)3 (no charges or hydrates)."""
    tokens = re.findall(r"[A-Z][a-z]?|\d+|\(|\)", formula)
    if "".join(tokens) != formula:
        raise CheckError(f"cannot read the formula {formula!r}")
    stack: list[dict[str, int]] = [{}]
    i = 0
    while i < len(tokens):
        tok = tokens[i]
        if tok == "(":
            stack.append({})
        elif tok == ")":
            group = stack.pop()
            mult = 1
            if i + 1 < len(tokens) and tokens[i + 1].isdigit():
                mult = int(tokens[i + 1])
                i += 1
            for el, n in group.items():
                stack[-1][el] = stack[-1].get(el, 0) + n * mult
        elif tok.isdigit():
            raise CheckError(f"misplaced number in {formula!r}")
        else:
            mult = 1
            if i + 1 < len(tokens) and tokens[i + 1].isdigit():
                mult = int(tokens[i + 1])
                i += 1
            stack[-1][tok] = stack[-1].get(tok, 0) + mult
        i += 1
    if len(stack) != 1:
        raise CheckError(f"unbalanced brackets in {formula!r}")
    return stack[0]


def _side(text: str) -> dict[str, int]:
    total: dict[str, int] = {}
    for term in text.split("+"):
        term = term.strip()
        m = re.match(r"^(\d+)?\s*(\S+)$", term)
        if not m:
            raise CheckError(f"cannot read the term {term!r}")
        coeff = int(m.group(1) or 1)
        for el, n in _atoms(m.group(2)).items():
            total[el] = total.get(el, 0) + coeff * n
    return total


def _balanced(check: dict[str, Any]) -> str:
    left, _, right = str(check["reaction"]).partition("->")
    if not right:
        raise CheckError("balanced: the reaction needs an arrow ->")
    a, b = _side(left), _side(right)
    if a != b:
        raise CheckError(f"balanced: atoms differ, {a} on the left and {b} on the right")
    return f"balanced ({sum(a.values())} atoms each side)"


def _molar_mass(check: dict[str, Any]) -> str:
    atoms = _atoms(str(check["formula"]))
    unknown = [el for el in atoms if el not in ATOMIC_MASS]
    if unknown:
        raise CheckError(f"molar_mass: no atomic mass in the table for {unknown}")
    mass = sum(ATOMIC_MASS[el] * n for el, n in atoms.items())
    want, tol = float(check["equals"]), float(check.get("tol", 0.6))
    if abs(mass - want) > tol:
        raise CheckError(f"molar_mass: computed {mass:.3f}, expected {want:g}")
    return f"molar mass {mass:.2f}"


RUNNERS = {
    "identity": _identity,
    "derivative": _derivative,
    "integral": _integral,
    "definite": _definite,
    "sum": _sum,
    "solutions": _solutions,
    "minimum": _minimum,
    "limit": _limit,
    "derived": _derived,
    "dimensions": _dimensions,
    "value": _value,
    "balanced": _balanced,
    "molar_mass": _molar_mass,
}


def run_check(check: dict[str, Any]) -> str:
    kind = str(check.get("kind", ""))
    if kind not in RUNNERS:
        raise CheckError(f"unknown kind {kind!r} (known: {', '.join(sorted(KINDS))})")
    try:
        return RUNNERS[kind](check)
    except CheckError:
        raise
    except KeyError as err:
        raise CheckError(f"{kind}: missing field {err}") from err
    except (
        sp.SympifyError,
        sp.PolynomialError,
        SyntaxError,
        TypeError,
        ValueError,
        AttributeError,
    ) as err:
        raise CheckError(f"{kind}: could not read the expression ({err})") from err


def check_file(path: Path, content_root: Path, report: Report) -> None:
    where = str(path.relative_to(content_root))
    data = yaml.safe_load(path.read_text(encoding="utf-8")) or {}
    for entry in data.get("formulas") or []:
        fid = str(entry.get("id", ""))
        if not str(entry.get("claim", "")).strip() or not entry.get("check"):
            report.failures.append(f"{where}: {fid or '?'} needs a claim and a check")
            continue
        try:
            report.results.append(Result(fid, run_check(entry["check"])))
        except CheckError as err:
            report.failures.append(f"{where}: {fid}: {err}")


def run(content_root: Path, only: str | None = None) -> Report:
    report = Report()
    for path in sorted(content_root.glob("cbse/*/*/formulas/*.yaml")):
        if only and only not in str(path.relative_to(content_root)).replace("\\", "/"):
            continue
        check_file(path, content_root, report)
    return report


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(prog="python -m app.content.formulas", description=__doc__)
    parser.add_argument("--content-root", type=Path, default=Path(__file__).parents[4] / "content")
    parser.add_argument("--only", default=None, help="only files whose path contains this text")
    args = parser.parse_args(argv)
    report = run(args.content_root, args.only)
    for line in report.failures:
        print(f"FAIL {line}")
    methods: dict[str, int] = {}
    for r in report.results:
        key = r.method.split(" ")[0] if r.method.startswith(("symbolic", "numeric")) else "exact"
        methods[key] = methods.get(key, 0) + 1
    print(
        f"formula check: {len(report.results)} proved or tested "
        f"({', '.join(f'{k} {v}' for k, v in sorted(methods.items())) or 'none'}), "
        f"{len(report.failures)} failures"
    )
    return 1 if report.failures else 0


if __name__ == "__main__":
    sys.exit(main())
