"""Make ONE short sentence with the real voice service and save it as a WAV file to listen to.

Run from apps/api:  PYTHONPATH=. python scripts/voice_smoke.py [en|hi] [output.wav]
Needs SARVAM_API_KEY and VOICE_MONTHLY_BUDGET_INR in apps/api/.env. Costs about one rupee or less,
counts against the monthly limit, and never prints the key.
"""

from __future__ import annotations

import sys
from pathlib import Path

from app.config import settings
from app.voice.service import SpendLedger, VoiceService, VoiceUnavailable

LINES = {
    "en": "Hello, I am Brownie. Today we will look at how light bends.",
    "hi": "नमस्ते, मैं ब्राउनी हूँ। आज हम देखेंगे कि प्रकाश कैसे मुड़ता है।",
}


def main() -> int:
    lang = sys.argv[1] if len(sys.argv) > 1 else "en"
    out = Path(sys.argv[2] if len(sys.argv) > 2 else f"voice-smoke-{lang}.wav")
    base = Path(settings.voice_data_dir).expanduser()
    svc = VoiceService(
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
    if not svc.enabled:
        print("Off: set SARVAM_API_KEY and VOICE_MONTHLY_BUDGET_INR in apps/api/.env")
        return 1
    try:
        which = sys.argv[3] if len(sys.argv) > 3 else None
        audio = svc.speak(LINES.get(lang, LINES["en"]), lang, which)
    except VoiceUnavailable as exc:
        print(f"No audio: {exc.reason}")
        return 2
    out.write_bytes(audio)
    used = f"{svc.ledger.used()} of {svc.limit_chars}"
    print(f"Saved {out} ({len(audio)} bytes). Characters used this month: {used}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
