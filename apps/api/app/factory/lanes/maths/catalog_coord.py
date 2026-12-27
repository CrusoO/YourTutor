# ruff: noqa: E501
"""Coordinate Geometry (chapter 7 of the Class 10 maths book): skills and templates. Original wording."""

from __future__ import annotations

from typing import Any

from app.factory.lanes.maths.catalog_ap import tpl as _tpl
from app.factory.lanes.maths.catalog_quad import _c, _r

CHAPTER = "cbse.10.maths.ch07"
P = "MATH.GEO.COORD."


def tpl(short, family, skill, box, marks, kind, allowed):  # type: ignore[no-untyped-def]
    t = _tpl(short, family, skill, box, marks, kind, allowed)
    t["syllabus"]["chapter_ref"] = CHAPTER
    t["syllabus"]["forbidden_content"] = ["conic_sections", "vectors", "three_dimensions"]
    return t


TEMPLATES: list[dict[str, Any]] = [
    tpl(
        "C10.COORD.DISTANCE",
        "coord_dist",
        P + "DISTANCE",
        {
            "tri": _c(0, 1, 2, 3, 4, 5),
            "swap": _c(0, 1),
            "sx": _c(-1, 1),
            "sy": _c(-1, 1),
            "x1": _r(-6, 6),
            "y1": _r(-6, 6),
        },
        2,
        "short_answer_as_mcq",
        ["distance_formula"],
    ),
    tpl(
        "C10.COORD.SECTION",
        "coord_section",
        P + "SECTION_FORMULA",
        {
            "m": _c(1, 2, 3, 4),
            "n": _c(1, 2, 3, 4),
            "u": _c(-2, -1, 1, 2),
            "w": _c(-2, -1, 1, 2),
            "x1": _r(-2, 2),
            "y1": _r(-2, 2),
            "ask": _c("x", "y"),
        },
        3,
        "worked_problem_as_mcq",
        ["section_formula"],
    ),
    tpl(
        "C10.COORD.AREA",
        "coord_area",
        P + "TRIANGLE_AREA",
        {
            "b": _c(2, 4, 6),
            "h": _c(2, 3, 4, 5),
            "s": _r(0, 3),
            "k": _c(0, 1, -1),
            "j": _c(0, 1),
            "x0": _r(-2, 2),
            "y0": _r(-2, 2),
            "flip": _c(0, 1),
        },
        3,
        "worked_problem_as_mcq",
        ["area_formula"],
    ),
]

# (skill suffix, title, grade_band, prerequisites, misconceptions)
SKILLS: list[tuple[str, str, list[int], list[str], list[str]]] = [
    (
        "DISTANCE",
        "Find the distance between two points from their coordinates",
        [10],
        ["MATH.GEO.PYTHAGORAS_USE", "MATH.ARITH.SQUARES_ROOTS", "MATH.ARITH.INTEGERS.OPERATIONS"],
        [],
    ),
    (
        "SECTION_FORMULA",
        "Find the point that divides a segment in a given ratio",
        [10],
        ["MATH.GEO.COORD.DISTANCE", "MATH.ARITH.FRACTIONS_SIMPLIFY"],
        [],
    ),
    (
        "TRIANGLE_AREA",
        "Find the area of a triangle from the coordinates of its corners",
        [10],
        ["MATH.ALG.SUBSTITUTE", "MATH.ARITH.INTEGERS.OPERATIONS"],
        [],
    ),
]
