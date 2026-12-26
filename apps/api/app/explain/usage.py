"""Token counts for explain calls: one `llm_calls` row per model call, with no text.

The service layer calls `charge` just before each model call and `note` after each reply. A route
wraps its work in `recording`, which collects the notes for that request and writes the rows when
the request ends. `charge` is how the daily caps count real model calls only (ADR 0006): a request
refused before any model call (no consent, off, unsafe words, a saved answer) is never charged.
Outside a route (a direct service call in a test) `note` and `charge` do nothing.

A row holds the route name, the model, the tokens and how the reply ended; never the question or
the reply (ADR 0006: the cost must be measurable without keeping what a learner typed).
"""

from __future__ import annotations

import uuid
from collections.abc import Callable, Iterator
from contextlib import contextmanager
from contextvars import ContextVar
from dataclasses import dataclass, field
from datetime import UTC, datetime

from sqlalchemy.orm import Session

from app.db.models import LlmCallRow
from app.llm.provider import ProviderError

ROW_BAND = "explain"  # these calls have no grade band of their own
_CLEAN_STOPS = {"end_turn", "stop_sequence", "tool_use", ""}


@dataclass(frozen=True)
class CallNote:
    model: str
    tokens_in: int
    tokens_out: int
    stop_reason: str
    version: str = ""  # a prompt version of its own, when it is not the route's


@dataclass
class Recorder:
    """What one recorded request collected: its calls, and whether a daily cap stopped it."""

    notes: list[CallNote] = field(default_factory=list)
    charger: Callable[[], bool] | None = None
    app_charger: Callable[[], bool] | None = None
    spent: bool = False


_active: ContextVar[Recorder | None] = ContextVar("explain_usage_recorder", default=None)


def note(model: str, tokens_in: int, tokens_out: int, stop_reason: str, version: str = "") -> None:
    """Remember one finished model call for the request being served, if one is recording."""
    rec = _active.get()
    if rec is not None:
        rec.notes.append(CallNote(model, tokens_in, tokens_out, stop_reason, version))


def charge() -> None:
    """Count one model call against the daily caps, just before it is made.

    Raises ProviderError("daily_limit") when a cap is spent, so no call is made; the route then
    answers "busy". Does nothing when no route is recording.
    """
    rec = _active.get()
    if rec is not None and rec.charger is not None and not rec.charger():
        rec.spent = True
        raise ProviderError("daily_limit")


def charge_app_only() -> bool:
    """Count one checking call against the app's daily cap, not the learner's: the learner asked one
    question. False when the cap is spent: make no call. Unlike `charge` it does not make the route
    answer "busy", because the learner still gets what the first call set up."""
    rec = _active.get()
    return rec is None or rec.app_charger is None or rec.app_charger()


KNOWN_LANGUAGES = ("en", "hi")


def row_language(language: str) -> str:
    """The language code kept in a `llm_calls` row: one of ours, else "en". The field arrives from
    the request, so raw text from it is never stored."""
    code = language.strip().lower() if isinstance(language, str) else ""
    return code if code in KNOWN_LANGUAGES else "en"


@contextmanager
def recording(
    db: Session,
    route: str,
    language: str,
    prompt_version: str = "",
    charger: Callable[[], bool] | None = None,
    app_charger: Callable[[], bool] | None = None,
) -> Iterator[Recorder]:
    """Collect the model calls made inside the block and write one row for each."""
    rec = Recorder(charger=charger, app_charger=app_charger)
    sink = rec.notes
    token = _active.set(rec)
    try:
        yield rec
    finally:
        _active.reset(token)
        for item in sink:
            clean = item.stop_reason in _CLEAN_STOPS
            db.add(
                LlmCallRow(
                    id=uuid.uuid4(),
                    created_at=datetime.now(UTC),
                    session_id=None,
                    purpose=route,
                    prompt_version=item.version or prompt_version,
                    model=item.model,
                    band_id=ROW_BAND,
                    language=row_language(language),
                    outcome="llm" if clean else "fallback",
                    skip_reason=None,
                    attempts=1,
                    failure_codes=[] if clean else [item.stop_reason],
                    latency_ms=0,
                    tokens_in=item.tokens_in,
                    tokens_out=item.tokens_out,
                    sampled=False,
                    output_text=None,
                    review_status=None,
                )
            )
