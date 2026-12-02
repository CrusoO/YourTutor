"""POST /voice/speak: one sentence to audio. Needs a signed-in or guest actor.

Never logs the text or the key.
"""

from __future__ import annotations

from functools import lru_cache
from pathlib import Path

from fastapi import APIRouter, HTTPException, Response
from pydantic import BaseModel, ConfigDict, Field

from app.auth.deps import ActorDep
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


def get_service() -> VoiceService:
    return _service()


@router.post("/speak")
def speak(body: SpeakIn, actor: ActorDep) -> Response:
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
