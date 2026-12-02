"""One spoken turn with the tutor model: the chat's gate, safety screen and key, a stricter reply.

The learner's words are screened exactly as in the chat (consent, distress, blocked topics, the
model key). What differs is the instruction (the screen and the JSON contract, see converse.py)
and the reply, which `parse_turn` checks before it leaves: invented actions and long sentences
are dropped.
"""

from __future__ import annotations

from typing import Any

from app.conversation.voice import Register
from app.explain.converse import ScreenContext, parse_turn, turn_rule
from app.explain.service import Gate, unavailable
from app.explain.service_chat import _chat_complete, prepare_chat
from app.llm.provider import ProviderError


def build_converse(
    question: str,
    language: str,
    history: list[dict[str, Any]],
    gate: Gate,
    screen: ScreenContext,
    register: Register | None = None,
) -> dict[str, Any]:
    """Screen the message, ask the model for a turn, return the checked turn or an unavailable one.

    The scope is open: any topic a curious learner might ask about. The safety screen still
    refuses what is harmful, sexual or hateful, and a distress message gets the distress reply
    before any model call.
    """
    prepared = prepare_chat(
        question,
        language,
        history,
        gate,
        restricted=False,
        register=register,
        extra_rule=turn_rule(screen, language),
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
    except ProviderError:
        return unavailable("provider_error")
    turn = parse_turn(text, screen)
    if turn is None:
        return unavailable("checks")
    turn["language"] = prepared.language
    return turn
