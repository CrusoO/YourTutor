"""The number rule for lesson blocks (ADR 0006, round 2; see `text_numbers`).

A lesson is prose the model wrote. A number in it that our code did not check is removed: the
sentence goes, and a question or option that holds one drops the whole block. What may stay: numbers
in the learner's question and numbers inside a quiz our maths verifier confirmed. Widget numbers
(ranges, formulas) are not text and are left alone.
"""

from __future__ import annotations

from typing import Any

from app.explain.text_numbers import (
    has_stray,
    numbers_of,
    scrub_lines,
    scrub_text,
    strings_with_stray,
)

# Widget fields that only our code or a formula fills: numbers there are not text. Every other
# string in a widget (labels, units, names, items, picture words) is scanned.
_WIDGET_CODE = frozenset(
    {"kind", "widget_kind", "variable", "var", "formula", "color", "correct_order", "id"}
)


def allowed_numbers(question: str, *block_lists: list[dict[str, Any]]) -> set[str]:
    """The question's numbers plus, for every quiz the maths verifier confirmed, the quiz's own
    question and its CORRECT option. A wrong option's number is the model's: not allowed."""
    allowed = numbers_of(question)
    for blocks in block_lists:
        for block in blocks:
            if block.get("verified") is True:
                allowed |= numbers_of(str(block.get("question") or block.get("prompt") or ""))
                options = block.get("options") or []
                correct = block.get("correct")
                if isinstance(correct, int) and 0 <= correct < len(options):
                    allowed |= numbers_of(str(options[correct]))
    return allowed


def _text(block: dict[str, Any], key: str, allowed: set[str]) -> bool:
    """Scrub one text field in place. False when the field is now empty (and was not before)."""
    before = block.get(key)
    if not isinstance(before, str) or not before:
        return True
    block[key] = scrub_text(before, allowed)
    return bool(block[key])


def _scrub_one(block: dict[str, Any], allowed: set[str]) -> dict[str, Any] | None:
    kind = block.get("kind")
    out = {k: (list(v) if isinstance(v, list) else v) for k, v in block.items()}
    if kind == "hook":
        if not (_text(out, "text", allowed) and _text(out, "question", allowed)):
            return None
    elif kind in ("predict", "check"):
        asked = "prompt" if kind == "predict" else "question"
        if not _text(out, asked, allowed):
            return None
        if any(has_stray(str(o), allowed) for o in out.get("options") or []):
            return None
        _text(out, "reveal_after", allowed)
        for key in ("feedback_per_option", "hint_ladder"):
            if isinstance(out.get(key), list):
                out[key] = [scrub_text(str(s), allowed) for s in out[key]]
    elif kind == "explain":
        if not _text(out, "text", allowed):
            return None
        if not _text(out, "analogy", allowed):
            del out["analogy"]
    elif kind == "transfer":
        if not (_text(out, "scenario", allowed) and _text(out, "question", allowed)):
            return None
        _text(out, "model_answer", allowed)
    elif kind == "recap":
        bullets = scrub_lines(out.get("three_bullets") or [], allowed)
        if len(bullets) < 2:
            return None
        out["three_bullets"] = bullets
        _text(out, "spaced_review_question", allowed)
    elif kind == "widget":
        _text(out, "what_to_notice", allowed)
        spec = out.get("spec")
        if isinstance(spec, dict):
            spec = dict(spec)
            for key in ("description_a", "description_b"):
                _text(spec, key, allowed)
            if isinstance(spec.get("steps"), list):
                spec["steps"] = [
                    {**s, "description": scrub_text(str(s.get("description") or ""), allowed)}
                    for s in spec["steps"]
                ]
            out["spec"] = spec
        # A label, unit, name, item or picture word with a number nobody checked: the widget goes.
        if strings_with_stray(
            {"spec": out.get("spec"), "controls": out.get("controls")}, allowed, skip=_WIDGET_CODE
        ):
            return None
    return out


def scrub_blocks(blocks: list[dict[str, Any]], allowed: set[str]) -> list[dict[str, Any]]:
    """The blocks with unchecked numbers taken out (see the module note)."""
    kept = (_scrub_one(b, allowed) for b in blocks)
    return [b for b in kept if b is not None]
