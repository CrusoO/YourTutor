"""POST /explain/answer: one model call that returns an AnswerSpec for a Class 9-12 maths or science
question the device could not answer itself (ADR 0006).

The AI chooses and explains; our code checks. This module screens the question (same lists as every
explain route), refuses what is outside Class 9-12 maths and science before any call, asks Claude
for an AnswerSpec in a JSON schema, and hands it to `answer_check`. Teaching style is "ask before
telling": the reply carries a `nudge` to show first, with the checked answer behind a reveal.

Privacy: the question is cleaned of emails, phone numbers and links first; the optional `level`
word and `style` go into the prompt only, and nothing here stores or logs the question, the reply,
the level or the style. No book text and no output of the book-comparison tool is ever put in a
prompt.
"""

from __future__ import annotations

import logging
from pathlib import Path
from typing import Any

from app.ask.config import load_safety, message
from app.ask.guard import clean_question, screen
from app.ask.scope import scope_of
from app.config import key_for_model, settings
from app.conversation.voice import Register
from app.explain import answer_second, usage
from app.explain.answer_calc import INTEGER_FUNCS, NAMED_COUNTS, PURE_NUMBERS
from app.explain.answer_check import CheckedAnswer, check_spec, withhold_answer
from app.explain.answer_guard import STRICT_RULE, WITHHOLD_RULE, ActiveItem, leaks
from app.explain.answer_spec import ANSWER_SCHEMA, LEVELS, STYLES, AnswerSpec, parse_answer
from app.explain.service import (
    OUT_OF_SCOPE_MESSAGE,
    REQUEST_TIMEOUT_S,
    Gate,
    unavailable,
)
from app.factory.kernel.constants import PHYSICAL
from app.llm import anthropic_client
from app.llm.prompt import strip_student_tags
from app.llm.provider import ProviderError, claude_model_name
from app.safety import detection_from_verdict, distress_reply

logger = logging.getLogger(__name__)

PROMPT_FILE = Path(__file__).parent / "prompts" / "answer.v1.md"
PROMPT_VERSION = "answer/v3"  # v3: values of one kind listed smallest to largest, named
MAX_TOKENS = 1600
RETRY_MAX_TOKENS = 2400  # one retry when the first reply was cut off
MAX_QUESTION_CHARS = 500
LANGUAGES = ("en", "hi")
MAX_ATTEMPTS = 2  # an unusable reply gets one more try

SCOPE_RULE = (
    "Answer only questions about Class 9 to 12 maths, physics, chemistry or biology, and the ideas "
    "they are built on."
)
SCOPE_LINE = {
    "en": "I help with Class 9 to 12 maths and science. Try a question from there and I will help.",
}
FACTS_RULE = (
    "No fact cards are given. Teach only what a school textbook states plainly. Do not state a "
    "date, a person's name or a constant unless it is inside a `calc` with its unit."
)
STYLE_RULES = {
    "steps": "Style the learner chose: show the working in small steps.",
    "simple": "Style the learner chose: simple words, short sentences, a familiar example.",
    "short": "Style the learner chose: keep every field as short as it can be.",
}
LEVEL_RULES = {
    "new": "The learner is new to this topic: start from the very basics and go slowly.",
    "shaky": "The learner is shaky on this topic: check the basics before adding anything new.",
    "getting_there": "The learner is getting there on this topic: build on what they know.",
    "strong": "The learner is strong on this topic: be brief and add one stretch idea.",
}


def _register_rule(register: Register | None) -> str:
    if register is None:
        return "Keep every field short."
    tone = f"Tone for this learner: {register.style} " if register.style else ""
    return f"{tone}Keep the nudge and the answer together under {register.max_words} words."


def _pure_numbers_text() -> str:
    """PURE_NUMBERS as the prompt shows it, sorted: one list, in code (never a copy in the .md)."""
    return ", ".join(sorted(PURE_NUMBERS, key=float))


def _constant_names_text() -> str:
    """The named constants of the reviewed table, as `names`."""
    return ", ".join(f"`{c.id}`" for c in PHYSICAL)


def _count_names_text() -> str:
    """The named counts, with their values and what they count."""
    return ", ".join(f"`{n}` ({v}, {meaning})" for n, (v, meaning) in NAMED_COUNTS.items())


