# ruff: noqa: E501
"""Real Numbers (chapter 1 of the Class 10 maths book): skills and templates. Original wording."""

from __future__ import annotations

from typing import Any

from app.factory.lanes.maths.catalog_ap import tpl as _tpl
from app.factory.lanes.maths.catalog_quad import _c, _r

CHAPTER = "cbse.10.maths.ch01"
P = "MATH.NUM.REAL."


def tpl(short, family, skill, box, marks, kind, allowed):  # type: ignore[no-untyped-def]
    t = _tpl(short, family, skill, box, marks, kind, allowed)
    t["syllabus"]["chapter_ref"] = CHAPTER
    t["syllabus"]["forbidden_content"] = ["irrationality_proofs", "calculator_use"]
    return t


TEMPLATES: list[dict[str, Any]] = [
    tpl(
        "C10.REAL.EUCLID",
        "real_euclid",
        P + "EUCLID_HCF",
        {"h": _r(2, 25), "q": _r(2, 9), "d": _r(1, 8)},
        2,
        "short_answer_as_mcq",
        ["euclid_algorithm"],
    ),
    tpl(
        "C10.REAL.LEMMA",
        "real_lemma",
        P + "DIVISION_LEMMA",
        {"b": _r(4, 15), "q": _r(3, 20), "r": _r(0, 14), "ask": _c("r", "q")},
        1,
        "short_answer_as_mcq",
        ["division_lemma"],
    ),
    tpl(
        "C10.REAL.FTA",
        "real_fta",
        P + "HCF_LCM_PRIMES",
        {
            "a2": _r(0, 3),
            "a3": _r(0, 3),
            "a5": _r(0, 2),
            "b2": _r(0, 3),
            "b3": _r(0, 3),
            "b5": _r(0, 2),
            "ask": _c("hcf", "lcm"),
        },
        3,
        "worked_problem_as_mcq",
        ["prime_factorisation"],
    ),
    tpl(
        "C10.REAL.DECIMAL",
        "real_decimal",
        P + "DECIMAL_EXPANSION",
        {"m": _r(0, 5), "n": _r(0, 5), "num": _r(1, 30)},
        2,
        "short_answer_as_mcq",
        ["terminating_decimal"],
    ),
]

SKILLS: list[tuple[str, str, list[int], list[str], list[str]]] = [
    (
        "EUCLID_HCF",
        "Find the HCF of two numbers with Euclid's division algorithm",
        [10],
        ["MATH.ARITH.INTEGERS.OPERATIONS", "MATH.ARITH.FRACTIONS_SIMPLIFY"],
        [],
    ),
    (
        "DIVISION_LEMMA",
        "Write a number as divisor times quotient plus remainder",
        [10],
        ["MATH.ARITH.INTEGERS.OPERATIONS"],
        [],
    ),
    (
        "HCF_LCM_PRIMES",
        "Find the HCF and LCM of two numbers from their prime factors",
        [10],
        ["MATH.NUM.REAL.EUCLID_HCF", "MATH.ARITH.SQUARES_ROOTS"],
        [],
    ),
    (
        "DECIMAL_EXPANSION",
        "Decide after how many places a fraction's decimal ends",
        [10],
        ["MATH.NUM.REAL.HCF_LCM_PRIMES", "MATH.ARITH.FRACTIONS_SIMPLIFY"],
        [],
    ),
]
