# ruff: noqa: E501
"""Polynomials (chapter 2) and Triangles (chapter 6) of the Class 10 maths book: skills and templates. Original wording."""

from __future__ import annotations

from typing import Any

from app.factory.lanes.maths.catalog_ap import tpl as _tpl
from app.factory.lanes.maths.catalog_quad import _c, _r

POLY = "cbse.10.maths.ch02"
TRI = "cbse.10.maths.ch06"
P = "MATH.ALG.POLY."
PT = "MATH.GEO.TRI."


def _t(chapter, forbidden):  # type: ignore[no-untyped-def]
    def tpl(short, family, skill, box, marks, kind, allowed):  # type: ignore[no-untyped-def]
        t = _tpl(short, family, skill, box, marks, kind, allowed)
        t["syllabus"]["chapter_ref"] = chapter
        t["syllabus"]["forbidden_content"] = forbidden
        return t

    return tpl


_poly = _t(POLY, ["cubic_zeros_relations", "calculator_use"])
_tri = _t(TRI, ["proofs_of_theorems", "calculator_use"])

TEMPLATES: list[dict[str, Any]] = [
    _poly(
        "C10.POLY.ZEROS",
        "poly_zeros",
        P + "ZEROS_COEFFICIENTS",
        {"a": _c(1, 2, 3), "al": _r(-6, 6), "be": _r(-6, 6), "ask": _c("sum", "product")},
        2,
        "short_answer_as_mcq",
        ["zeros_coefficients_relation"],
    ),
    _poly(
        "C10.POLY.REMAINDER",
        "poly_remainder",
        P + "REMAINDER",
        {"k": _r(-4, 4), "u": _r(-3, 3), "v": _r(-4, 4), "r": _r(-7, 7)},
        3,
        "worked_problem_as_mcq",
        ["remainder_by_substitution"],
    ),
    _tri(
        "C10.TRI.PYTHAGORAS",
        "tri_pyth",
        PT + "PYTHAGORAS",
        {"tri": _r(0, 6), "m": _r(1, 5), "ask": _c("hyp", "leg")},
        2,
        "short_answer_as_mcq",
        ["pythagoras_theorem"],
    ),
    _tri(
        "C10.TRI.AREA_RATIO",
        "tri_area",
        PT + "AREA_RATIO",
        {"m": _r(1, 6), "n": _r(1, 6), "k": _r(1, 12)},
        3,
        "worked_problem_as_mcq",
        ["area_ratio_similar"],
    ),
]

# (chapter, suffix, title, prerequisites)
SKILLS: list[tuple[str, str, str, list[str]]] = [
    (
        P,
        "ZEROS_COEFFICIENTS",
        "Find the sum and product of the zeros of a quadratic from its coefficients",
        ["MATH.ARITH.INTEGERS.OPERATIONS", "MATH.ALG.SUBSTITUTE"],
    ),
    (
        P,
        "REMAINDER",
        "Find the remainder on dividing by a linear polynomial",
        ["MATH.ALG.SUBSTITUTE", "MATH.ARITH.INTEGERS.OPERATIONS"],
    ),
    (
        PT,
        "PYTHAGORAS",
        "Find a missing side of a right-angled triangle",
        ["MATH.GEO.PYTHAGORAS_USE", "MATH.ARITH.SQUARES_ROOTS"],
    ),
    (
        PT,
        "AREA_RATIO",
        "Find the area of a similar triangle from the ratio of the sides",
        ["MATH.GEO.TRI.PYTHAGORAS", "MATH.ARITH.FRACTIONS_SIMPLIFY"],
    ),
]
