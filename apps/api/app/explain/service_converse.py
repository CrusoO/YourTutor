"""One spoken turn with the tutor model: the chat's gate, safety screen and key, a stricter reply.

The learner's words are screened exactly as in the chat (consent, distress, blocked topics, the
model key). What differs is the instruction (the screen and the JSON contract, see converse.py)
and the reply, which `parse_turn` checks before it leaves: invented actions and long sentences
are dropped.
"""

from __future__ import annotations

import re
from pathlib import Path
from typing import Any

from app.config import settings
from app.conversation.voice import Register
from app.explain.converse import ScreenContext, parse_turn, turn_rule
from app.explain.service import Gate, unavailable
from app.explain.service_chat import (
    ANSWER_LANE_SCOPE,
    _chat_complete,
    prepare_chat,
    provider_reason,
)
from app.explain.text_numbers import numbers_of
from app.llm.provider import ProviderError

PROMPT_FILE = Path(__file__).parent / "prompts" / "converse.v1.md"

# Offered after an explanation when the model gave no choices of its own, so the learner can always
# say what is unclear. Authored English only: other languages get the model's own choices, never a
# machine translation of these.
FOLLOW_UP_CHOICES = ["Say it more simply", "Show me a picture", "I'm lost"]


def ensure_followup(turn: dict[str, Any], language: str) -> dict[str, Any]:
    """After an explanation the learner is asked what is unclear: add default choices if none."""
    if language != "en" or turn.get("intent") not in ("explain", "part", "followup"):
        return turn
    if any(a.get("t") == "ask_back" for a in turn["actions"]):
        return turn
    return {
        **turn,
        "actions": [*turn["actions"][:2], {"t": "ask_back", "options": list(FOLLOW_UP_CHOICES)}],
    }


_ASKS_TO_DRAW = re.compile(
    r"\b(draw|sketch|diagram|illustrat\w*|picture|visuali[sz]e|paint|show me|whiteboard)\b"
    r"|बनाओ|बनाइए|चित्र|दिखाओ|दिखाइए",
    re.IGNORECASE,
)
_SAYS_YES = re.compile(
    r"^\W*(yes|yeah|yep|yup|ok|okay|sure|please|go ahead|do it|sounds good|हाँ|हां|ठीक)\b",
    re.IGNORECASE,
)
_OFFERED_TO_DRAW = re.compile(
    r"\b(draw|sketch|picture|diagram|show you|illustrat\w*)\b|बना|चित्र|दिखा",
    re.IGNORECASE,
)


def draw_asked(question: str, history: list[dict[str, Any]]) -> bool:
    """Whether the learner asked for a drawing, or said yes to Brownie's offer of one.

    A drawing costs a model call and replaces what is on the stage, so it is never started on the
    model's own initiative: the words must be the learner's (or a short yes after an offer).
    """
    if _ASKS_TO_DRAW.search(question):
        return True
    if len(question.split()) <= 8 and _SAYS_YES.search(question):
        last = next((m["content"] for m in reversed(history) if m.get("role") == "assistant"), "")
        return bool(_OFFERED_TO_DRAW.search(str(last)))
    return False


def build_converse(
    question: str,
    language: str,
    history: list[dict[str, Any]],
    gate: Gate,
    screen: ScreenContext,
    register: Register | None = None,
) -> dict[str, Any]:
    """Screen the message, ask the model for a turn, return the checked turn or an unavailable one.

    The scope is Class 9 to 12 maths and science, the same as the answer lane (ADR 0006). The
    safety screen still refuses what is harmful, sexual or hateful, and a distress message gets the
    distress reply before any model call.
    """
    # Drawing is possible only when the page can do it AND the server has model-drawn scenes on.
    screen = screen.model_copy(
        update={"can_draw": screen.can_draw and settings.explain_scene_enabled}
    )
    prepared = prepare_chat(
        question,
        language,
        history,
        gate,
        restricted=True,
        register=register,
        extra_rule=turn_rule(screen, language),
        prompt_file=PROMPT_FILE,
        scope_text=ANSWER_LANE_SCOPE,
    )
    if isinstance(prepared, dict):
        return prepared  # off, empty, refused, distress, no consent or no key
    try:
        text = _chat_complete(
            prepared.system,
            prepared.history,
            prepared.user_message,
            prepared.model,
            prepared.api_key,
        )
    except ProviderError as exc:
        return unavailable(provider_reason(exc))
    said = [str(t.get("content", "")) for t in history if t.get("role") == "user"]
    allowed = numbers_of(question, *said, screen.model_dump_json())
    turn = parse_turn(text, screen, allowed)
    if turn is None:
        return unavailable("checks")
    if not draw_asked(question, history):
        turn["actions"] = [a for a in turn["actions"] if a["t"] != "draw"]
    turn["language"] = prepared.language
    return ensure_followup(turn, prepared.language)
