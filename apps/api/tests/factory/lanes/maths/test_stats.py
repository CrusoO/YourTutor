# ruff: noqa: E501
"""Grouped-data families: the keyed answer matches a separate calculation, and wrong options are real mistakes."""

from __future__ import annotations

from fractions import Fraction

import pytest

from app.factory.lanes.maths.catalog import all_templates
from app.factory.lanes.maths.lane import LANE
from app.factory.lanes.maths.stats import FREQS

from .support import tuples

STAT = {t["short"]: t for t in all_templates() if t["short"].startswith("C10.STAT.")}


def test_four_statistics_templates_exist() -> None:
    assert sorted(STAT) == [
        "C10.STAT.CUMULATIVE",
        "C10.STAT.MEAN",
        "C10.STAT.MEDIAN",
        "C10.STAT.MODE",
    ]


@pytest.mark.parametrize("short", sorted(STAT))
def test_key_option_is_the_answer_and_wrong_options_differ(short: str) -> None:
    for params in tuples(STAT[short], 40):
        item = LANE.render(STAT[short], params)
        texts = [o["text"] for o in item.options]
        assert len(texts) == 4 and len(set(texts)) == 4
        assert item.options[0]["id"] == "key"
        assert Fraction(item.options[0]["text"]).denominator == 1


def _expanded(params: dict) -> list[Fraction]:
    out: list[Fraction] = []
    for i, f in enumerate(FREQS[params["row"]][: params["k"]]):
        out += [Fraction(2 * params["s"] + params["w"] * (2 * i + 1), 2)] * f
    return out


def test_mean_matches_the_expanded_data() -> None:
    for params in tuples(STAT["C10.STAT.MEAN"], 40):
        data = _expanded(params)
        item = LANE.render(STAT["C10.STAT.MEAN"], params)
        assert Fraction(item.options[0]["text"]) == sum(data) / len(data)


def test_median_lies_inside_the_class_that_holds_the_middle_observation() -> None:
    for params in tuples(STAT["C10.STAT.MEDIAN"], 40):
        freq = FREQS[params["row"]][: params["k"]]
        n, w, s = sum(freq), params["w"], params["s"]
        value = Fraction(LANE.render(STAT["C10.STAT.MEDIAN"], params).options[0]["text"])
        run = 0
        for i, f in enumerate(freq):
            run += f
            if Fraction(run) >= Fraction(n, 2):
                assert s + w * i <= value <= s + w * (i + 1)
                break


def test_mode_lies_inside_the_most_crowded_class() -> None:
    for params in tuples(STAT["C10.STAT.MODE"], 40):
        freq = FREQS[params["row"]][: params["k"]]
        j = freq.index(max(freq))
        lo = params["s"] + params["w"] * j
        value = Fraction(LANE.render(STAT["C10.STAT.MODE"], params).options[0]["text"])
        assert lo <= value <= lo + params["w"]


def test_cumulative_matches_a_direct_count_of_the_observations() -> None:
    for params in tuples(STAT["C10.STAT.CUMULATIVE"], 60):
        freq = FREQS[params["row"]][: params["k"]]
        j = params["j"]
        expected = sum(freq[: j + 1]) if params["dir"] == "less" else sum(freq[j:])
        item = LANE.render(STAT["C10.STAT.CUMULATIVE"], params)
        assert int(item.options[0]["text"]) == expected
