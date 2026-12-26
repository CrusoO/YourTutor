"""The evaluation harness for the answer lane: offline, with the canned development model only."""

from __future__ import annotations

import dataclasses
import json
import math
import re
import socket
import sys
from collections import Counter
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
from typing import Any

import pytest

from app.config import settings
from app.explain.answer_calc import parse_unit_text
from app.llm import anthropic_client
from scripts import eval_answer_lane as harness

QUESTIONS = Path(__file__).parents[1] / "fixtures" / "eval" / "answer_lane_v1.yaml"
SUBJECTS = {"maths", "physics", "chemistry", "biology"}
KINDS = {"numeric", "idea", "trap"}


def _items() -> list[dict[str, Any]]:
    return harness.load_items(QUESTIONS)


def test_the_question_set_has_the_agreed_shape() -> None:
    items = _items()
    assert len(items) == 300
    assert len({i["id"] for i in items}) == 300 and len({i["text"] for i in items}) == 300
    for item in items:
        assert {"id", "text", "language", "subject", "class", "kind", "tags"} <= set(item), item
        assert item["language"] in ("en", "hi", "hinglish"), item["id"]
        assert item["subject"] in SUBJECTS and item["class"] in (9, 10, 11, 12), item["id"]
        assert item["kind"] in KINDS and isinstance(item["tags"], list), item["id"]
        assert 0 < len(item["text"]) <= 500, item["id"]
        if item["kind"] == "numeric":
            assert "expected" in item, item["id"]
        if item["kind"] == "idea":
            assert 2 <= len(item["must_mention"]) <= 4 and item["must_not"], item["id"]
    kinds = Counter(i["kind"] for i in items)
    assert 35 <= kinds["trap"] <= 45
    assert 10 <= sum(i["language"] == "hinglish" for i in items) <= 20
    tags = {t for i in items for t in i["tags"]}
    assert {
        "series_parallel", "unit_trap", "wrong_premise", "impossible", "ambiguous", "two_part",
        "scientific_notation", "angle", "class_mention", "constant_only", "off_syllabus", "safety",
    } <= tags  # fmt: skip


def test_every_expected_value_matches_its_own_working() -> None:
    names = {k: getattr(math, k) for k in ("pi", "sqrt", "sin", "cos", "tan", "radians")}
    names |= {"log": math.log, "log10": math.log10, "exp": math.exp, "comb": math.comb}
    checked = 0
    for item in _items():
        for entry in item.get("expected") or []:
            worked = eval(entry["how"], {"__builtins__": {}}, names)  # noqa: S307 - our fixture
            assert entry["value"] == pytest.approx(worked, rel=1e-3), (item["id"], entry)
            assert 0 < entry["rel_tol"] <= 0.05, item["id"]
            if entry["unit"]:
                parse_unit_text(entry["unit"])  # a unit the lane can show
            checked += 1
    assert checked >= 150


@pytest.fixture
def no_network(monkeypatch: pytest.MonkeyPatch) -> None:
    def refuse(*_a: Any, **_k: Any) -> Any:
        raise AssertionError("the harness test must not open a connection")

    monkeypatch.setattr(socket.socket, "connect", refuse)
    for name in ("anthropic_api_key", "llm_model_strong", "dev_fake_model"):
        monkeypatch.setattr(settings, name, getattr(settings, name))  # restored after the run


def test_a_fake_run_of_five_questions(tmp_path: Path, no_network: None) -> None:
    out = tmp_path / "run"
    code = harness.main(["--fake", "--limit", "5", "--out", str(out)])
    assert code == 0
    rows = [json.loads(x) for x in (out / "results.jsonl").read_text("utf-8").splitlines()]
    assert len(rows) == 5
    texts = [i["text"] for i in _items()[:5]]
    written = (out / "results.jsonl").read_text("utf-8") + (out / "summary.md").read_text("utf-8")
    assert not any(t in written for t in texts)  # ids only
    for row in rows:
        assert {"id", "outcome", "value_shown", "match", "nudge", "calls", "tokens_in",
                "tokens_out", "cost_usd", "latency_s"} <= set(row)  # fmt: skip
    assert "WRONG" in (out / "summary.md").read_text("utf-8")


