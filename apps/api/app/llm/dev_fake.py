# ruff: noqa: E501
"""A local-only stand-in for the Claude client, so the app can be walked in a browser with no live call.

Switched on by DEV_FAKE_MODEL=true. It is a development switch: production refuses to start with it
on (see DEV_ONLY_FLAGS in app/config.py). It answers the answer lane with a few canned, well-formed
AnswerSpecs and everything else with one short plain sentence. It never makes a network call.
"""

from __future__ import annotations

import json
from types import SimpleNamespace
from typing import Any


def _spec(**over: Any) -> dict[str, Any]:
    base: dict[str, Any] = {
        "in_scope": True,
        "nudge": "What do you already know about this? Say it in one line, then look at the answer.",
        "answer": "This is a canned development answer.",
        "steps": [{"say": "Start from what you know."}],
        "check_question": "Can you say it in your own words?",
        "facts_used": [],
        "follow_ups": ["Give me another example"],
        "topic_guess": "development",
    }
    base.update(over)
    return base


def canned(question: str) -> dict[str, Any]:
    q = question.lower()
    if "sky" in q:
        return _spec(
            nudge="Sunlight looks white but holds every colour. What might the air do to it?",
            answer="Air scatters short blue waves much more than red, so blue reaches your eyes from every side.",
            steps=[
                {"say": "Sunlight is a mix of all colours."},
                {"say": "Air molecules scatter short waves, like blue, far more than long ones."},
            ],
            check_question="Why is the sunset red?",
            topic_guess="scattering of light",
        )
    if "ball" in q or "thrown" in q:
        return _spec(
            nudge="What decides how far a ball flies: its speed and what else?",
            answer="The ball lands about {v1} away.",
            steps=[
                {
                    "say": "Range is the speed squared times the sine of twice the angle, divided by g."
                },
                {
                    "say": "Putting the numbers in gives {v1}.",
                    "calc": "(20 m/s)^2 * sin(2 * 30 deg) / g_earth",
                    "value_slot": "v1",
                    "unit": "m",
                },
            ],
            topic_guess="projectile motion",
        )
    if "mole" in q:
        return _spec(
            nudge="Eggs are counted in boxes. What might chemists count in a mole?",
            answer="A mole is a counting unit for very small particles such as atoms and molecules.",
            steps=[{"say": "One mole always holds the same, very large, number of particles."}],
            check_question="What would you count with a mole?",
            topic_guess="the mole",
        )
    if "resistor" in q or "ohm" in q:
        return _spec(
            nudge="In series, do the resistors add or share? Think of one long wire.",
            answer="The current is {v2}.",
            steps=[
                {
                    "say": "In series the resistances add: {v1}.",
                    "calc": "4 ohm + 4 ohm",
                    "value_slot": "v1",
                    "unit": "ohm",
                },
                {
                    "say": "Ohm's law gives the current: {v2}.",
                    "calc": "12 V / v1",
                    "value_slot": "v2",
                    "unit": "A",
                },
            ],
            topic_guess="resistors in series",
        )
    return _spec()


def canned_second(question: str) -> dict[str, Any]:
    """The second solve of the canned numeric answers: the same values."""
    q = question.lower()
    values: list[dict[str, Any]] = []
    if "ball" in q or "thrown" in q:
        values = [{"value": 35.35, "unit": "m"}]
    elif "resistor" in q or "ohm" in q:
        values = [{"value": 1.5, "unit": "A"}]
    return {"working": "", "values": values, "can_solve": bool(values)}


class _Messages:
    def create(self, **kwargs: Any) -> Any:
        turns = kwargs.get("messages") or [{"content": ""}]
        question = str(turns[-1].get("content", ""))
        shape = (kwargs.get("output_config") or {}).get("format")
        second = "can_solve" in ((shape or {}).get("schema") or {}).get("properties", {})
        reply = canned_second(question) if second else canned(question)
        text = json.dumps(reply) if shape else "This is a development reply."
        return SimpleNamespace(
            stop_reason="end_turn",
            content=[SimpleNamespace(type="text", text=text)],
            usage=SimpleNamespace(input_tokens=1, output_tokens=1),
        )


def fake_client() -> Any:
    return SimpleNamespace(messages=_Messages())
