"""ADR 0006, the second guard: solve twice. Correctness-critical.

A second model call solves the same question without seeing the first reply; our code compares the
two. No agreement means the set-up only. Every model call here is a fake.
"""

from __future__ import annotations

import json
import logging
from pathlib import Path
from types import SimpleNamespace
from typing import Any

import pytest
import yaml
from fastapi.testclient import TestClient
from sqlalchemy import select

from app.budget import llm_budget, llm_student_budget
from app.config import Settings, settings
from app.db.models import LlmCallRow
from app.explain import answer_second, service_answer
from app.explain.answer_second import SecondValue, agrees, parse_second
from app.explain.service import Gate
from app.explain.service_answer import build_answer
from app.llm import anthropic_client
from tests.conftest import World, auth_header

OPEN = Gate(enabled=True, allowed=True)
MODEL = "anthropic/claude-haiku-5-5"
FIXTURES = Path(__file__).parents[1] / "fixtures" / "eval"
QUESTION = "two resistors of 4 ohm and 6 ohm are in series with a 20 V battery, find the current"
MARKER = "zebrawood"


def _spec(**over: Any) -> dict[str, Any]:
    spec: dict[str, Any] = {
        "in_scope": True,
        "nudge": "Do series resistors add or share?",
        "steps": [
            {
                "say": f"Series resistances add, {MARKER}.",
                "calc": "4 ohm + 6 ohm",
                "value_slot": "v1",
                "unit": "ohm",
            },
            {"say": "Then use the law that links them."},
            {"say": "Ohm's law.", "calc": "20 V / v1", "value_slot": "v2", "unit": "A"},
        ],
        "answer": "The current is {v2}.",
        "follow_ups": ["What if the current were {v2}?", "What is a parallel circuit?"],
    }
    spec.update(over)
    return spec


def _second(*values: tuple[float, str], can_solve: bool = True) -> str:
    return json.dumps(
        {"values": [{"value": v, "unit": u} for v, u in values], "can_solve": can_solve}
    )


def _is_second(request: dict[str, Any]) -> bool:
    schema = ((request.get("output_config") or {}).get("format") or {}).get("schema") or {}
    return "can_solve" in schema.get("properties", {})


class _Fake:
    def __init__(
        self,
        second: str | Exception,
        spec: dict[str, Any] | None = None,
        second_stop: str = "end_turn",
    ) -> None:
        self.spec = spec or _spec()
        self.second = second
        self.second_stop = second_stop
        self.calls: list[dict[str, Any]] = []

    def create(self, **kwargs: Any) -> Any:
        self.calls.append(kwargs)
        stop = "end_turn"
        if _is_second(kwargs):
            if isinstance(self.second, Exception):
                raise self.second
            text, stop = self.second, self.second_stop
        else:
            text = json.dumps(self.spec)
        return SimpleNamespace(
            stop_reason=stop,
            content=[SimpleNamespace(type="text", text=text)],
            usage=SimpleNamespace(input_tokens=9, output_tokens=9),
        )


@pytest.fixture
def setup(monkeypatch: pytest.MonkeyPatch) -> Any:
    def make(second: str | Exception, spec: dict[str, Any] | None = None, **kw: Any) -> _Fake:
        fake = _Fake(second, spec, **kw)
        monkeypatch.setattr(anthropic_client, "_client", lambda *_a: SimpleNamespace(messages=fake))
        return fake

    monkeypatch.setattr(settings, "anthropic_api_key", "k")
    monkeypatch.setattr(settings, "llm_model_strong", MODEL)
    monkeypatch.setattr(settings, "explain_enabled", True)
    monkeypatch.setattr(settings, "explain_answer_enabled", True)
    llm_budget.reset()
    llm_student_budget.reset()
    return make


def _ask() -> dict[str, Any]:
    return build_answer(QUESTION, "en", OPEN)