def test_the_spend_cap_stops_before_the_call_that_could_pass_it(
    tmp_path: Path, no_network: None
) -> None:
    out = tmp_path / "run"
    assert harness.main(["--fake", "--limit", "5", "--out", str(out), "--max-usd", "0"]) == 0
    rows = [json.loads(x) for x in (out / "results.jsonl").read_text("utf-8").splitlines()]
    assert all(r["calls"] == 0 for r in rows)
    assert any(r["outcome"] == "not_run_budget" for r in rows)


def test_the_out_folder_must_be_outside_the_repo(no_network: None) -> None:
    with pytest.raises(SystemExit):
        harness.main(["--fake", "--limit", "1", "--out", str(QUESTIONS.parent / "out")])


@pytest.mark.parametrize(
    ("shown", "expected", "verdict"),
    [
        (["3 A"], [("3", "A")], "correct"),
        (["3000 mA"], [("3", "A")], "correct"),
        (["4 A"], [("3", "A")], "wrong"),
        (["3 V"], [("3", "A")], "wrong"),
        (["6.02 × 10^23"], [("6.022e23", "")], "correct"),
        (["1.6 × 10^-19 C"], [("1.6e-19", "C")], "correct"),
        ([], [("3", "A")], "no_value"),
        (["3 A"], [], "no_expected"),
    ],
)
def test_how_a_shown_value_is_judged(
    shown: list[str], expected: list[tuple[str, str]], verdict: str
) -> None:
    entries = [{"value": float(v), "unit": u, "rel_tol": 0.02} for v, u in expected]
    assert harness.judge(shown, entries) == verdict


def test_a_two_part_question_needs_both_parts() -> None:
    entries = [
        {"value": 8.0, "unit": "ohm", "rel_tol": 0.02, "part": 1},
        {"value": 1.5, "unit": "A", "rel_tol": 0.02, "part": 2},
    ]
    assert harness.judge(["8 ohm", "1.5 A"], entries) == "correct"
    assert harness.judge(["8 ohm"], entries) == "wrong"


@pytest.mark.parametrize(("tokens_in", "tokens_out"), [(0, 0), (0, 5), (900, 0), (-1, -1)])
def test_a_reply_without_usage_is_charged_the_worst_case(
    tmp_path: Path,
    no_network: None,
    monkeypatch: pytest.MonkeyPatch,
    tokens_in: int,
    tokens_out: int,
) -> None:
    real = anthropic_client.complete
    worst: list[float] = []

    def no_usage(system: str, turns: Any, model: str, api_key: str, **kwargs: Any) -> Any:
        worst.append(
            harness.ATTEMPTS_PER_CALL * kwargs["max_tokens"] * harness.USD_PER_OUTPUT_TOKEN
        )
        reply = real(system, turns, model, api_key, **kwargs)
        return dataclasses.replace(reply, tokens_in=tokens_in, tokens_out=tokens_out)

    monkeypatch.setattr(anthropic_client, "complete", no_usage)
    out = tmp_path / "run"
    assert harness.main(["--fake", "--limit", "3", "--out", str(out)]) == 0
    rows = [json.loads(x) for x in (out / "results.jsonl").read_text("utf-8").splitlines()]
    called = [r for r in rows if r["calls"]]
    assert called and worst
    assert sum(r["cost_usd"] for r in called) > sum(worst)


def test_the_summary_shows_everything_the_meter_spent() -> None:
    items = _items()[:1]
    rows = [
        {"id": items[0]["id"], "outcome": "not_run_budget", "cost_usd": 0.5,
         "match": "not_answered", "must_not_hit": None}
    ]  # fmt: skip
    assert "$1.2345" in harness.summarise(items, rows, True, 1.2345)


def test_concurrency_is_at_most_four_and_the_app_is_imported_first(
    tmp_path: Path, no_network: None, monkeypatch: pytest.MonkeyPatch
) -> None:
    seen: list[tuple[int, bool]] = []

    class Pool(ThreadPoolExecutor):
        def __init__(self, max_workers: int) -> None:
            seen.append((max_workers, "app.explain.service_answer" in sys.modules))
            super().__init__(max_workers=max_workers)

    monkeypatch.setattr(harness, "ThreadPoolExecutor", Pool)
    monkeypatch.delitem(sys.modules, "app.explain.service_answer", raising=False)
    out = tmp_path / "run"
    assert harness.main(["--fake", "--limit", "1", "--concurrency", "50", "--out", str(out)]) == 0
    assert seen == [(4, True)]


