"""AnswerSpec: the structured reply the answer lane asks the model for (ADR 0006).

The model fills a fixed JSON shape; it is never shown as raw text. Our code reads it, checks every
number (`answer_check`) and builds what the learner sees. The schema below is written by hand (the
Anthropic structured-output feature supports only part of JSON Schema) and the pydantic models
re-check everything the schema cannot say.

Teaching style is "ask before telling": `nudge` leads, `answer` and `steps` sit behind a reveal.
"""

from __future__ import annotations

import json
import re
from typing import Any

from pydantic import BaseModel, ConfigDict, Field, ValidationError, field_validator

SLOT = re.compile(r"\{(v[1-9])\}")
SLOT_NAMES = [f"v{n}" for n in range(1, 10)]
LEVELS = ("new", "shaky", "getting_there", "strong")
STYLES = ("steps", "simple", "short")


class Step(BaseModel):
    model_config = ConfigDict(extra="ignore")

    say: str = Field(max_length=400)
    calc: str | None = Field(default=None, max_length=200)
    value_slot: str | None = Field(default=None, pattern=r"^v[1-9]$")
    unit: str | None = Field(default=None, max_length=24)

    @field_validator("value_slot", mode="before")
    @classmethod
    def _bare_slot(cls, value: Any) -> Any:
        """`{v1}` is how the text refers to a slot; written as the slot's name it means `v1`."""
        match = SLOT.fullmatch(value) if isinstance(value, str) else None
        return match.group(1) if match else value


class AnswerSpec(BaseModel):
    model_config = ConfigDict(extra="ignore")

    in_scope: bool = True
    nudge: str = Field(max_length=300)
    answer: str = Field(max_length=600)
    steps: list[Step] = Field(default_factory=list, max_length=6)
    check_question: str | None = Field(default=None, max_length=240)
    facts_used: list[str] = Field(default_factory=list, max_length=12)
    picture: dict[str, Any] | None = None
    video_topic: str | None = Field(default=None, max_length=60)
    follow_ups: list[str] = Field(default_factory=list, max_length=3)
    topic_guess: str | None = Field(default=None, max_length=60)


_STEP_SCHEMA: dict[str, Any] = {
    "type": "object",
    "properties": {
        "say": {"type": "string"},
        "calc": {"type": "string"},
        "value_slot": {"type": "string", "enum": SLOT_NAMES},
        "unit": {"type": "string"},
    },
    "required": ["say"],
    "additionalProperties": False,
}

ANSWER_SCHEMA: dict[str, Any] = {
    "type": "object",
    "properties": {
        "in_scope": {"type": "boolean"},
        "nudge": {"type": "string"},
        # The order is the order the model writes in: the steps first, so that the answer line
        # cites the slot of a step already written and does not guess `{v1}` is the result.
        "steps": {"type": "array", "items": _STEP_SCHEMA},
        "answer": {"type": "string"},
        "check_question": {"type": "string"},
        "facts_used": {"type": "array", "items": {"type": "string"}},
        "video_topic": {"type": "string"},
        "follow_ups": {"type": "array", "items": {"type": "string"}},
        "topic_guess": {"type": "string"},
    },
    "required": ["in_scope", "nudge", "steps", "answer", "follow_ups"],
    "additionalProperties": False,
}


def parse_answer(text: str) -> AnswerSpec | None:
    """The spec in a model reply, or None when it is not valid JSON of the right shape."""
    start, end = text.find("{"), text.rfind("}")
    if start < 0 or end <= start:
        return None
    try:
        data = json.loads(text[start : end + 1])
        if isinstance(data, dict):
            # An empty optional string means "left out".
            data = {k: v for k, v in data.items() if not (k != "nudge" and v == "" and k in _OPT)}
            steps = data.get("steps")
            if isinstance(steps, list):
                data["steps"] = [
                    {k: v for k, v in s.items() if v != "" or k == "say"}
                    for s in steps
                    if isinstance(s, dict)
                ]
        return AnswerSpec.model_validate(data)
    except (ValueError, ValidationError):
        return None


_OPT = {"check_question", "video_topic", "topic_guess"}
