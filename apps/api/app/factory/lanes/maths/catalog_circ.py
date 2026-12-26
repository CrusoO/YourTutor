# ruff: noqa: E501
"""Areas Related to Circles (chapter 11 of the old Class 10 maths book): skills and templates. Original wording."""

from __future__ import annotations

from typing import Any

from app.factory.lanes.maths.catalog_ap import tpl as _tpl
from app.factory.lanes.maths.catalog_quad import _c

CHAPTER = "cbse.10.maths.ch12"
P = "MATH.MENS.CIRCLE."


def tpl(short, family, skill, box, marks, kind, allowed):  # type: ignore[no-untyped-def]
    t = _tpl(short, family, skill, box, marks, kind, allowed)
    t["syllabus"]["chapter_ref"] = CHAPTER
    t["syllabus"]["forbidden_content"] = ["segment_with_sine", "irrational_pi", "calculator_use"]
    return t


TEMPLATES: list[dict[str, Any]] = [
    tpl(
        "C10.CIRC.SECTOR",
        "circ_sector",
        P + "SECTOR_AREA",
        {
            "r": _c(14, 21, 28, 35, 42),
            "theta": _c(36, 45, 60, 72, 90, 108, 120, 135, 144, 180, 216, 240, 270, 300),
        },
        2,
        "short_answer_as_mcq",
        ["sector_area"],
    ),
    tpl(
        "C10.CIRC.ARC",
        "circ_arc",
        P + "ARC_LENGTH",
        {
            "r": _c(7, 14, 21, 28, 35, 42),
            "theta": _c(30, 45, 60, 72, 90, 120, 135, 150, 180, 270, 300),
        },
        2,
        "short_answer_as_mcq",
        ["arc_length"],
    ),
    tpl(
        "C10.CIRC.RING",
        "circ_ring",
        P + "RING_AREA",
        {"r": _c(7, 14, 21, 28, 35, 42), "w": _c(7, 14, 21, 28, 35), "place": _c(0, 1, 2, 3)},
        3,
        "worked_problem_as_mcq",
        ["ring_area"],
    ),
]

SKILLS: list[tuple[str, str, list[int], list[str], list[str]]] = [
    (
        "SECTOR_AREA",
        "Find the area of a sector from its radius and angle",
        [10],
        ["MATH.ARITH.FRACTIONS_SIMPLIFY", "MATH.ARITH.SQUARES_ROOTS"],
        [],
    ),
    (
        "ARC_LENGTH",
        "Find the length of an arc from its radius and angle",
        [10],
        ["MATH.ARITH.FRACTIONS_SIMPLIFY", "MATH.ARITH.INTEGERS.OPERATIONS"],
        [],
    ),
    (
        "RING_AREA",
        "Find the area between two circles with the same centre",
        [10],
        ["MATH.MENS.CIRCLE.SECTOR_AREA", "MATH.ARITH.INTEGERS.OPERATIONS"],
        [],
    ),
]