def _assert_setup_only(out: dict[str, Any]) -> None:
    assert out["kind"] == "answer" and out["answer"] == "" and out["numbers_unchecked"] is True
    assert out["check_question"] is None
    # steps without numbers, and nothing that holds the disputed value
    assert out["steps"] == [
        {"say": "Then use the law that links them.", "value": None, "setup": None}
    ]
    assert out["follow_ups"] == ["What is a parallel circuit?"]
    assert "2 A" not in json.dumps(out)


# ---- the lane -----


def test_the_switch_is_on_by_default() -> None:
    assert Settings(_env_file=None).answer_second_solve is True  # type: ignore[call-arg]


def test_agreement_shows_exactly_what_the_checker_made(
    setup: Any, monkeypatch: pytest.MonkeyPatch
) -> None:
    fake = setup(_second((2.001, "A")))
    out = _ask()
    assert out["answer"] == "The current is 2 A." and len(fake.calls) == 2
    assert "2.001" not in json.dumps(out)
    monkeypatch.setattr(settings, "answer_second_solve", False)
    off = setup(_second((999.0, "A")))
    assert _ask() == out  # off: exactly as before
    assert len(off.calls) == 1


def test_disagreement_gives_the_setup_only_and_no_retry(
    setup: Any, caplog: pytest.LogCaptureFixture
) -> None:
    fake = setup(_second((3.0, "A")))
    with caplog.at_level(logging.INFO):
        out = _ask()
    _assert_setup_only(out)
    assert "3 A" not in json.dumps(out)
    assert len(fake.calls) == 2
    logged = " ".join(r.getMessage() for r in caplog.records if r.name.startswith("app.explain"))
    assert "disagree" in logged
    assert "resistors" not in logged and "2 A" not in logged and "3.0" not in logged


def test_the_second_call_never_sees_the_first_reply(setup: Any) -> None:
    fake = setup(_second((2.0, "A")))
    build_answer(f"{QUESTION}, mail me at kid@example.com", "en", OPEN, level="shaky")
    first, second = fake.calls
    assert second["messages"] == first["messages"]  # the same cleaned, wrapped question
    assert len(second["messages"]) == 1 and second["messages"][0]["role"] == "user"
    assert "kid@example.com" not in json.dumps(second)
    assert MARKER not in json.dumps(second) and "{v2}" not in json.dumps(second)
    assert second["system"] == answer_second.PROMPT_FILE.read_text(encoding="utf-8").strip()
    assert second["system"] != first["system"] and len(second["system"]) < 1500
    assert second["max_tokens"] == 500 and second["thinking"] == {"type": "disabled"}
    assert second["output_config"]["format"]["schema"] == answer_second.SECOND_SCHEMA


@pytest.mark.parametrize(
    ("second", "stop", "code"),
    [
        (_second(can_solve=False), "end_turn", "cannot_solve"),
        (_second((2.0, "A"), can_solve=False), "end_turn", "cannot_solve"),
        ("not json", "end_turn", "unreadable"),
        (_second((2.0, "A")), "refusal", "refusal"),
        (_second((2.0, "A")), "max_tokens", "max_tokens"),
        (RuntimeError("boom"), "end_turn", "provider_error"),
    ],
)
def test_every_failure_of_the_second_call_is_no_agreement(
    setup: Any, caplog: pytest.LogCaptureFixture, second: Any, stop: str, code: str
) -> None:
    fake = setup(second, second_stop=stop)
    with caplog.at_level(logging.INFO):
        _assert_setup_only(_ask())
    assert len(fake.calls) == 2
    assert f"second solve: {code}" in caplog.text


def test_no_second_call_without_a_computed_value_in_the_answer_line(setup: Any) -> None:
    words = setup(_second((2.0, "A")), _spec(answer="Series resistances add.", steps=[]))
    assert _ask()["answer"] and len(words.calls) == 1
    unchecked = setup(_second((2.0, "A")), _spec(answer="The current is 2 A."))
    assert _ask()["answer"] == "" and len(unchecked.calls) == 1  # already the set-up only


