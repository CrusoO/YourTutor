# ruff: noqa: E501
"""Coordinate geometry families: the keyed answer matches a separate calculation, and wrong options are real mistakes."""

from __future__ import annotations

from fractions import Fraction
from math import dist

import pytest

from app.factory.lanes.maths.catalog import all_templates
from app.factory.lanes.maths.lane import LANE

from .support import tuples

COORD = {t["short"]: t for t in all_templates() if t["short"].startswith("C10.COORD.")}


def test_three_coordinate_templates_exist() -> None:
    assert sorted(COORD) == ["C10.COORD.AREA", "C10.COORD.DISTANCE", "C10.COORD.SECTION"]


@pytest.mark.parametrize("short", sorted(COORD))
def test_key_option_is_the_answer_and_wrong_options_differ(short: str) -> None:
    template = COORD[short]
    for params in tuples(template, 40):
        item = LANE.render(template, params)
        texts = [o["text"] for o in item.options]
        assert len(texts) == 4 and len(set(texts)) == 4
        assert item.options[0]["id"] == "key"
        assert all(o["procedure"] != "correct" for o in item.options[1:])


def test_distance_matches_math_dist() -> None:
    for params in tuples(COORD["C10.COORD.DISTANCE"], 60):
        built = LANE._build(COORD["C10.COORD.DISTANCE"], params)  # type: ignore[attr-defined]
        p, q = built.spec["model"]["p"], built.spec["model"]["q"]
        assert Fraction(built.key_text) == Fraction(round(dist(p, q)))
        assert dist(p, q) == round(dist(p, q))


def test_section_point_lies_on_the_segment_in_the_asked_ratio() -> None:
    for params in tuples(COORD["C10.COORD.SECTION"], 60):
        built = LANE._build(COORD["C10.COORD.SECTION"], params)  # type: ignore[attr-defined]
        md = built.spec["model"]
        (ax, ay), (bx, by), m, n = md["a"], md["b"], md["m"], md["n"]
        t = Fraction(m, m + n)
        px, py = ax + (bx - ax) * t, ay + (by - ay) * t
        assert Fraction(built.key_text) == (px if md["ask"] == "x" else py)


def test_area_matches_shoelace() -> None:
    for params in tuples(COORD["C10.COORD.AREA"], 60):
        built = LANE._build(COORD["C10.COORD.AREA"], params)  # type: ignore[attr-defined]
        pts = built.spec["model"]["pts"]
        twice = sum(
            pts[i][0] * pts[(i + 1) % 3][1] - pts[(i + 1) % 3][0] * pts[i][1] for i in range(3)
        )
        assert Fraction(built.key_text) == Fraction(abs(twice), 2)
        assert Fraction(built.key_text) > 0
