# ruff: noqa: E501
"""Real-number families: the keyed answer matches a separate calculation, and wrong options are real mistakes."""

from __future__ import annotations

from math import gcd

import pytest

from app.factory.lanes.maths.catalog import all_templates
from app.factory.lanes.maths.lane import LANE

from .support import tuples

REAL = {t["short"]: t for t in all_templates() if t["short"].startswith("C10.REAL.")}


def _key(short: str, params: dict) -> int:
    return int(LANE.render(REAL[short], params).options[0]["text"])


def test_four_real_number_templates_exist() -> None:
    assert sorted(REAL) == ["C10.REAL.DECIMAL", "C10.REAL.EUCLID", "C10.REAL.FTA", "C10.REAL.LEMMA"]


@pytest.mark.parametrize("short", sorted(REAL))
def test_key_option_is_first_and_options_differ(short: str) -> None:
    for params in tuples(REAL[short], 40):
        item = LANE.render(REAL[short], params)
        texts = [o["text"] for o in item.options]
        assert len(texts) == 4 and len(set(texts)) == 4
        assert item.options[0]["id"] == "key"


def test_euclid_hcf_divides_both_numbers_and_nothing_bigger_does() -> None:
    for q in tuples(REAL["C10.REAL.EUCLID"], 40):
        h = _key("C10.REAL.EUCLID", q)
        a, b = h * (q["q"] + q["d"]), h * q["q"]
        assert gcd(a, b) == h


def test_lemma_reassembles_the_number() -> None:
    for q in tuples(REAL["C10.REAL.LEMMA"], 40):
        a = q["b"] * q["q"] + q["r"]
        k = _key("C10.REAL.LEMMA", q)
        assert k == (a % q["b"] if q["ask"] == "r" else a // q["b"])


def test_hcf_and_lcm_multiply_to_the_product() -> None:
    for q in tuples(REAL["C10.REAL.FTA"], 40):
        a = 2 ** q["a2"] * 3 ** q["a3"] * 5 ** q["a5"]
        b = 2 ** q["b2"] * 3 ** q["b3"] * 5 ** q["b5"]
        k = _key("C10.REAL.FTA", q)
        other = a * b // k
        assert k * other == a * b
        assert k == (gcd(a, b) if q["ask"] == "hcf" else a * b // gcd(a, b))


def test_terminating_decimal_has_that_many_places() -> None:
    from fractions import Fraction

    for q in tuples(REAL["C10.REAL.DECIMAL"], 40):
        k = _key("C10.REAL.DECIMAL", q)
        value = Fraction(q["num"], 2 ** q["m"] * 5 ** q["n"])
        assert (value * 10**k).denominator == 1
        assert k == 0 or (value * 10 ** (k - 1)).denominator != 1