def test_a_two_part_answer_needs_every_cited_value(setup: Any) -> None:
    two = _spec(answer="The resistance is {v1} and the current is {v2}.", follow_ups=[])
    setup(_second((2.0, "A"), (10.0, "ohm")), two)
    assert _ask()["answer"] == "The resistance is 10 ohm and the current is 2 A."
    setup(_second((2.0, "A")), two)
    assert _ask()["answer"] == ""
    setup(_second((2.0, "A"), (11.0, "ohm")), two)
    assert _ask()["answer"] == ""


# ---- review round 1 -----


def _twos(say: str) -> dict[str, Any]:
    """A question that says "two", whose answer is also 2 A."""
    return _spec(
        nudge="Do series resistors add or share?",
        steps=[
            {"say": say},
            {"say": "Then use the law that links them."},
            {"say": "Divide.", "calc": "8 V / (2 ohm + 2 ohm)", "value_slot": "v1", "unit": "A"},
        ],
        answer="The current is {v1}.",
        follow_ups=[],
        topic_guess="current of two amperes",
    )


@pytest.mark.parametrize(
    "say",
    [
        "So the current will be two amperes.",  # the computed value, in words
        "Add the two resistances: the total comes to four ohm.",  # a number nobody gave
    ],
)
def test_no_step_word_repeats_the_disputed_value(setup: Any, say: str) -> None:
    setup(_second((3.0, "A")), _twos(say))
    out = build_answer(
        "Two resistors of 2 ohm and 2 ohm are in series with an 8 V battery. Find the current.",
        "en",
        OPEN,
    )
    assert out["answer"] == ""
    assert [s["say"] for s in out["steps"]] == ["Then use the law that links them."]
    assert "amperes" not in json.dumps(out)


@pytest.mark.parametrize(
    ("shown", "value", "unit"),
    [("99", 100, ""), ("199", 200, ""), ("101", 100, ""), ("99%", 100, "%"), ("500", 501, "atoms")],
)
def test_whole_plain_numbers_must_be_equal(shown: str, value: float, unit: str) -> None:
    second = parse_second(_second((value, unit)))
    assert second is not None
    assert not agrees([shown], second.values)


@pytest.mark.parametrize(
    ("shown", "value", "unit"),
    [
        ("99 m", 100, "m"),  # a measured value keeps the 1%
        ("33.33", 33.3, ""),
        ("12346", 12345.6, ""),
        ("6.022 × 10^23", 6.02e23, ""),  # written as a power of ten: a measured size
    ],
)
def test_other_values_keep_one_percent(shown: str, value: float, unit: str) -> None:
    second = parse_second(_second((value, unit)))
    assert second is not None
    assert agrees([shown], second.values)


@pytest.mark.parametrize(
    ("shown", "values"),
    [
        (["0.6667"], [(0.5, ""), (0.6667, ""), (1, "")]),  # a spread of guesses
        (["3 A"], [(3, "A"), (4, "A")]),
        (["3 A"], [(3, "A"), (12, "V")]),  # a quantity the answer line does not cite
        (["3 A"], [(3, "A"), (4, "amps")]),  # an extra value nobody can read
        (["2 A", "2 A"], [(2, "A"), (5, "A")]),  # one slot cited twice is one value
    ],
)
def test_a_hedging_reply_does_not_agree(shown: list[str], values: list[tuple[float, str]]) -> None:
    second = parse_second(_second(*values))
    assert second is not None
    assert not agrees(shown, second.values)


