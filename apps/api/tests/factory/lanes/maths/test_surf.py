# ruff: noqa: E501
"""Solids families: the keyed answer matches a separate calculation, and wrong options are real mistakes."""

from __future__ import annotations

from fractions import Fraction

import pytest

from app.factory.lanes.maths.catalog import all_templates
from app.factory.lanes.maths.lane import LANE

from .support import tuples

SURF = {t["short"]: t for t in all_templates() if t["short"].startswith("C10.SURF.")}
PI = Fraction(22, 7)


def test_three_solid_templates_exist() -> None:
    assert sorted(SURF) == ["C10.SURF.COMBO", "C10.SURF.FRUSTUM", "C10.SURF.RECAST"]


@pytest.mark.parametrize("short", sorted(SURF))
def test_key_option_is_the_answer_and_wrong_options_differ(short: str) -> None:
    template = SURF[short]
    for params in tuples(template, 40):
        item = LANE.render(template, params)
        texts = [o["text"] for o in item.options]
        assert len(texts) == 4 and len(set(texts)) == 4
        assert item.options[0]["id"] == "key"
        assert Fraction(item.options[0]["text"]).denominator == 1


def test_answers_match_independent_formulas() -> None:
    for q in tuples(SURF["C10.SURF.COMBO"], 40):
        r, h = q["r"], q["h"]
        built = LANE.render(SURF["C10.SURF.COMBO"], q)
        assert Fraction(built.options[0]["text"]) == PI * r * r * h / 3 + Fraction(2, 3) * PI * r**3
    for q in tuples(SURF["C10.SURF.RECAST"], 40):
        built = LANE.render(SURF["C10.SURF.RECAST"], q)
        n = int(built.options[0]["text"])
        assert n * q["c"] ** 2 * q["d"] == 3 * q["a"] ** 2 * q["b"]
    for q in tuples(SURF["C10.SURF.FRUSTUM"], 40):
        big, small, h = q["R"], q["r"], q["h"]
        built = LANE.render(SURF["C10.SURF.FRUSTUM"], q)
        slabs = sum(  # thin slices of 1/100 of the height, with the radius falling linearly
            PI * (big + (small - big) * Fraction(i * 2 + 1, 200)) ** 2 * Fraction(h, 100)
            for i in range(100)
        )
        assert (
            abs(Fraction(built.options[0]["text"]) - slabs)
            < Fraction(built.options[0]["text"]) / 1000
        )
