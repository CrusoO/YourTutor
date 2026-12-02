"""POST /voice/speak: one sentence to audio. Needs a signed-in or guest actor.

Never logs the text or the key.
"""

from __future__ import annotations

from functools import lru_cache
from pathlib import Path
from typing import Annotated

from fastapi import APIRouter, Header, HTTPException, Response
from pydantic import BaseModel, ConfigDict, Field

from app.auth.actor import Actor
from app.auth.authz import FORBIDDEN
from app.auth.consent import has_scope, is_guest
from app.auth.deps import ActorDep, DbSession
from app.config import settings
from app.voice.service import MAX_CHARS, SpendLedger, VoiceService, VoiceUnavailable

router = APIRouter(prefix="/voice", tags=["voice"])


class SpeakIn(BaseModel):
    model_config = ConfigDict(extra="forbid")
    text: str = Field(min_length=1, max_length=MAX_CHARS)
    lang: str = Field(default="en", min_length=2, max_length=8)


@lru_cache(maxsize=1)
def _service() -> VoiceService:
    base = Path(settings.voice_data_dir).expanduser()
    return VoiceService(
        api_key=settings.sarvam_api_key,
        monthly_budget_inr=settings.voice_monthly_budget_inr,
        inr_per_10k_chars=settings.voice_inr_per_10k_chars,
        model=settings.voice_model,
        speaker=settings.voice_speaker,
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


@router.post("/speak")
def speak(
    body: SpeakIn,
    actor: ActorDep,
    db: DbSession,
    x_voice_notice: Annotated[str | None, Header()] = None,
) -> Response:
    if not voice_allowed(db, actor, x_voice_notice == "1"):
        raise FORBIDDEN
    try:
        audio = get_service().speak(body.text, body.lang)
    except VoiceUnavailable as exc:
        # 204: nothing to play. The page stays silent. The reason is a word, never the text.
        return Response(status_code=204, headers={"x-voice-reason": exc.reason})
    if not audio:
        raise HTTPException(status_code=502, detail="empty audio")
    return Response(
        content=audio, media_type="audio/wav", headers={"cache-control": "private, max-age=86400"}
    )