def build_system(
    register: Register | None, language: str, style: str | None, level: str | None
) -> str:
    language_rule = (
        "Write every field in Hindi (Devanagari script)."
        if language == "hi"
        else "Write every field in simple English."
    )
    text = PROMPT_FILE.read_text(encoding="utf-8").strip()
    for key, value in {
        "{register_rule}": _register_rule(register),
        "{facts_rule}": FACTS_RULE,
        "{scope_rule}": SCOPE_RULE,
        "{style_rule}": STYLE_RULES.get(
            style or "", "No style was chosen: use a short, clear one."
        ),
        "{level_rule}": LEVEL_RULES.get(level or "", "The learner's level is not known."),
        "{language_rule}": language_rule,
        "{pure_numbers}": _pure_numbers_text(),
        "{constant_names}": _constant_names_text(),
        "{count_names}": _count_names_text(),
        "{integer_functions}": ", ".join(INTEGER_FUNCS),
    }.items():
        text = text.replace(key, value)
    return text


def scope_refusal(text: str, curriculum_id: str, language: str) -> dict[str, Any] | None:
    """A refusal when no Class 9-12 chapter of the curriculum matches any word of the question.

    The same word table the device uses (`ask/scope.py`); a question with numbers, or one that
    reads as "unknown", passes (the model's own `in_scope` flag is the second check)."""
    grades = [int(g) for g in settings.answer_scope_grades.split(",") if g.strip()]
    kinds = {scope_of(curriculum_id, g, text).kind for g in grades}
    if kinds == {"off_syllabus"}:
        return {
            "kind": "out_of_scope",
            "message": SCOPE_LINE.get(language) or OUT_OF_SCOPE_MESSAGE[language],
        }
    return None


def _call(
    system: str, user: str, model: str, api_key: str, max_tokens: int = MAX_TOKENS
) -> tuple[str, str]:
    """One model call; (text, stop_reason). Raises ProviderError (also for a spent cap)."""
    usage.charge()
    reply = anthropic_client.complete(
        system,
        [{"role": "user", "content": user}],
        claude_model_name(model),
        api_key,
        max_tokens=max_tokens,
        timeout_s=REQUEST_TIMEOUT_S,
        thinking_off=True,
        output_schema=ANSWER_SCHEMA,
    )
    usage.note(model, reply.tokens_in, reply.tokens_out, reply.stop_reason)
    return reply.text, reply.stop_reason


def _second_opinion(
    checked: CheckedAnswer, user: str, model: str, api_key: str, question: str = ""
) -> str:
    """Solve the question a second time and compare in code: "agree", or why not (a reason code).

    The call gets the learner's cleaned question only, never the first reply. Every way of not
    getting a readable, matching answer is no agreement."""
    if not usage.charge_app_only():
        return "daily_limit"
    system = answer_second.PROMPT_FILE.read_text(encoding="utf-8").strip()
    try:
        reply = anthropic_client.complete(
            system,
            [{"role": "user", "content": user}],
            claude_model_name(model),
            api_key,
            max_tokens=answer_second.MAX_TOKENS,
            timeout_s=REQUEST_TIMEOUT_S,
            thinking_off=True,
            output_schema=answer_second.SECOND_SCHEMA,
        )
    except ProviderError:
        return "provider_error"
    usage.note(
        model,
        reply.tokens_in,
        reply.tokens_out,
        reply.stop_reason,
        answer_second.PROMPT_VERSION,
    )
    if reply.stop_reason in ("refusal", "max_tokens"):
        return reply.stop_reason
    solved = answer_second.parse_second(reply.text)
    if solved is None:
        return "unreadable"
    if not solved.can_solve:
        return "cannot_solve"
    same = answer_second.agrees(
        checked.answer_values,
        solved.values,
        checked.answer_percents,
        answer=checked.answer,
        question=question,
    )
    return "agree" if same else "disagree"


def _shown_text(checked: CheckedAnswer) -> str:
    """Everything the learner could see, for the practice-item answer guard."""
    parts = [checked.nudge, checked.answer, checked.check_question or "", *checked.follow_ups]
    parts.append(checked.topic_guess or "")
    parts += [s.say + " " + (s.value or "") + " " + (s.setup or "") for s in checked.steps]
    return " ".join(parts)


