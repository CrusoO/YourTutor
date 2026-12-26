# ruff: noqa: E501
"""Polynomials and triangles families: the keyed answer matches a separate calculation."""

from __future__ import annotations

from math import isqrt

import pytest

from app.factory.lanes.maths.catalog import all_templates
from app.factory.lanes.maths.lane import LANE
from app.factory.lanes.maths.tri import TRIPLES

from .support import tuples

T = {t["short"]: t for t in all_templates() if t["short"].startswith(("C10.POLY.", "C10.TRI."))}


def _key(short: str, params: dict) -> int:
    return int(LANE.render(T[short], params).options[0]["text"])


def test_four_templates_exist() -> None:
    assert sorted(T) == [
        "C10.POLY.REMAINDER",
        "C10.POLY.ZEROS",
        "C10.TRI.AREA_RATIO",
        "C10.TRI.PYTHAGORAS",
    ]


@pytest.mark.parametrize("short", sorted(T))
def test_key_option_is_first_and_options_differ(short: str) -> None:
    for params in tuples(T[short], 40):
        item = LANE.render(T[short], params)
        texts = [o["text"] for o in item.options]
        assert len(texts) == 4 and len(set(texts)) == 4
        assert item.options[0]["id"] == "key"


def test_zeros_relations_hold_for_the_polynomial_shown() -> None:
    for q in tuples(T["C10.POLY.ZEROS"], 40):
        a, al, be = q["a"], q["al"], q["be"]
        b, c = -a * (al + be), a * al * be
        assert a * al * al + b * al + c == 0 and a * be * be + b * be + c == 0
        assert _key("C10.POLY.ZEROS", q) == (al + be if q["ask"] == "sum" else al * be)


def test_remainder_matches_direct_division() -> None:
    for q in tuples(T["C10.POLY.REMAINDER"], 40):
        k, u, v, r = q["k"], q["u"], q["v"], q["r"]
        coeffs = [-k * v + r, v - k * u, u - k, 1]
        value = sum(c * k**i for i, c in enumerate(coeffs))
        assert value == r == _key("C10.POLY.REMAINDER", q)


def test_pythagoras_answer_completes_a_right_triangle() -> None:
    for q in tuples(T["C10.TRI.PYTHAGORAS"], 40):
        x, y, z = (s * q["m"] for s in TRIPLES[q["tri"]])
        k = _key("C10.TRI.PYTHAGORAS", q)
        assert k == (z if q["ask"] == "hyp" else x)
        assert isqrt(x * x + y * y) == z


def test_area_ratio_is_the_square_of_the_side_ratio() -> None:
    for q in tuples(T["C10.TRI.AREA_RATIO"], 40):
        m, n, k = q["m"], q["n"], q["k"]
        assert _key("C10.TRI.AREA_RATIO", q) * m * m == k * m * m * n * n
