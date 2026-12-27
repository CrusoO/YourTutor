"""The number rule for every model-written text on screen (ADR 0006, round 2).

The answer lane builds its text from a spec and checks every number (`answer_check`). The other
routes (lesson, group lesson, chat, converse, scene, story, the written explanation) show prose the
model wrote. With no "AI" mark and no "not checked" tag on any of them, the same rule applies: a
number in model text that our code did not compute is removed, never shown.

What counts as allowed: a number the learner typed (the question and their earlier messages), a
number on the screen the learner is looking at, and a number inside a quiz our maths verifier
read. Everything else goes: the sentence is dropped (text), the item is dropped (a quiz option or
a scene field), or the model is told to write it in words (a scene, which is retried).

Prose is scanned for digits (also vulgar fractions, signs and digits glued to letters) and for
spelled numbers from eleven up. The words zero to ten are not scanned here: they are in every
other sentence ("one idea", "two kinds"). The answer lane, where the answer is the number, does
scan them. Hindi and Nepali number words are not scanned yet (they need a reviewed word list).
"""

from __future__ import annotations

import re
from collections.abc import Iterable
from typing import Any

from app.explain.answer_check import _PROSE_CLASS, _canon, _numbers_in, _sentences

_LIST_MARK = re.compile(r"^(\s*(?:[-*•]\s+|\d{1,2}[.)]\s+))")


def numbers_of(*texts: str) -> set[str]:
    """The numbers (canonical form) written in these texts, spelled small ones too: a learner who
    typed "two" may be answered with 2."""
    return {_canon(n) for text in texts for n in _numbers_in(text, small_words=True, loose=True)}


def stray_numbers(text: str, allowed: set[str]) -> list[str]:
    """The numbers in `text` that are not in `allowed`. A class or grade ("Class 10 learners") is
    not a claim (`_PROSE_CLASS`: never when a unit or a number word follows)."""
    plain = _PROSE_CLASS.sub(" ", text)
    return [n for n in _numbers_in(plain, small_words=False) if _canon(n) not in allowed]


def has_stray(text: str, allowed: set[str]) -> bool:
    return bool(stray_numbers(text, allowed))


def scrub_text(text: str, allowed: set[str]) -> str:
    """`text` without the sentences that hold a number nobody checked. Line breaks and list marks
    ("1.", "-") are kept, and a list mark is not a number."""
    out: list[str] = []
    for line in text.split("\n"):
        mark = _LIST_MARK.match(line)
        prefix = mark.group(1) if mark else ""
        body = line[len(prefix) :]
        if not body.strip():
            out.append(line)
            continue
        kept = [s for s in _sentences(body) if not has_stray(s, allowed)]
        if kept:
            out.append(prefix + " ".join(kept))
    return "\n".join(out).strip()


def scrub_lines(lines: Iterable[str], allowed: set[str]) -> list[str]:
    """Each line scrubbed; lines with nothing left are dropped."""
    cleaned = (scrub_text(line, allowed) for line in lines)
    return [line for line in cleaned if line]


_CODE_KEYS = frozenset({"id", "kind", "concept", "provenance", "reveals", "acts", "t", "type"})


def strings_with_stray(
    value: Any, allowed: set[str], path: str = "", skip: frozenset[str] = _CODE_KEYS
) -> list[str]:
    """The paths of the strings inside a nested value that hold a stray number. Every string field
    is scanned except the keys in `skip`: ids and markers that only our code fills."""
    found: list[str] = []
    if isinstance(value, str):
        return [path] if has_stray(value, allowed) else []
    if isinstance(value, dict):
        for key, inner in value.items():
            if key not in skip:
                found += strings_with_stray(
                    inner, allowed, f"{path}.{key}" if path else str(key), skip
                )
    elif isinstance(value, list):
        for i, inner in enumerate(value):
            found += strings_with_stray(inner, allowed, f"{path}[{i}]", skip)
    return found


def text_fields_with_stray(
    value: Any, allowed: set[str], keys: frozenset[str], path: str = ""
) -> list[str]:
    """Like `strings_with_stray`, but only the strings under the named keys (text a learner reads),
    at any depth. For shapes whose other strings are coordinates or expressions."""
    found: list[str] = []
    if isinstance(value, dict):
        for key, inner in value.items():
            here = f"{path}.{key}" if path else str(key)
            if isinstance(inner, str):
                if key in keys and has_stray(inner, allowed):
                    found.append(here)
            else:
                found += text_fields_with_stray(inner, allowed, keys, here)
    elif isinstance(value, list):
        for i, inner in enumerate(value):
            found += text_fields_with_stray(inner, allowed, keys, f"{path}[{i}]")
    return found
