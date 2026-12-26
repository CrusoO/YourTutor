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


@dataclass
class Recorder:
    """What one recorded request collected: its calls, and whether a daily cap stopped it."""

    notes: list[CallNote] = field(default_factory=list)
    charger: Callable[[], bool] | None = None
    spent: bool = False


_active: ContextVar[Recorder | None] = ContextVar("explain_usage_recorder", default=None)


def note(model: str, tokens_in: int, tokens_out: int, stop_reason: str) -> None:
    """Remember one finished model call for the request being served, if one is recording."""
    rec = _active.get()
    if rec is not None:
        rec.notes.append(CallNote(model, tokens_in, tokens_out, stop_reason))


def charge() -> None:
    """Count one model call against the daily caps, just before it is made.

    Raises ProviderError("daily_limit") when a cap is spent, so no call is made; the route then
    answers "busy". Does nothing when no route is recording.
    """
    rec = _active.get()
    if rec is not None and rec.charger is not None and not rec.charger():
        rec.spent = True
        raise ProviderError("daily_limit")


@contextmanager
def recording(
    db: Session,
    route: str,
    language: str,
    prompt_version: str = "",
    charger: Callable[[], bool] | None = None,
) -> Iterator[Recorder]:
    """Collect the model calls made inside the block and write one row for each."""
    rec = Recorder(charger=charger)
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
                    prompt_version=prompt_version,
                    model=item.model,
                    band_id=ROW_BAND,
                    language=language,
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
