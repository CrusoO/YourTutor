"""Tutor chat: a student asks follow-up questions; the tutor replies with Socratic guidance.

Stateless on the server — the client sends the full message history each time.
History is trimmed to MAX_HISTORY_TURNS (most recent) before the call.
The same gate, safety screen and model selection as /explain apply.
"""

from __future__ import annotations

from collections.abc import Generator
from dataclasses import dataclass, replace
from pathlib import Path
from typing import Any

from app.ask.config import load_safety, message
from app.ask.guard import clean_question, screen
from app.config import ANTHROPIC_PREFIX, key_for_model, settings
from app.conversation.voice import Register, trim_to_words
from app.explain import usage
from app.explain.service import REQUEST_TIMEOUT_S, Gate, off_reply, unavailable
from app.explain.text_numbers import numbers_of, scrub_text
from app.llm import anthropic_client
from app.llm.prompt import strip_student_tags, student_block
from app.llm.provider import ProviderError, claude_model_name
from app.safety import detection_from_verdict, distress_reply

PROMPT_FILE = Path(__file__).parent / "prompts" / "tutor.v2.md"
PROMPT_VERSION = "tutor/v2"
MAX_TOKENS = 600
MAX_QUESTION_CHARS = 500
MAX_REPLY_CHARS = 1000
MAX_HISTORY_TURNS = 8  # keep at most the last 4 full exchanges (8 messages)
LANGUAGES = ("en", "hi")

OPEN_SCOPE = (
    "Help students learn about any topic a curious learner might want to understand. "
    "Refuse only messages that are harmful, sexual, hateful, ask for personal advice or "
    "help with a crime: for those say exactly one sentence: 'I can only help with learning topics.'"
)
# The scope of the live conversation and the answer lane (ADR 0006): the same for every learner.
ANSWER_LANE_SCOPE = (
    "Help only with questions about Class 9 to 12 maths, physics, chemistry and biology, and the "
    "ideas they are built on. If a message is not about that, say exactly one sentence: "
    "'I can only help with school maths and science.'"
)
SYLLABUS_SCOPE = (
    "Help students understand topics from a school syllabus (classes 6 to 12) and the ideas "
    "they are built on. If a message is not about that, say exactly one sentence: "
    "'I can only help with school subjects.'"
)


def _register_rule(register: Register | None) -> str:
    """The tone and length asked of the model, from the learner's grade band."""
    if register is None:
        return "Keep every reply short: a few sentences at most."
    tone = f"Tone for this learner: {register.style} " if register.style else ""
    return f"{tone}Keep every reply to {register.max_words} words or fewer."


def _build_system(
    restricted: bool,
    register: Register | None = None,
    extra_rule: str | None = None,
    prompt_file: Path | None = None,
    scope_text: str | None = None,
) -> str:
    scope = scope_text or (SYLLABUS_SCOPE if restricted else OPEN_SCOPE)
    text = (prompt_file or PROMPT_FILE).read_text(encoding="utf-8").strip()
    text = text.replace("{scope_rule}", scope).replace("{register_rule}", _register_rule(register))
    return f"{text}\n\n{extra_rule}" if extra_rule else text


def _trim_history(history: list[dict[str, Any]]) -> list[dict[str, Any]]:
    """Keep only the last MAX_HISTORY_TURNS messages, preserving role alternation."""
    valid = [
        m
        for m in history
        if isinstance(m, dict)
        and m.get("role") in ("user", "assistant")
        and isinstance(m.get("content"), str)
    ]
    return valid[-MAX_HISTORY_TURNS:]


def _turns(history: list[dict[str, Any]], user_message: str) -> list[dict[str, str]]:
    """The conversation so far plus the new question, each message cut to the length limit."""
    # an earlier turn of the learner's is as much theirs as the new message: no tag of ours in it
    turns = [
        {
            "role": m["role"],
            "content": strip_student_tags(str(m["content"]))[:MAX_REPLY_CHARS]
            if m["role"] == "user"
            else str(m["content"])[:MAX_REPLY_CHARS],
        }
        for m in history
    ]
    turns.append({"role": "user", "content": user_message})
    return turns


def can_stream(model: str) -> bool:
    """True when the model name is one this module can stream (Claude: "anthropic/<model>")."""
    return model.startswith(ANTHROPIC_PREFIX) and len(model) > len(ANTHROPIC_PREFIX)


def _chat_stream(
    system: str,
    history: list[dict[str, Any]],
    user_message: str,
    model: str,
    api_key: str,
) -> Generator[str, None, None]:
    """One streamed call: yields the reply's text as it arrives. Raises ProviderError.

    There is no retry once text may have been shown; the caller decides what to do on failure.
    The caller closes the generator to stop reading (that closes the connection).
    """
    yield from anthropic_client.stream_text(
        system,
        _turns(history, user_message),
        claude_model_name(model),
        api_key,
        max_tokens=MAX_TOKENS,
        timeout_s=REQUEST_TIMEOUT_S,
    )