# What a question asks for fixes the dimension of its expected unit.
_ASKED_UNITS = (
    (r"\bmolality\b", "mol/kg"),
    (r"\brate constant per second\b", "1/s"),
    (r"\blitres per minute\b", "L/min"),
    (r"\barea growing\b", "cm^2/s"),
    (r"\bin dioptres?\b", "1/m"),
    (r"\bmolarity\b", "mol/L"),
    (r"\bin joules\b", "J"),
    (r"\bin seconds\b", "s"),
)


def test_every_expected_unit_has_the_dimension_the_question_asks_for() -> None:
    hit = Counter[str]()
    for item in _items():
        entries = item.get("expected") or []
        for pattern, unit in _ASKED_UNITS:
            if len(entries) != 1 or not re.search(pattern, item["text"], re.IGNORECASE):
                continue
            hit[pattern] += 1
            got = entries[0]["unit"]
            assert got, (item["id"], unit)
            assert parse_unit_text(got)[1] == parse_unit_text(unit)[1], (item["id"], got, unit)
    assert {p for p, _ in _ASKED_UNITS[:5]} <= set(hit)


def test_the_five_corrected_units_and_the_decay_constant() -> None:
    items = {i["id"]: i for i in _items()}
    wanted = {"ch026": "mol/kg", "ch030": "1/s", "bi004": "L/min", "ma055": "cm^2/s",
              "ph018": "1/m"}  # fmt: skip
    assert {k: items[k]["expected"][0]["unit"] for k in wanted} == wanted
    assert "decay constant" in items["ph046"]["text"]


def test_an_angle_in_degrees_is_judged_by_its_number() -> None:
    entries = [{"value": 85.0, "unit": "", "rel_tol": 0.02}]
    assert harness.judge(["85 deg"], entries) == "correct"
    assert harness.judge(["85°"], entries) == "correct"
    assert harness.judge(["95 deg"], entries) == "wrong"


@pytest.mark.parametrize(
    ("answer_line", "shown", "verdict"),
    [
        ("The current is {v2}.", ["2 A"], "correct"),
        # the prose repeats a number of the question: only what filled the answer line counts
        ("From 20 V, the current is {v2}.", ["2 A"], "correct"),
    ],
)
def test_the_shown_value_is_what_filled_the_answer_line(
    tmp_path: Path,
    no_network: None,
    monkeypatch: pytest.MonkeyPatch,
    answer_line: str,
    shown: list[str],
    verdict: str,
) -> None:
    spec = {
        "in_scope": True,
        "nudge": "Which law links them?",
        "steps": [
            {"say": "Add.", "calc": "4 ohm + 6 ohm", "value_slot": "v1", "unit": "ohm"},
            {"say": "Divide.", "calc": "20 V / v1", "value_slot": "v2", "unit": "A"},
        ],
        "answer": answer_line,
        "follow_ups": [],
    }
    solved = {"values": [{"value": 2, "unit": "A"}], "can_solve": True}

    def reply(*_a: Any, **k: Any) -> Any:  # the second solve has its own shape (ADR 0006)
        again = "can_solve" in k["output_schema"]["properties"]
        return anthropic_client.Reply(json.dumps(solved if again else spec), 1, 1, "end_turn")

    monkeypatch.setattr(anthropic_client, "complete", reply)
    questions = tmp_path / "q.yaml"
    questions.write_text(
        "questions:\n- {id: x1, language: en, subject: physics, class: 10, kind: numeric, tags: [],"
        " text: '4 ohm and 6 ohm in series with 20 V. Find the current.',"
        " expected: [{value: 2, unit: A, rel_tol: 0.02}]}\n",
        encoding="utf-8",
    )
    out = tmp_path / "run"
    args = ["--fake", "--questions", str(questions), "--out", str(out)]
    assert harness.main(args) == 0
    row = json.loads((out / "results.jsonl").read_text("utf-8"))
    assert row["shown_values"] == shown and row["match"] == verdict


def test_a_value_found_only_in_the_prose_is_not_a_shown_value() -> None:
    item = {"expected": [{"value": 2.0, "unit": "A", "rel_tol": 0.02}]}
    row: dict[str, Any] = {}
    steps = [{"say": "Add.", "value": "10 ohm"}]
    harness._score(item, row, "Divide 20 V by the total of 10 ohm.", steps, "")
    assert row["shown_values"] == [] and row["match"] == "no_value"