GENERIC_NUDGE = {
    "en": "What do you already know about this?",
    "hi": "इसके बारे में आप पहले से क्या जानते हैं?",
}


def _result(spec: AnswerSpec, checked: CheckedAnswer, language: str) -> dict[str, Any]:
    return {
        "kind": "answer",
        "language": language,
        # the check may strip the model's nudge (a stray number, or it gave the answer away):
        # the learner is still asked first, with a line that tells nothing
        "nudge": checked.nudge or GENERIC_NUDGE.get(language, GENERIC_NUDGE["en"]),
        "answer": checked.answer,
        "steps": [{"say": s.say, "value": s.value, "setup": s.setup} for s in checked.steps],
        "check_question": checked.check_question,
        "follow_ups": checked.follow_ups[:3],
        "topic_guess": checked.topic_guess,
        "numbers_unchecked": checked.numbers_unchecked,
    }


def build_answer(
    question: str,
    language: str,
    gate: Gate,
    *,
    curriculum_id: str = "cbse",
    register: Register | None = None,
    level: str | None = None,
    style: str | None = None,
    active: ActiveItem | None = None,
    model: str | None = None,
) -> dict[str, Any]:
    """Screen the question, ask Claude for an AnswerSpec, check it, return what the learner sees."""
    language = language if language in LANGUAGES else "en"
    level = level if level in LEVELS else None
    style = style if style in STYLES else None
    if not gate.enabled:
        return unavailable("off")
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
    if settings.answer_scope_precheck:
        refusal = scope_refusal(cleaned.text, curriculum_id, language)
        if refusal is not None:
            return refusal
    chosen = model or settings.llm_model_strong
    api_key = key_for_model(chosen) if chosen else ""
    if not chosen or not api_key:
        return unavailable("no_key")

    user = f"<student_text>\n{strip_student_tags(cleaned.text)}\n</student_text>"
    withhold = active is not None and not active.may_reveal
    rules = [WITHHOLD_RULE] if withhold else []
    outcome: dict[str, Any] = unavailable("checks")
    leak_tries = 0
    attempt = 0
    limit = MAX_TOKENS
    while attempt < MAX_ATTEMPTS:
        attempt += 1
        system = build_system(register, language, style, level)
        if rules:
            system = f"{system}\n\n" + "\n\n".join(rules)
        try:
            text, stop = _call(system, user, chosen, api_key, limit)
        except ProviderError as exc:
            stop = str(exc) if str(exc) in ("refusal", "max_tokens") else ""
            if not stop:
                outcome = unavailable("provider_error")
                if str(exc) == "daily_limit":
                    return outcome
                continue
            text = ""
        if stop == "refusal":
            return unavailable("refusal")  # asking again would only repeat the refusal
        if stop == "max_tokens":
            outcome = unavailable("incomplete")
            if limit == MAX_TOKENS:
                limit = RETRY_MAX_TOKENS  # one retry with room to finish
                attempt -= 1  # this retry is not an unusable-reply retry
                continue
            return outcome
        spec = parse_answer(text)
        if spec is None:
            outcome = unavailable("checks")
            continue
        if not spec.in_scope:
            return {
                "kind": "out_of_scope",
                "message": SCOPE_LINE.get(language) or OUT_OF_SCOPE_MESSAGE[language],
            }
        checked = check_spec(spec, cleaned.text)
        if checked is None:
            outcome = unavailable("checks")
            continue
        if withhold and active is not None:
            body = _shown_text(checked)
            if leaks(body, active):
                if leak_tries == 0:
                    leak_tries += 1
                    rules = [WITHHOLD_RULE, STRICT_RULE]
                    attempt -= 1  # the retry for a leak is not an unusable-reply retry
                    continue
                return unavailable("checks")  # still giving the answer away: the kind line
        if settings.answer_second_solve and checked.answer_values:
            code = _second_opinion(checked, user, chosen, api_key, cleaned.text)
            if code != "agree":
                logger.info("answer second solve: %s", code)  # a code only: no text, no value
                checked = withhold_answer(checked, cleaned.text)  # no retry: cost stays bounded
        return _result(spec, checked, language)
    return outcome