def _chat_complete(
    system: str,
    history: list[dict[str, Any]],
    user_message: str,
    model: str,
    api_key: str,
) -> str:
    """One multi-turn call to Claude. Returns the assistant's text or raises ProviderError.

    Thinking is off (a short reply needs none, and thinking would use up the small token limit).
    A refused or cut-off reply raises ProviderError("refusal") or ProviderError("max_tokens"):
    half an answer is never returned as if it were whole."""
    usage.charge()
    reply = anthropic_client.complete(
        system,
        _turns(history, user_message),
        claude_model_name(model),
        api_key,
        max_tokens=MAX_TOKENS,
        timeout_s=REQUEST_TIMEOUT_S,
        thinking_off=True,
    )
    usage.note(model, reply.tokens_in, reply.tokens_out, reply.stop_reason)
    if reply.stop_reason in ("refusal", "max_tokens"):
        raise ProviderError(reply.stop_reason)
    return reply.text


@dataclass(frozen=True)
class ChatCall:
    """Everything needed to ask the model, once the student's message has passed every check."""

    system: str
    history: list[dict[str, Any]]
    user_message: str
    model: str
    api_key: str
    language: str
    register: Register | None = None
    known: str = ""  # authored text whose numbers the reply may repeat (the item on screen)

    def allowed_numbers(self) -> set[str]:
        """The numbers the reply may repeat: the ones the learner typed (this message and their
        earlier ones). A number only the model said before is not allowed (ADR 0006)."""
        said = [str(t.get("content", "")) for t in self.history if t.get("role") == "user"]
        return numbers_of(self.user_message, self.known, *said)

    def with_rule(self, rule: str | None) -> ChatCall:
        """The same call with one more instruction added to the system prompt."""
        return self if not rule else replace(self, system=f"{self.system}\n\n{rule}")


def prepare_chat(
    question: str,
    language: str,
    history: list[dict[str, Any]],
    gate: Gate,
    model: str | None = None,
    restricted: bool = False,
    register: Register | None = None,
    extra_rule: str | None = None,
    prompt_file: Path | None = None,
    scope_text: str | None = None,
) -> ChatCall | dict[str, Any]:
    """Screen the student's message. Returns the reply to give at once (off, empty, refused,
    distress, no consent, no key) or the `ChatCall` to send to the model. No model is called."""
    language = language if language in LANGUAGES else "en"

    if not gate.enabled:
        return off_reply(question, language)

    cleaned = clean_question(question, MAX_QUESTION_CHARS)
    if cleaned.empty:
        return {"kind": "empty"}
    if cleaned.too_long:
        return {"kind": "refused", "reason": "too_long", "message": message("too_long", language)}

    verdict = screen(cleaned.text, load_safety(language))
    if verdict.kind == "distress":
        return distress_reply(detection_from_verdict(verdict), language)
    if verdict.kind != "ok":
        return {"kind": "refused", "reason": verdict.kind, "message": message("refused", language)}

    if not gate.allowed:
        return unavailable("consent")

    chosen = model or settings.llm_model_strong
    api_key = key_for_model(chosen) if chosen else ""
    if not chosen or not api_key:
        return unavailable("no_key")

    lang_note = "Reply in Hindi (Devanagari script). " if language == "hi" else ""
    user_msg = student_block(cleaned.text) + (f"\n\n{lang_note}" if lang_note else "")
    return ChatCall(
        system=_build_system(restricted, register, extra_rule, prompt_file, scope_text),
        history=_trim_history(history),
        user_message=user_msg,
        model=chosen,
        api_key=api_key,
        language=language,
        register=register,
    )


def provider_reason(exc: ProviderError) -> str:
    """Why a call gave no reply: "refusal", "incomplete" (cut off at the token limit) or the
    general "provider_error"."""
    code = str(exc)
    return {"refusal": "refusal", "max_tokens": "incomplete"}.get(code, "provider_error")


def finish_text(text: str, register: Register | None) -> str:
    """The reply as the student sees it: the band's word limit, cut at a sentence end, then a
    hard character cap as a last guard."""
    text = text.strip()
    if register is not None:
        text = trim_to_words(text, register.max_words)
    if len(text) > MAX_REPLY_CHARS:
        text = text[:MAX_REPLY_CHARS].rsplit(" ", 1)[0] + "…"
    return text


def complete_chat(call: ChatCall) -> dict[str, Any]:
    """Ask the model once and return the finished reply (or an `unavailable` result)."""
    try:
        text = _chat_complete(
            call.system, call.history, call.user_message, call.model, call.api_key
        )
    except ProviderError as exc:
        return unavailable(provider_reason(exc))
    text = finish_text(scrub_text(text, call.allowed_numbers()), call.register)
    if not text:
        return unavailable("checks")
    return {"kind": "reply", "text": text, "language": call.language}


def build_chat(
    question: str,
    language: str,
    history: list[dict[str, Any]],
    gate: Gate,
    model: str | None = None,
    restricted: bool = False,
    register: Register | None = None,
    extra_rule: str | None = None,
    known: str = "",
) -> dict[str, Any]:
    """Main entry: screen the student's message, call the tutor model, return the reply.

    `register` (from the learner's grade band) sets the tone asked of the model and the word limit
    the reply is cut to; without it the reply is only capped at MAX_REPLY_CHARS. `extra_rule` is one
    more instruction added to the system prompt (the answer guard uses it).
    """
    prepared = prepare_chat(
        question, language, history, gate, model, restricted, register, extra_rule
    )
    if isinstance(prepared, dict):
        return prepared
    return complete_chat(replace(prepared, known=known))
