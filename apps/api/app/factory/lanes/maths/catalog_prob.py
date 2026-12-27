# ruff: noqa: E501
"""Probability (chapter 15 of the old Class 10 maths book): skills and templates. Original wording."""

from __future__ import annotations

from typing import Any

from app.factory.lanes.maths.catalog_ap import tpl as _tpl
from app.factory.lanes.maths.catalog_quad import _c, _r

CHAPTER = "cbse.10.maths.ch15"
P = "MATH.PROB.CLASSICAL."


def tpl(short, family, skill, box, marks, kind, allowed):  # type: ignore[no-untyped-def]
    t = _tpl(short, family, skill, box, marks, kind, allowed)
    t["syllabus"]["chapter_ref"] = CHAPTER
    t["syllabus"]["forbidden_content"] = ["conditional_probability", "permutations", "bayes_rule"]
    return t


TEMPLATES: list[dict[str, Any]] = [
    tpl(
        "C10.PROB.BAG",
        "prob_bag",
        P + "EQUALLY_LIKELY",
        {"n0": _r(1, 6), "n1": _r(1, 6), "n2": _r(1, 6), "n3": _r(1, 6), "ev": _c(0, 1, 2, 3)},
        2,
        "short_answer_as_mcq",
        ["classical_probability"],
    ),
    tpl(
        "C10.PROB.DICE",
        "prob_dice",
        P + "SAMPLE_SPACE",
        {"kind": _c(0, 1, 2), "n": _r(2, 12)},
        3,
        "worked_problem_as_mcq",
        ["sample_space_listing"],
    ),
    tpl(
        "C10.PROB.TICKETS",
        "prob_tickets",
        P + "COMPLEMENT",
        {
            "N": _r(20, 60),
            "k": _c(2, 3, 4, 5, 6, 7, 8, 9),
            "kind": _c("multiple", "not_multiple", "prime", "square"),
        },
        3,
        "worked_problem_as_mcq",
        ["complement_rule"],
    ),
]

SKILLS: list[tuple[str, str, list[int], list[str], list[str]]] = [
    (
        "EQUALLY_LIKELY",
        "Find the probability of an event when all outcomes are equally likely",
        [10],
        ["MATH.ARITH.FRACTIONS_SIMPLIFY", "MATH.ARITH.INTEGERS.OPERATIONS"],
        [],
    ),
    (
        "SAMPLE_SPACE",
        "List the sample space of two dice and count the favourable pairs",
        [10],
        ["MATH.PROB.CLASSICAL.EQUALLY_LIKELY", "MATH.ARITH.INTEGERS.OPERATIONS"],
        [],
    ),
    (
        "COMPLEMENT",
        "Use the complement of an event to find its probability",
        [10],
        ["MATH.PROB.CLASSICAL.EQUALLY_LIKELY", "MATH.ARITH.FRACTIONS_SIMPLIFY"],
        [],
    ),
]