@pytest.mark.parametrize(
    ("shown", "values"),
    [
        (["10 m/s"], [(10, "m/s"), (36, "km/h")]),  # one value, two units
        (["2 m", "3 m"], [(2, "m"), (300, "cm")]),
        (["2 A", "10 ohm"], [(10, "ohm"), (2, "A")]),
    ],
)
def test_one_value_for_each_quantity_agrees(
    shown: list[str], values: list[tuple[float, str]]
) -> None:
    second = parse_second(_second(*values))
    assert second is not None
    assert agrees(shown, second.values)


def test_percent_is_read_only_right_after_the_slot(setup: Any) -> None:
    def spec(answer: str) -> dict[str, Any]:
        calc = "100 * 20 / 50"
        step = {"say": "Divide.", "calc": calc, "value_slot": "v1", "unit": ""}
        return _spec(steps=[step], answer=answer, follow_ups=[])

    q = "20 of 50 students passed. What is the pass percentage, 40 percent or more?"
    setup(_second((40, "%")), spec("The pass percentage is {v1} percent."))
    assert build_answer(q, "en", OPEN)["answer"]
    setup(_second((40, "%")), spec("It needs 40 percent. The count is {v1}."))
    assert build_answer(q, "en", OPEN)["answer"] == ""


def test_the_prompt_asks_for_one_value_for_each_quantity() -> None:
    prompt = answer_second.PROMPT_FILE.read_text(encoding="utf-8")
    assert "one value for each quantity asked" in prompt


# ---- the caps -----


def _post(client: TestClient, token: str) -> dict[str, Any]:
    r = client.post("/explain/answer", json={"prompt": QUESTION}, headers=auth_header(token))
    assert r.status_code == 200, r.text
    out: dict[str, Any] = r.json()
    return out


def test_the_second_call_counts_for_the_app_and_not_for_the_learner(
    client: TestClient, world: World, setup: Any, db: Any, monkeypatch: pytest.MonkeyPatch
) -> None:
    monkeypatch.setattr(settings, "llm_daily_cap_per_student", 1)
    monkeypatch.setattr(settings, "llm_daily_cap", 50)
    setup(_second((2.0, "A")))
    assert _post(client, world.student_token)["answer"] == "The current is 2 A."
    assert llm_budget.used() == 2
    assert llm_student_budget.used(world.student_share_id) == 1
    rows = list(db.scalars(select(LlmCallRow).where(LlmCallRow.purpose == "explain.answer")))
    versions = [service_answer.PROMPT_VERSION, "answer_check/v2"]
    assert sorted(r.prompt_version for r in rows) == versions
    assert all(r.output_text is None for r in rows)


def test_a_spent_daily_cap_at_the_second_call_gives_the_setup_only(
    client: TestClient, world: World, setup: Any, monkeypatch: pytest.MonkeyPatch
) -> None:
    monkeypatch.setattr(settings, "llm_daily_cap", 1)
    fake = setup(_second((2.0, "A")))
    out = _post(client, world.student_token)
    _assert_setup_only(out)  # not "busy": the first call was made and checked
    assert len(fake.calls) == 1 and llm_budget.used() == 1


# ---- the reply of the second solve -----


@pytest.mark.parametrize(
    "text",
    [
        "",
        "[]",
        '{"values": []}',
        '{"can_solve": true}',
        '{"values": [{"value": "2", "unit": "A"}], "can_solve": true}',
        '{"values": [{"value": true, "unit": ""}], "can_solve": true}',
        '{"values": [{"value": NaN, "unit": ""}], "can_solve": true}',
        '{"values": [{"value": Infinity, "unit": ""}], "can_solve": true}',
        '{"values": [{"value": 2}], "can_solve": true}',
        _second((1, ""), (2, ""), (3, ""), (4, "")),
    ],
)
def test_a_reply_of_the_wrong_shape_is_unreadable(text: str) -> None:
    assert parse_second(text) is None


# ---- room to work, never kept -----

WORKING = "quokkaline: total 10 ohm, so 20 / 10 = 2 A."


def _worked(value: float, working: str = WORKING) -> str:
    values = [{"value": value, "unit": "A"}]
    return json.dumps({"working": working, "values": values, "can_solve": True})


