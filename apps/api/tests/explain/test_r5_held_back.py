"""Review round 2, finding 3: a value we held back must not appear anywhere else on screen."""

from __future__ import annotations

import json
from types import SimpleNamespace
from typing import Any

import pytest

from app.budget import llm_budget, llm_student_budget
from app.config import settings
from app.explain.answer_check import check_spec, withhold_answer
from app.explain.answer_spec import AnswerSpec
from app.explain.service import Gate
from app.explain.service_answer import build_answer
from app.llm import anthropic_client

AP = "The first term of an AP is 3 and the common difference is 5. Find the 10th term."
MODEL = "anthropic/claude-haiku-5-5"


def _spec(**over: Any) -> AnswerSpec:
    base: dict[str, Any] = {
        "nudge": "What is the rule for the nth term?",
        "answer": "The 10th term is {v1}.",
        "steps": [{"say": "Add it up.", "calc": "3 + 10 * 5", "value_slot": "v1"}],
        "follow_ups": ["Why is the 10th term {v1}?", "What is a common difference?"],
        "check_question": "Is the 10th term {v1}?",
        "topic_guess": "arithmetic progression",
    }
    base.update(over)
    return AnswerSpec.model_validate(base)


def _everything(c: Any) -> str:
    parts = [c.nudge, c.answer, c.check_question or "", c.topic_guess or "", *c.follow_ups]
    parts += [f"{s.say} {s.value or ''} {s.setup or ''}" for s in c.steps]
    return " ".join(parts)


def test_refused_answer_keeps_no_filled_follow_up() -> None:
    checked = check_spec(_spec(), AP)
    assert checked is not None and checked.answer == "" and checked.numbers_unchecked
    assert "53" not in _everything(checked)
    assert checked.follow_ups == ["What is a common difference?"]
    assert checked.check_question is None


def test_refused_answer_keeps_no_filled_topic() -> None:
    checked = check_spec(_spec(topic_guess="the 10th term"), AP)
    assert checked is not None and checked.answer == ""
    assert "53" not in _everything(checked)


def test_a_dropped_steps_value_is_not_repeated_in_the_nudge() -> None:
    question = "A car goes 100 m in 20 s, and a bike goes 5 m/s. Find the car's speed in km."
    spec = _spec(
        nudge="Is it 5?",
        answer="It is {v1}.",
        steps=[{"say": "Divide.", "calc": "100 m / 20 s", "value_slot": "v1", "unit": "kg"}],
        follow_ups=[],
        check_question=None,
        topic_guess=None,
    )
    checked = check_spec(spec, question)
    assert checked is not None and checked.answer == ""
    assert checked.nudge == ""


def test_second_solve_withhold_drops_held_values_and_words() -> None:
    question = "A card is picked from 4 cards. What is the chance?"
    spec = AnswerSpec.model_validate(
        {
            "nudge": "How many cards are there?",
            "answer": "The chance is {v1}.",
            "steps": [
                {"say": "Divide.", "calc": "1 / 4", "value_slot": "v1"},
                {"say": "So the chance is a half."},
            ],
            "follow_ups": ["Why is it a half?", "Why do we divide?"],
            "topic_guess": "chance of a half",
        }
    )
    checked = check_spec(spec, question)
    assert checked is not None
    held = withhold_answer(checked, question)
    text = _everything(held)
    assert "half" not in text and "0.25" not in text and held.answer == ""
    assert held.follow_ups == ["Why do we divide?"]


class _Fake:
    def __init__(self, spec: dict[str, Any], second: dict[str, Any]) -> None:
        self.spec, self.second = spec, second

    def create(self, **kwargs: Any) -> Any:
        schema = ((kwargs.get("output_config") or {}).get("format") or {}).get("schema") or {}
        body = self.second if "can_solve" in schema.get("properties", {}) else self.spec
        return SimpleNamespace(
            stop_reason="end_turn",
            content=[SimpleNamespace(type="text", text=json.dumps(body))],
            usage=SimpleNamespace(input_tokens=1, output_tokens=1),
        )


def test_build_answer_after_disagreement_shows_no_held_words(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    spec = {
        "in_scope": True,
        "nudge": "How many cards are there?",
        "answer": "The chance is {v1}.",
        "steps": [
            {"say": "Divide.", "calc": "1 / 4", "value_slot": "v1"},
            {"say": "So the chance is a half."},
        ],
        "follow_ups": ["Why is it a half?", "Why do we divide?"],
        "topic_guess": "chance of a half",
    }
    second = {"working": "", "values": [{"value": 0.5, "unit": ""}], "can_solve": True}
    fake = _Fake(spec, second)
    monkeypatch.setattr(anthropic_client, "_client", lambda *_a: SimpleNamespace(messages=fake))
    monkeypatch.setattr(settings, "anthropic_api_key", "k")
    monkeypatch.setattr(settings, "llm_model_strong", MODEL)
    monkeypatch.setattr(settings, "explain_enabled", True)
    monkeypatch.setattr(settings, "explain_answer_enabled", True)
    llm_budget.reset()
    llm_student_budget.reset()
    out = build_answer("A card is picked from 4 cards. What is the chance?", "en", Gate(True, True))
    assert out["kind"] == "answer" and out["answer"] == "" and out["numbers_unchecked"]
    assert "half" not in json.dumps(out).lower()
    assert out["follow_ups"] == ["Why do we divide?"]