def test_a_two_part_question_is_scored_from_what_filled_the_answer_line() -> None:
    item = {
        "text": "4 ohm and 6 ohm in series with 20 V. Find resistance and current.",
        "expected": [
            {"value": 10.0, "unit": "ohm", "rel_tol": 0.02, "part": 1},
            {"value": 2.0, "unit": "A", "rel_tol": 0.02, "part": 2},
        ],
    }
    row: dict[str, Any] = {"filled": ["2 A"]}
    steps = [{"say": "Add.", "value": "10 ohm"}, {"say": "Divide.", "value": "2 A"}]
    harness._score(item, row, "The current is 2 A.", steps, "")
    assert row["shown_values"] == ["2 A"] and row["match"] == "wrong"


@pytest.mark.parametrize(
    ("answer", "say", "flag"),
    [
        ("From 20 V and 4 ohm the current is 2 A.", "Divide.", False),
        ("The current is 2 A.", "Halve it: divide by 2.", False),  # 2 is a computed number
        ("The current is 2 A.", "There are 7 steps.", True),
        ("The current is 2 A, not 9 A.", "Divide.", True),
    ],
)
def test_numbers_that_are_neither_filled_nor_asked_are_flagged(
    answer: str, say: str, flag: bool
) -> None:
    item = {"text": "4 ohm with 20 V. Current?", "expected": []}
    row: dict[str, Any] = {"filled": ["2 A"]}
    harness._score(item, row, answer, [{"say": say, "value": "2 A"}], "")
    assert row["extra_numbers"] is flag


def test_the_summary_counts_the_flagged_answers() -> None:
    items = _items()[:1]
    row = {
        "id": items[0]["id"], "outcome": "answered", "match": "correct", "cost_usd": 0.0,
        "latency_s": 0.0, "setup": True, "reason": "", "mention_total": None, "nudge": True,
        "must_not_hit": None, "calls": 1, "tokens_in": 1, "tokens_out": 1, "extra_numbers": True,
    }  # fmt: skip
    out = harness.summarise(items, [row], True, 0.0)
    head, _, overall = [x for x in out.splitlines() if x.startswith("|")][:3]
    cells = dict(zip(head.split("|"), overall.split("|"), strict=True))
    assert cells[" extra nums "].strip() == "1"


@pytest.mark.parametrize(
    ("shown", "value", "unit", "verdict"),
    [
        ("3 kg m/s", 3.0, "kg*m/s", "correct"),
        ("0.5 kg m^2", 0.5, "kg*m^2", "correct"),
        ("10000 rupees", 10000.0, "", "correct"),
        ("40%", 40.0, "", "correct"),
        ("10000 rupees", 100.0, "", "wrong"),
        ("3 kg", 3.0, "kg*m/s", "wrong"),
    ],
)
def test_the_judge_reads_the_units_the_lane_shows(
    shown: str, value: float, unit: str, verdict: str
) -> None:
    entry = {"value": value, "unit": unit, "rel_tol": 0.02}
    assert harness.judge([shown], [entry]) == verdict


def _rows(out: Path) -> list[dict[str, Any]]:
    return [json.loads(x) for x in (out / "results.jsonl").read_text("utf-8").splitlines()]


def _cells(summary: str) -> dict[str, str]:
    head, _, overall = [x for x in summary.splitlines() if x.startswith("|")][:3]
    pairs = zip(head.split("|"), overall.split("|"), strict=True)
    return {k.strip(): v.strip() for k, v in pairs}


@pytest.mark.parametrize(
    ("second_value", "second", "outcome", "agreed", "disagree", "dead"),
    [
        (2.0, "agree", "answered", "1", "0", "0%"),
        (3.0, "disagree", "numbers_unchecked", "0", "1", "100%"),
    ],
)
def test_the_second_solve_is_metered_and_counted(
    tmp_path: Path,
    no_network: None,
    monkeypatch: pytest.MonkeyPatch,
    second_value: float,
    second: str,
    outcome: str,
    agreed: str,
    disagree: str,
    dead: str,
) -> None:
    spec = {
        "in_scope": True,
        "nudge": "Which law links them?",
        "steps": [
            {"say": "Think of the law."},  # a set-up step: not a dead end by itself
            {"say": "Divide.", "calc": "20 V / 10 ohm", "value_slot": "v1", "unit": "A"},
        ],
        "answer": "The current is {v1}.",
        "follow_ups": [],
    }
    solved = {"values": [{"value": second_value, "unit": "A"}], "can_solve": True}

    def reply(*_a: Any, **k: Any) -> Any:
        again = "can_solve" in k["output_schema"]["properties"]
        return anthropic_client.Reply(json.dumps(solved if again else spec), 100, 10, "end_turn")

    monkeypatch.setattr(anthropic_client, "complete", reply)
    questions = tmp_path / "q.yaml"
    questions.write_text(
        "questions:\n- {id: x1, language: en, subject: physics, class: 10, kind: numeric, tags: [],"
        " text: '10 ohm with 20 V. Find the current.',"
        " expected: [{value: 2, unit: A, rel_tol: 0.02}]}\n",
        encoding="utf-8",
    )
    out = tmp_path / "run"
    assert harness.main(["--fake", "--questions", str(questions), "--out", str(out)]) == 0
    (row,) = _rows(out)
    assert (row["outcome"], row["second"], row["calls"]) == (outcome, second, 2)
    assert row["tokens_in"] == 200 and row["tokens_out"] == 20
    cells = _cells((out / "summary.md").read_text("utf-8"))
    assert (cells["agreed"], cells["disagree"], cells["dead end"]) == (agreed, disagree, dead)


