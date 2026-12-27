# ruff: noqa: E501
"""Polynomials families (Class 10): sum and product of the zeros of a quadratic, and the remainder
when a cubic is divided by a linear polynomial.

Each item is built backward from the zeros (or from the quotient and remainder), so every number is a
whole number. Three independent LANE methods compute the answer from the structured model: a closed
form, a definition-level method (testing values for a zero, or long division on the coefficient list),
and SymPy polynomials. Two must agree before a stamp.
"""

from __future__ import annotations

from collections.abc import Mapping
from typing import Any

import sympy

from app.factory.lanes.maths.ap import _slug
from app.factory.lanes.maths.circ import _methods
from app.factory.lanes.maths.core import Built, Family, IllPosed, clamp_difficulty, pick
from app.factory.lanes.maths.realn import _ans, _build


def _term(c: int, power: int) -> str:
    mag = abs(c)
    var = {0: "", 1: "x", 2: "x²", 3: "x³"}[power]
    return (str(mag) if (mag != 1 or power == 0) else "") + var


def poly_str(coeffs: list[int]) -> str:
    """Lowest power first -> '2x³ - x + 5'."""
    out = ""
    for power in range(len(coeffs) - 1, -1, -1):
        c = coeffs[power]
        if c == 0:
            continue
        body = _term(c, power)
        out += (("-" if c < 0 else "") + body) if not out else ((" - " if c < 0 else " + ") + body)
    return out or "0"


# ---------------------------------------------------------------- 1. sum or product of the zeros


