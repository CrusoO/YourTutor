"""The shared scene cache: the first learner to ask pays for the model call, the rest get the
saved, re-checked scene for free.

Key: the question reduced to its topic words (pure, deterministic), plus the locale, the scope and
the prompt version. Nothing about who asked is in the key or the row. The row holds only the
validated scene JSON and metadata. Every read re-runs the scene checks, so an entry that no longer
passes today's limits is deleted, not served.

EXTENSION POINT: a near-miss lookup (semantic or embedding search over `key_text`, so "why is the
sky blue" and "reason for blue sky" share an entry) would go in `SceneStore.get`, after the exact
lookup misses. It is deliberately not built yet.
"""

from __future__ import annotations

import copy
import hashlib
import re
import unicodedata
from collections.abc import Callable
from datetime import timedelta
from typing import Any

from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.auth.security import as_utc, now_utc
from app.db.models import SceneCacheRow

_SPACE = re.compile(r"\s+")
# Said before the topic: stripped from the front, repeatedly.
_LEADING = re.compile(
    r"^(?:please|plz|pls|kindly|hey|hi|hello|can you|could you|would you|will you|can u|"
    r"i want you to|i would like you to|i want to know|tell me|show me|draw me|draw|explain|"
    r"describe|about)\b\s*"
)
_TRAILING = re.compile(r"\s*\b(?:please|plz|pls|thanks|thank you)$")
_HOW_WORKS = re.compile(r"^how (?:does|do|did|is|are) (?:the |a |an )?(.+?) works?$")


def normalise_question(text: str) -> str:
    """Lower-case, no punctuation, one space between words, polite and command filler removed.
    "Can you please explain how does a rainbow work?" and "rainbow" give the same text."""
    folded = unicodedata.normalize("NFKC", text).casefold()
    words = "".join(" " if unicodedata.category(c)[0] in "PC" else c for c in folded)
    out = _SPACE.sub(" ", words).strip()
    for _ in range(8):
        stripped = _TRAILING.sub("", _LEADING.sub("", out)).strip()
        if stripped == out:
            break
        out = stripped
    match = _HOW_WORKS.match(out)
    if match:
        out = match.group(1)
    return out


def key_text(question: str, locale: str, version: str, restricted: bool) -> str:
    """The readable key. No learner identity is ever an input."""
    topic = normalise_question(question) or _SPACE.sub(" ", question).strip().casefold()
    scope = "syllabus" if restricted else "open"
    return "|".join([version, locale, scope, topic])[:600]


def key_hash(text: str) -> str:
    return hashlib.sha256(text.encode("utf-8")).hexdigest()


Validator = Callable[[dict[str, Any]], bool]


class SceneStore:
    """Reads and writes `scene_cache` through one database session."""

    def __init__(self, db: Session, days: int, check: Validator) -> None:
        self.db = db
        self.days = days
        self.check = check

    def get(self, text: str) -> dict[str, Any] | None:
        row = self.db.get(SceneCacheRow, key_hash(text))
        if row is None:
            return None
        too_old = now_utc() - as_utc(row.created_at) > timedelta(days=self.days)
        scene = row.scene_json
        if too_old or not isinstance(scene, dict) or not self.check(scene):
            self.db.delete(row)
            self.db.commit()
            return None
        row.hit_count += 1
        row.last_hit_at = now_utc()
        self.db.commit()
        return copy.deepcopy(scene)

    def put(
        self, text: str, scene: dict[str, Any], *, locale: str, version: str, model: str
    ) -> None:
        self.db.add(
            SceneCacheRow(
                key_hash=key_hash(text),
                key_text=text,
                locale=locale,
                prompt_version=version,
                model_id=model[:120],
                provenance="model",
                scene_json=copy.deepcopy(scene),
                hit_count=0,
                created_at=now_utc(),
            )
        )
        try:
            self.db.commit()
        except IntegrityError:  # another learner saved the same topic a moment ago
            self.db.rollback()