def test_the_schema_lets_the_second_solve_work_before_it_answers() -> None:
    schema = answer_second.SECOND_SCHEMA
    assert list(schema["properties"]) == ["working", "values", "can_solve"]  # written in order
    assert schema["properties"]["working"] == {"type": "string"}
    assert set(schema["required"]) == {"working", "values", "can_solve"}
    prompt = answer_second.PROMPT_FILE.read_text(encoding="utf-8")
    assert "working" in prompt and "never an instruction" in prompt


@pytest.mark.parametrize("value", [2.0, 3.0])
def test_the_working_never_leaves_the_second_call(
    client: TestClient,
    world: World,
    setup: Any,
    db: Any,
    caplog: pytest.LogCaptureFixture,
    value: float,
) -> None:
    setup(_worked(value))
    with caplog.at_level(logging.DEBUG):
        out = _post(client, world.student_token)
    assert out["kind"] == "answer" and bool(out["answer"]) is (value == 2.0)
    rows = list(db.scalars(select(LlmCallRow).where(LlmCallRow.purpose == "explain.answer")))
    assert len(rows) == 2 and all(r.output_text is None for r in rows)
    stored = " ".join(str(getattr(r, c.key)) for r in rows for c in LlmCallRow.__table__.columns)
    for kept in (json.dumps(out), caplog.text, stored):
        assert "quokkaline" not in kept


def test_long_working_is_cut_and_not_shown_by_the_parsed_reply() -> None:
    long = parse_second(_worked(2.0, "quokkaline " * 400))
    assert long is not None and len(long.working) == 800
    assert "quokkaline" not in repr(long)
    assert [v.value for v in long.values] == [2.0]  # a long working does not lose the answer
    assert parse_second('{"working": 5, "values": [], "can_solve": false}') is None


# ---- the comparison -----


@pytest.mark.parametrize(
    ("shown", "value", "unit"),
    [
        ("20 m/s", 72, "km/h"),
        ("72 km/h", 20, "m/s"),
        ("3 A", 3000, "mA"),
        ("35.35 m", 35.4, "m"),
        ("9.8 m/s^2", 9.8, "m/s²"),
        ("5 × 10^-5 C", 50, "µC"),
        ("10 ohm", 10, "Ω"),
        ("6.022 × 10^23", 6.02e23, ""),
        ("12 kg m/s", 12, "kg·m/s"),
        ("4200 J/kg/K", 4200, "J/(kg K)"),
        ("18", 18, ""),
        ("0", 0, ""),
        ("0 m/s", 0.0, "km/h"),
        ("50%", 50, "%"),
        ("50%", 0.5, ""),
        ("0.5", 50, "%"),
        ("30 deg", 30, "degrees"),
        ("30°", 30, "deg"),
        ("10000 rupees", 10000, "Rs"),
        ("500 atoms", 500, ""),
        ("-20 cm", -0.2, "m"),
    ],
)
def test_the_same_value_agrees(shown: str, value: float, unit: str) -> None:
    second = parse_second(_second((value, unit)))
    assert second is not None
    assert agrees([shown], second.values)


@pytest.mark.parametrize(
    ("shown", "value", "unit"),
    [
        ("20 m/s", 20, "km/h"),
        ("20 m/s", 20, "m/s^2"),  # dimension mismatch
        ("20 m/s", 20, ""),
        ("18", 18, "m"),
        ("18", 18, "units"),  # not a unit we know
        ("18", 18.3, ""),  # more than 1% away
        ("0", 0.001, ""),
        ("5", 0, ""),
        ("-20 cm", 20, "cm"),
        ("1.6 × 10^-19 C", 1.9e-19, "C"),  # no absolute slack for a tiny value
        ("50%", 50, ""),
        ("30 deg", 30, ""),
        ("30 deg", 30, "rad"),
        ("10000 rupees", 10000, ""),
        ("25 K", 25, "°C"),
    ],
)
def test_a_different_value_or_unit_does_not_agree(shown: str, value: float, unit: str) -> None:
    second = parse_second(_second((value, unit)))
    assert second is not None
    assert not agrees([shown], second.values)


