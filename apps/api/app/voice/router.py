"""POST /voice/speak: one sentence to audio. Needs a signed-in or guest actor.

Never logs the text or the key.
"""

from __future__ import annotations

import time
from functools import lru_cache
from pathlib import Path
from typing import Annotated, Literal

from fastapi import APIRouter, Header, HTTPException, Response
from pydantic import BaseModel, ConfigDict, Field

from app.auth.actor import Actor
from app.auth.authz import FORBIDDEN
from app.auth.consent import has_scope, is_guest
from app.auth.deps import ActorDep, DbSession, OptionalActorDep
from app.config import settings
from app.voice.debuglog import DebugLog
from app.voice.service import MAX_CHARS, SpendLedger, VoiceService, VoiceUnavailable

router = APIRouter(prefix="/voice", tags=["voice"])


class SpeakIn(BaseModel):
    model_config = ConfigDict(extra="forbid")
    text: str = Field(min_length=1, max_length=MAX_CHARS)
    lang: str = Field(default="en", min_length=2, max_length=8)
    voice: Literal["male", "female"] | None = None  # the learner's choice; none = the default voice


@lru_cache(maxsize=1)
def _service() -> VoiceService:
    base = Path(settings.voice_data_dir).expanduser()
    return VoiceService(
        api_key=settings.sarvam_api_key,
        monthly_budget_inr=settings.voice_monthly_budget_inr,
        inr_per_10k_chars=settings.voice_inr_per_10k_chars,
        model=settings.voice_model,
        speaker=settings.voice_speaker,
        speaker_female=settings.voice_speaker_female,
        temperature=settings.voice_temperature,
        ledger=SpendLedger(base / "budget.json"),
        cache_dir=base / "cache",
    )


def voice_allowed(db: DbSession, actor: Actor, notice_accepted: bool) -> bool:
    """Anyone who has seen and accepted the on-device voice notice may use it, guest or not.

    A signed-in learner also needs the tutoring consent on record, which for a minor is the
    guardian's. A guest has no consent record (and may be anyone), so the notice, which says the
    sentence goes to a speech service and asks a minor to have a guardian's OK, is what they accept.
    The notice is self-declared on the device, so it is a lighter gate than the guardian consent.
    An admin may test without it.
    """
    if actor.is_admin:
        return True
    if not notice_accepted or not actor.is_student or actor.student_id is None:
        return False
    if is_guest(db, actor.student_id):
        return True
    return has_scope(db, actor.student_id, "tutoring")


def get_service() -> VoiceService:
    return _service()


@lru_cache(maxsize=1)
def _debug_log() -> DebugLog:
    """Only when VOICE_DEBUG is on and this is not production: a file next to the spend file."""
    if not settings.voice_debug or settings.app_env.strip().lower() == "production":
        return DebugLog(None)
    return DebugLog(Path(settings.voice_data_dir).expanduser() / "debug.log")


def get_debug_log() -> DebugLog:
    return _debug_log()


class DebugEvent(BaseModel):
    model_config = ConfigDict(extra="forbid")
    t: int = 0  # the page's clock in milliseconds, for ordering
    kind: str = Field(min_length=1, max_length=40)
    detail: str = Field(default="", max_length=300)


class DebugIn(BaseModel):
    model_config = ConfigDict(extra="forbid")
    events: list[DebugEvent] = Field(max_length=50)
    agent: str = Field(default="", max_length=120)


@router.post("/debug")
def voice_debug(body: DebugIn, actor: OptionalActorDep) -> Response:
    """The page reports what its voice did (played, refused, failed). 404 when the log is off.

    No session is needed: a page with no session is one of the things this log is for. It is
    only ever on in development, and holds event names, never text.
    """
    log = get_debug_log()
    if not log.enabled:
        return Response(status_code=404)
    for e in body.events:
        log.write("page", e.kind, f"{e.detail} [t={e.t}]", body.agent)
    return Response(status_code=204)


@router.post("/speak")
def speak(
    body: SpeakIn,
    actor: ActorDep,
    db: DbSession,
    x_voice_notice: Annotated[str | None, Header()] = None,
) -> Response:
    if not voice_allowed(db, actor, x_voice_notice == "1"):
        raise FORBIDDEN
    started = time.monotonic()
    log = get_debug_log()
    try:
        audio = get_service().speak(body.text, body.lang, body.voice)
    except VoiceUnavailable as exc:
        # 204: nothing to play. The page stays silent. The reason is a word, never the text.
        log.write(
            "server", "speak", f"204 reason={exc.reason} chars={len(body.text)} lang={body.lang}"
        )
        return Response(status_code=204, headers={"x-voice-reason": exc.reason})
    elapsed_ms = round((time.monotonic() - started) * 1000)
    log.write(
        "server",
        "speak",
        f"200 bytes={len(audio)} chars={len(body.text)} ms={elapsed_ms}",
    )
    if not audio:
        raise HTTPException(status_code=502, detail="empty audio")
    return Response(
        content=audio, media_type="audio/wav", headers={"cache-control": "private, max-age=86400"}
    )