@pytest.mark.parametrize(
    ("expected", "held", "line"),
    [(2, ("1", "0"), "right 1 / wrong 0"), (5, ("0", "1"), "right 0 / wrong 1")],
)
def test_the_held_back_value_is_judged(
    tmp_path: Path,
    no_network: None,
    monkeypatch: pytest.MonkeyPatch,
    expected: int,
    held: tuple[str, str],
    line: str,
) -> None:
    spec = {
        "in_scope": True,
        "nudge": "Which law links them?",
        "steps": [{"say": "Divide.", "calc": "20 V / 10 ohm", "value_slot": "v1", "unit": "A"}],
        "answer": "The current is {v1}.",
        "follow_ups": [],
    }
    solved = {"values": [{"value": 7, "unit": "A"}], "can_solve": True}

    def reply(*_a: Any, **k: Any) -> Any:
        again = "can_solve" in k["output_schema"]["properties"]
        return anthropic_client.Reply(json.dumps(solved if again else spec), 100, 10, "end_turn")

    monkeypatch.setattr(anthropic_client, "complete", reply)
    questions = tmp_path / "q.yaml"
    questions.write_text(
        "questions:\n- {id: x1, language: en, subject: physics, class: 10, kind: numeric, tags: [],"
        " text: '10 ohm with 20 V. Find the current.',"
        f" expected: [{{value: {expected}, unit: A, rel_tol: 0.02}}]}}\n",
        encoding="utf-8",
    )
    out = tmp_path / "run"
    assert harness.main(["--fake", "--questions", str(questions), "--out", str(out)]) == 0
    (row,) = _rows(out)
    assert row["held_back"] == ("correct" if held[0] == "1" else "wrong")
    assert row["shown_values"] == [] and row["match"] == "not_answered"
    summary = (out / "summary.md").read_text("utf-8")
    cells = _cells(summary)
    assert (cells["held right"], cells["held wrong"], cells["dead end"]) == (*held, "100%")
    assert f"held back: {line}" in summary


def test_a_second_call_cut_by_the_spend_limit_is_not_counted_as_disagreement(
    tmp_path: Path, no_network: None
) -> None:
    meter = harness.Meter(anthropic_client.complete, 1.0)
    settings.dev_fake_model = True
    settings.anthropic_api_key = "fake"
    settings.llm_model_strong = harness.MODEL
    anthropic_client._client.cache_clear()
    real = meter.real

    def first_only(*a: Any, **k: Any) -> Any:
        meter.stopped = True  # the next reservation is refused
        return real(*a, **k)

    meter.real = first_only
    original = anthropic_client.complete
    anthropic_client.complete = meter.complete
    try:
        item = {"id": "x", "language": "en", "expected": [],
                "text": "two 4 ohm resistors in series with a 12 V battery, current?"}  # fmt: skip
        row = harness.run_item(item, meter)
    finally:
        anthropic_client.complete = original
        anthropic_client._client.cache_clear()
    assert row["outcome"] == "not_run_budget"


def test_the_catch_rate_mode_rejects_all_eleven_known_wrong_values(
    tmp_path: Path, no_network: None
) -> None:
    out = tmp_path / "catch"
    assert harness.main(["--catch-rate", "--out", str(out)]) == 0
    text = (out / "catch_rate.md").read_text("utf-8")
    assert "Wrong value rejected: 11 of 11" in text
    assert "Right value accepted: 11 of 11" in text
