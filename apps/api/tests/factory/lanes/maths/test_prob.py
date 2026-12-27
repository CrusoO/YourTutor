# ruff: noqa: E501
"""Probability families: the keyed answer matches a separate calculation, and wrong options are real mistakes."""

from __future__ import annotations

from fractions import Fraction

import pytest

from app.factory.lanes.maths.catalog import all_templates
from app.factory.lanes.maths.lane import LANE
from app.factory.lanes.maths.prob import EVENT_COLOURS, KINDS

from .support import tuples

PROB = {t["short"]: t for t in all_templates() if t["short"].startswith("C10.PROB.")}


def test_three_probability_templates_exist() -> None:
    assert sorted(PROB) == ["C10.PROB.BAG", "C10.PROB.DICE", "C10.PROB.TICKETS"]


@pytest.mark.parametrize("short", sorted(PROB))
def test_key_is_a_probability_and_options_differ(short: str) -> None:
    for params in tuples(PROB[short], 40):
        item = LANE.render(PROB[short], params)
        texts = [o["text"] for o in item.options]
        assert len(texts) == 4 and len(set(texts)) == 4
        assert item.options[0]["id"] == "key"
        assert 0 < Fraction(item.options[0]["text"]) < 1


def test_bag_matches_a_direct_count() -> None:
    for q in tuples(PROB["C10.PROB.BAG"], 40):
        counts = [q["n0"], q["n1"], q["n2"], q["n3"]]
        key = Fraction(LANE.render(PROB["C10.PROB.BAG"], q).options[0]["text"])
        assert key == Fraction(sum(counts[i] for i in EVENT_COLOURS[q["ev"]]), sum(counts))


def test_dice_matches_a_direct_count() -> None:
    for q in tuples(PROB["C10.PROB.DICE"], 31):
        kind, n = KINDS[q["kind"]], q["n"]
        pairs = [(a, b) for a in range(1, 7) for b in range(1, 7)]
        good = [
            x
            for x in pairs
            if (
                sum(x) == n if kind == "sum_eq" else sum(x) >= n if kind == "sum_ge" else sum(x) < n
            )
        ]
        key = Fraction(LANE.render(PROB["C10.PROB.DICE"], q).options[0]["text"])
        assert key == Fraction(len(good), 36)


def test_tickets_match_a_direct_count() -> None:
    for q in tuples(PROB["C10.PROB.TICKETS"], 40):
        n, k, kind = q["N"], q["k"], q["kind"]
        nums = range(1, n + 1)
        good = {
            "multiple": [x for x in nums if x % k == 0],
            "not_multiple": [x for x in nums if x % k],
            "prime": [x for x in nums if x > 1 and all(x % d for d in range(2, x))],
            "square": [x for x in nums if round(x**0.5) ** 2 == x],
        }[kind]
        key = Fraction(LANE.render(PROB["C10.PROB.TICKETS"], q).options[0]["text"])
        assert key == Fraction(len(good), n)
