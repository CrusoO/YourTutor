# ruff: noqa: E501
"""Circle families: the keyed answer matches a separate calculation, and wrong options are real mistakes."""

from __future__ import annotations

from fractions import Fraction

import pytest

from app.factory.lanes.maths.catalog import all_templates
from app.factory.lanes.maths.lane import LANE

from .support import tuples

CIRC = {t["short"]: t for t in all_templates() if t["short"].startswith("C10.CIRC.")}
PI = Fraction(22, 7)


def test_three_circle_templates_exist() -> None:
    assert sorted(CIRC) == ["C10.CIRC.ARC", "C10.CIRC.RING", "C10.CIRC.SECTOR"]


@pytest.mark.parametrize("short", sorted(CIRC))
def test_key_option_is_the_answer_and_wrong_options_differ(short: str) -> None:
    template = CIRC[short]
    for params in tuples(template, 40):
        item = LANE.render(template, params)
        texts = [o["text"] for o in item.options]
        assert len(texts) == 4 and len(set(texts)) == 4
        assert item.options[0]["id"] == "key"
        assert Fraction(item.options[0]["text"]).denominator == 1


def test_sector_arc_and_ring_match_independent_formulas() -> None:
    for params in tuples(CIRC["C10.CIRC.SECTOR"], 40):
        r, th = params["r"], params["theta"]
        built = LANE.render(CIRC["C10.CIRC.SECTOR"], params)
        assert Fraction(built.options[0]["text"]) == Fraction(th, 360) * PI * r**2
    for params in tuples(CIRC["C10.CIRC.ARC"], 40):
        r, th = params["r"], params["theta"]
        built = LANE.render(CIRC["C10.CIRC.ARC"], params)
        assert Fraction(built.options[0]["text"]) == Fraction(th, 360) * 2 * PI * r
    for params in tuples(CIRC["C10.CIRC.RING"], 40):
        r, w = params["r"], params["w"]
        built = LANE.render(CIRC["C10.CIRC.RING"], params)
        assert Fraction(built.options[0]["text"]) == PI * ((r + w) ** 2 - r**2)
