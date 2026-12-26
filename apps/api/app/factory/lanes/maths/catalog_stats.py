# ruff: noqa: E501
"""Statistics (chapter 14 of the old Class 10 maths book): skills and templates. Original wording."""

from __future__ import annotations

from typing import Any

from app.factory.lanes.maths.catalog_ap import tpl as _tpl
from app.factory.lanes.maths.catalog_quad import _c, _r

CHAPTER = "cbse.10.maths.ch14"
P = "MATH.STAT.GROUPED."


def tpl(short, family, skill, box, marks, kind, allowed):  # type: ignore[no-untyped-def]
    t = _tpl(short, family, skill, box, marks, kind, allowed)
    t["syllabus"]["chapter_ref"] = CHAPTER
    t["syllabus"]["forbidden_content"] = [
        "ogive_drawing",
        "step_deviation_only",
        "standard_deviation",
    ]
    return t


def _box(ks: list[int]) -> dict[str, Any]:
    return {"row": _r(0, 93), "s": _c(0, 10, 20), "w": _c(5, 10, 20), "k": _c(*ks)}


TEMPLATES: list[dict[str, Any]] = [
    tpl(
        "C10.STAT.MEAN",
        "stat_mean",
        P + "MEAN",
        _box([4, 5]),
        3,
        "worked_problem_as_mcq",
        ["grouped_mean"],
    ),
    tpl(
        "C10.STAT.MEDIAN",
        "stat_median",
        P + "MEDIAN",
        _box([4, 5]),
        3,
        "worked_problem_as_mcq",
        ["grouped_median"],
    ),
    tpl(
        "C10.STAT.MODE",
        "stat_mode",
        P + "MODE",
        _box([4, 5]),
        3,
        "worked_problem_as_mcq",
        ["grouped_mode"],
    ),
    tpl(
        "C10.STAT.CUMULATIVE",
        "stat_cumulative",
        P + "CUMULATIVE",
        {**_box([4, 5]), "j": _c(0, 1, 2, 3), "dir": _c("less", "more")},
        2,
        "worked_problem_as_mcq",
        ["cumulative_frequency"],
    ),
]

SKILLS: list[tuple[str, str, list[int], list[str], list[str]]] = [
    (
        "MEAN",
        "Find the mean of grouped data using class marks",
        [10],
        ["MATH.ARITH.FRACTIONS_SIMPLIFY", "MATH.ARITH.INTEGERS.OPERATIONS"],
        [],
    ),
    (
        "MEDIAN",
        "Find the median of grouped data with cumulative frequencies",
        [10],
        ["MATH.STAT.GROUPED.MEAN", "MATH.ALG.SUBSTITUTE"],
        [],
    ),
    (
        "MODE",
        "Find the mode of grouped data from the modal class",
        [10],
        ["MATH.STAT.GROUPED.MEAN", "MATH.ALG.SUBSTITUTE"],
        [],
    ),
    (
        "CUMULATIVE",
        "Find a less-than or more-than cumulative frequency from a grouped table",
        [10],
        ["MATH.ARITH.INTEGERS.OPERATIONS"],
        [],
    ),
]