class ZerosOfQuadratic(Family):
    id = "poly_zeros"

    def build(self, tpl: Mapping[str, Any], p: Mapping[str, Any]) -> Built:
        a, al, be, ask = p["a"], p["al"], p["be"], p["ask"]
        if al >= be:
            raise IllPosed("zeros_must_be_listed_in_increasing_order")
        b, c = -a * (al + be), a * al * be
        s, pr = al + be, al * be
        key = s if ask == "sum" else pr
        if key == 0:
            raise IllPosed("answer_is_zero")
        other = pr if ask == "sum" else s
        wrong = [
            ("MC.POLY.ZEROS_SUM_PRODUCT_SWAPPED", other),
            ("MC.POLY.ZEROS_SIGN_FLIPPED", -key),
            ("MC.POLY.ZEROS_NOT_DIVIDED_BY_LEADING", key * a if a > 1 else c),
            ("MC.POLY.ZEROS_COEFFICIENT_GIVEN", b if ask == "sum" else c),
            ("MC.POLY.ZEROS_OTHER_COEFFICIENT_GIVEN", c if ask == "sum" else b),
            ("MC.POLY.SLIP_UP", key + 1),
            ("MC.POLY.SLIP_DOWN", key - 1),
        ]
        coeffs = [c, b, a]

        def closed(spec: Mapping[str, Any]) -> Any:
            m = spec["model"]
            ca, cb, cc = m["coeffs"][2], m["coeffs"][1], m["coeffs"][0]
            return _ans(-cb // ca if m["ask"] == "sum" else cc // ca)

        def enum(spec: Mapping[str, Any]) -> Any:
            m = spec["model"]
            cc, cb, ca = m["coeffs"]
            zeros = [x for x in range(-60, 61) if ca * x * x + cb * x + cc == 0]  # test every value
            return _ans(sum(zeros) if m["ask"] == "sum" else zeros[0] * zeros[1])

        def sym(spec: Mapping[str, Any]) -> Any:
            m = spec["model"]
            x = sympy.Symbol("x")
            roots = sorted(
                sympy.roots(sympy.Poly(sum(c_ * x**i for i, c_ in enumerate(m["coeffs"])), x))
            )
            return _ans(int(sum(roots) if m["ask"] == "sum" else roots[0] * roots[1]))

        word = "sum" if ask == "sum" else "product"
        return _build(
            self,
            tpl,
            p,
            key=key,
            model={"coeffs": coeffs, "ask": ask},
            wrong=wrong,
            stem=pick(
                [
                    f"The quadratic polynomial {poly_str(coeffs)} has two zeros. What is the {word} of its zeros?",
                    f"Find the {word} of the zeros of {poly_str(coeffs)}.",
                ],
                {"v": a + al + be},
            ),
            steps=[
                f"For a x² + b x + c, the sum of the zeros is −b/a and the product is c/a. Here a = {a}, b = {b}, c = {c}.",
                f"Sum = −({b})/{a} = {s}. Product = {c}/{a} = {pr}.",
                f"The {word} of the zeros is {key}.",
            ],
            hints=[
                pick(
                    [
                        "There is one quick rule that links the zeros to the coefficients, so you need not find the zeros.",
                        "Look at the three coefficients of the polynomial and think about how they connect to the zeros.",
                        "Which coefficients does the sum of the zeros depend on, and which does the product depend on?",
                    ],
                    p,
                ),
                "Divide by the leading coefficient, and watch the sign for the sum of the zeros.",
                "Full method: the sum of the zeros is the opposite of the x coefficient, divided by the x² coefficient. The product of the zeros is the constant term divided by the x² coefficient.",
            ],
            diff=clamp_difficulty(0.3, a, abs(al) + abs(be), steps=3),
            steps_n=3,
            prediction="If both zeros are positive, what sign should their sum and product have?",
            methods=_methods("poly_zeros", closed, enum, sym, "zeros_coefficients_relation"),
            slug=_slug(a, al, be, ask),
        )


# ---------------------------------------------------------------- 2. remainder on division


class Remainder(Family):
    id = "poly_remainder"

    def build(self, tpl: Mapping[str, Any], p: Mapping[str, Any]) -> Built:
        k, u, v, r = p["k"], p["u"], p["v"], p["r"]
        if k == 0 or r == 0:
            raise IllPosed("divisor_or_remainder_degenerate")
        coeffs = [-k * v + r, v - k * u, u - k, 1]  # (x - k)(x² + u x + v) + r, lowest power first
        wrong = [
            (
                "MC.POLY.REMAINDER_WRONG_SIGN_OF_ROOT",
                sum(c * (-k) ** i for i, c in enumerate(coeffs)),
            ),
            ("MC.POLY.REMAINDER_CONSTANT_TERM", coeffs[0]),
            ("MC.POLY.REMAINDER_QUOTIENT_CONSTANT", v),
            ("MC.POLY.REMAINDER_ADDS_ROOT", r + k),
            ("MC.POLY.REMAINDER_LEADING_COEFFICIENT", coeffs[2]),
            ("MC.POLY.SLIP_UP", r + 1),
            ("MC.POLY.SLIP_DOWN", r - 1),
        ]
        div = poly_str([-k, 1])

        def closed(spec: Mapping[str, Any]) -> Any:
            m = spec["model"]
            return _ans(sum(c * m["k"] ** i for i, c in enumerate(m["coeffs"])))

        def enum(spec: Mapping[str, Any]) -> Any:
            m = spec["model"]
            work = list(reversed(m["coeffs"]))  # highest power first
            for i in range(len(work) - 1):  # long division, one term of the quotient at a time
                lead = work[i]
                work[i + 1] += lead * m["k"]
                work[i] = 0
            return _ans(work[-1])

        def sym(spec: Mapping[str, Any]) -> Any:
            m = spec["model"]
            x = sympy.Symbol("x")
            poly = sympy.Poly(sum(c * x**i for i, c in enumerate(m["coeffs"])), x)
            return _ans(int(sympy.rem(poly, sympy.Poly(x - m["k"], x)).as_expr()))

        return _build(
            self,
            tpl,
            p,
            key=r,
            model={"coeffs": coeffs, "k": k},
            wrong=wrong,
            stem=pick(
                [
                    f"Find the remainder when {poly_str(coeffs)} is divided by {div}.",
                    f"What is the remainder on dividing {poly_str(coeffs)} by {div}?",
                ],
                {"v": k + u + v + r},
            ),
            steps=[
                f"The divisor {div} is zero when x = {k}. The remainder equals the value of the polynomial at x = {k}.",
                f"Substitute x = {k}: "
                + " + ".join(f"({c})×({k})^{i}" for i, c in enumerate(coeffs) if c)
                + f" = {r}.",
                f"The remainder is {r}.",
            ],
            hints=[
                pick(
                    [
                        "Think about which value of x makes the divisor equal to zero.",
                        "You can find the remainder without doing the whole long division.",
                        "What happens to the divisor when you put in the right value of x?",
                    ],
                    p,
                ),
                "Put that number in place of x everywhere in the expression and simplify. Mind its sign.",
                "Full method: find the number that makes the divisor zero, put it in for x, and simplify. Take care with the sign.",
            ],
            diff=clamp_difficulty(0.45, abs(k), abs(u) + abs(v), steps=4),
            steps_n=4,
            prediction="If the divisor goes in exactly, what would the remainder be?",
            methods=_methods("poly_remainder", closed, enum, sym, "remainder_by_substitution"),
            slug=_slug(k, u, v, r),
        )


POLY_FAMILIES: dict[str, Family] = {f.id: f for f in (ZerosOfQuadratic(), Remainder())}
