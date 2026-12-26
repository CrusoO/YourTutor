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
A matrix identity is an identity whose two sides are sympy Matrix expressions.
"""

from __future__ import annotations

import argparse
import itertools
import random
import sys
from dataclasses import dataclass, field
from pathlib import Path
from typing import Any

import sympy as sp
import yaml
from sympy.core.function import AppliedUndef
from sympy.parsing.sympy_parser import parse_expr

SAMPLE_POINTS = 8
TOLERANCE = 1e-7
DEFAULT_RANGE = (0.1, 0.9)
KINDS = {"identity", "derivative", "integral", "definite", "sum", "solutions", "minimum", "limit"}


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


def _p(text: Any, ns: dict[str, Any]) -> Any:
    text = str(text)
    if "__" in text or "import" in text:
        raise CheckError(f"expression not allowed: {text!r}")
    return parse_expr(text, local_dict=dict(ns), evaluate=True)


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


RUNNERS = {
    "identity": _identity,
    "derivative": _derivative,
    "integral": _integral,
    "definite": _definite,
    "sum": _sum,
    "solutions": _solutions,
    "minimum": _minimum,
    "limit": _limit,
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
    except (sp.SympifyError, SyntaxError, TypeError, ValueError, AttributeError) as err:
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
