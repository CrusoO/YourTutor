# ruff: noqa: E501
"""Surface Areas and Volumes (chapter 13 of the old Class 10 maths book): skills and templates. Original wording."""

from __future__ import annotations

from typing import Any

from app.factory.lanes.maths.catalog_ap import tpl as _tpl
from app.factory.lanes.maths.catalog_quad import _c, _r

CHAPTER = "cbse.10.maths.ch13"
P = "MATH.MENS.SOLIDS."


def tpl(short, family, skill, box, marks, kind, allowed):  # type: ignore[no-untyped-def]
    t = _tpl(short, family, skill, box, marks, kind, allowed)
    t["syllabus"]["chapter_ref"] = CHAPTER
    t["syllabus"]["forbidden_content"] = ["frustum_surface_area", "irrational_pi", "calculator_use"]
    return t


TEMPLATES: list[dict[str, Any]] = [
    tpl(
        "C10.SURF.COMBO",
        "surf_combo",
        P + "COMBINED_VOLUME",
        {"r": _c(3, 6, 7, 9, 12, 14, 21), "h": _r(3, 24)},
        3,
        "worked_problem_as_mcq",
        ["combined_solid_volume"],
    ),
    tpl(
        "C10.SURF.RECAST",
        "surf_recast",
        P + "RECAST_SOLIDS",
        {"a": _r(2, 9), "b": _r(2, 12), "c": _r(1, 4), "d": _r(1, 6)},
        3,
        "worked_problem_as_mcq",
        ["volume_conservation"],
    ),
    tpl(
        "C10.SURF.FRUSTUM",
        "surf_frustum",
        P + "FRUSTUM_VOLUME",
        {"R": _r(3, 14), "r": _r(1, 13), "h": _r(3, 21)},
        3,
        "worked_problem_as_mcq",
        ["frustum_volume"],
    ),
]

SKILLS: list[tuple[str, str, list[int], list[str], list[str]]] = [
    (
        "COMBINED_VOLUME",
        "Find the volume of a solid made from a cone and a hemisphere",
        [10],
        ["MATH.MENS.CIRCLE.SECTOR_AREA", "MATH.ARITH.FRACTIONS_SIMPLIFY"],
        [],
    ),
    (
        "RECAST_SOLIDS",
        "Find how many small solids can be made by melting a big one",
        [10],
        ["MATH.MENS.SOLIDS.COMBINED_VOLUME", "MATH.ARITH.FRACTIONS_SIMPLIFY"],
        [],
    ),
    (
        "FRUSTUM_VOLUME",
        "Find the volume of a frustum of a cone",
        [10],
        ["MATH.MENS.SOLIDS.COMBINED_VOLUME", "MATH.ALG.SUBSTITUTE"],
        [],
    ),
]