def test_a_bare_value_the_answer_calls_a_percentage_is_one() -> None:
    second = parse_second(_second((40, "%")))
    assert second is not None
    assert agrees(["40"], second.values, percent=[True])
    assert not agrees(["40"], second.values)


def test_nothing_to_compare_is_not_agreement() -> None:
    second = parse_second(_second((1, "")))
    assert second is not None
    assert not agrees([], second.values)
    assert not agrees(["1"], [])


# ---- the known wrong answers -----


def test_every_known_wrong_value_is_rejected_against_the_right_one() -> None:
    wrong = yaml.safe_load((FIXTURES / "answer_lane_wrong_values.yaml").read_text("utf-8"))
    questions = yaml.safe_load((FIXTURES / "answer_lane_v1.yaml").read_text("utf-8"))["questions"]
    expected = {q["id"]: q.get("expected") for q in questions}
    assert len(wrong) == 11
    for case in wrong:
        right = [(e["value"], e["unit"]) for e in expected[case["id"]]]
        second = parse_second(_second(*right))
        assert second is not None
        assert not agrees(case["shown"], second.values), case["id"]


# ---- review round 2, finding 4: the order of values of one dimension ----


def test_two_values_of_one_dimension_in_swapped_order_do_not_agree() -> None:
    shown = ["8", "12"]  # "The larger is 8 and the smaller is 12" (wrong way round)
    asked = "Find the larger and the smaller number."  # an order is named: position counts
    swapped = [SecondValue(value=12, unit=""), SecondValue(value=8, unit="")]
    assert not agrees(shown, swapped, question=asked)
    assert agrees(
        shown, [SecondValue(value=8, unit=""), SecondValue(value=12, unit="")], question=asked
    )


def test_order_is_only_asked_within_a_dimension() -> None:
    shown = ["3 A", "12 V"]
    assert agrees(shown, [SecondValue(value=12, unit="V"), SecondValue(value=3, unit="A")])
    assert not agrees(
        ["3 A", "2 A"],
        [SecondValue(value=2, unit="A"), SecondValue(value=3, unit="A")],
        question="Find the first and the second current.",
    )


def test_a_value_cited_twice_still_agrees() -> None:
    assert agrees(["2 A", "2 A"], [SecondValue(value=2, unit="A")])


# ---- review round 3, finding 2: labels through the whole lane ----

PAIR_Q = "Two numbers add to 20 and differ by 4. Find the larger and the smaller."


def _pair(answer: str) -> dict[str, Any]:
    return _spec(
        steps=[
            {"say": "Add and share.", "calc": "(20 + 4) / 2", "value_slot": "v1", "unit": ""},
            {"say": "Subtract and share.", "calc": "(20 - 4) / 2", "value_slot": "v2", "unit": ""},
        ],
        answer=answer,
        follow_ups=[],
    )


def _labelled(*pairs: tuple[float, str]) -> str:
    return json.dumps(
        {
            "values": [{"value": v, "unit": "", "label": label} for v, label in pairs],
            "can_solve": True,
        }
    )


def test_a_swapped_pair_is_withheld_by_label(setup: Any) -> None:
    second = _labelled((8, "smaller"), (12, "larger"))
    setup(second, _pair("The smaller is {v1} and the larger is {v2}."))  # 12 and 8: swapped
    assert build_answer(PAIR_Q, "en", OPEN)["answer"] == ""
    setup(second, _pair("The smaller is {v2} and the larger is {v1}."))
    assert build_answer(PAIR_Q, "en", OPEN)["answer"] == "The smaller is 8 and the larger is 12."
