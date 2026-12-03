"""Speech for lines nobody recorded: one sentence in, audio out, paid for once.

The key stays here (SARVAM_API_KEY), never in the page. Three guards, in this order:
  1. a sentence already made is served from the cache folder and costs nothing;
  2. a monthly spend limit in rupees (VOICE_MONTHLY_BUDGET_INR), counted before the request and
     kept in a small file so a restart does not forget it;
  3. a cleaned sentence only: links, addresses and phone numbers are removed again here.
The audio service is injected, so tests use a fake and no key or network is needed.
"""

from __future__ import annotations

import base64
import hashlib
import json
import re
import threading
from collections.abc import Callable
from datetime import UTC, datetime
from pathlib import Path

import httpx

# Languages the service speaks (Sarvam Bulbul). Nepali is not one: it stays silent.
LANGUAGE_CODES = {
    "en": "en-IN",
    "hi": "hi-IN",
    "bn": "bn-IN",
    "ta": "ta-IN",
    "te": "te-IN",
    "gu": "gu-IN",
    "kn": "kn-IN",
    "ml": "ml-IN",
    "mr": "mr-IN",
    "pa": "pa-IN",
    "od": "od-IN",
}
MAX_CHARS = 400

PostFn = Callable[[str, dict[str, str], dict[str, object]], bytes]


class VoiceUnavailable(Exception):
    """Off, over budget, unsupported language or the service failed. The page stays silent."""

    def __init__(self, reason: str) -> None:
        super().__init__(reason)
        self.reason = reason


def scrub(text: str) -> str:
    text = re.sub(r"https?://\S+|www\.\S+", " ", text, flags=re.I)
    text = re.sub(r"[\w.+-]+@[\w-]+\.[\w.-]+", " ", text)
    text = re.sub(r"\+?\d[\d\s().-]{7,}\d", " ", text)
    return re.sub(r"\s+", " ", text).strip()


class SpendLedger:
    """Characters sent this month, kept in a file. A guard for one API process."""

    def __init__(self, path: Path) -> None:
        self.path = path
        self._lock = threading.Lock()

    def _month(self, now: datetime) -> str:
        return now.strftime("%Y-%m")

    def _read(self, now: datetime) -> int:
        try:
            data = json.loads(self.path.read_text(encoding="utf-8"))
            return int(data["chars"]) if data.get("month") == self._month(now) else 0
        except (OSError, ValueError, KeyError, TypeError):
            return 0

    def used(self, now: datetime | None = None) -> int:
        with self._lock:
            return self._read(now or datetime.now(UTC))

    def charge(self, chars: int, limit_chars: int, now: datetime | None = None) -> bool:
        """True when `chars` fit in the month's limit (and are then counted)."""
        moment = now or datetime.now(UTC)
        with self._lock:
            used = self._read(moment)
            if used + chars > limit_chars:
                return False
            self.path.parent.mkdir(parents=True, exist_ok=True)
            self.path.write_text(
                json.dumps({"month": self._month(moment), "chars": used + chars}), encoding="utf-8"
            )
            return True

    def refund(self, chars: int, now: datetime | None = None) -> None:
        moment = now or datetime.now(UTC)
        with self._lock:
            used = max(0, self._read(moment) - chars)
            self.path.write_text(
                json.dumps({"month": self._month(moment), "chars": used}), encoding="utf-8"
            )


def sarvam_post(url: str, headers: dict[str, str], body: dict[str, object]) -> bytes:
    """The real call. Returns WAV bytes. The key is only ever in `headers`."""
    res = httpx.post(url, headers=headers, json=body, timeout=20)
    res.raise_for_status()
    audios = res.json().get("audios") or []
    if not audios:
        raise ValueError("no audio")
    return base64.b64decode("".join(audios))


class VoiceService:
    def __init__(
        self,
        *,
        api_key: str,
        monthly_budget_inr: float,
        inr_per_10k_chars: float,
        model: str,
        speaker: str,
        speaker_female: str | None = None,
        ledger: SpendLedger,
        cache_dir: Path,
        post: PostFn = sarvam_post,
        url: str = "https://api.sarvam.ai/text-to-speech",
        temperature: float = 0.3,
    ) -> None:
        self.api_key = api_key
        self.limit_chars = (
            int(monthly_budget_inr / inr_per_10k_chars * 10_000) if inr_per_10k_chars > 0 else 0
        )
        self.model = model
        self.speaker = speaker
        self.speaker_female = speaker_female or speaker
        self.temperature = temperature  # low = one steady voice (the default varies line to line)
        self.ledger = ledger
        self.cache_dir = cache_dir
        self.post = post
        self.url = url

    @property
    def enabled(self) -> bool:
        return bool(self.api_key) and self.limit_chars > 0

    def speak(self, text: str, lang: str, voice: str | None = None) -> bytes:
        if not self.enabled:
            raise VoiceUnavailable("off")
        code = LANGUAGE_CODES.get(lang.lower().split("-")[0])
        if code is None:
            raise VoiceUnavailable("language")
        clean = scrub(text)[:MAX_CHARS]
        if not clean:
            raise VoiceUnavailable("empty")
        speaker = self.speaker_female if voice == "female" else self.speaker
        ident = f"{self.model}|{speaker}|{self.temperature}|{code}|{clean}"
        key = hashlib.sha256(ident.encode()).hexdigest()
        cached = self.cache_dir / f"{key}.wav"
        if cached.exists():
            return cached.read_bytes()  # paid for already
        if not self.ledger.charge(len(clean), self.limit_chars):
            raise VoiceUnavailable("budget")
        body: dict[str, object] = {
            "text": clean,
            "language_code": code,
            "speaker": speaker,
            "model": self.model,
            "temperature": self.temperature,
        }
        try:
            audio = self.post(
                self.url,
                {"api-subscription-key": self.api_key, "content-type": "application/json"},
                body,
            )
        except Exception as exc:  # any failure means silence, and the spend is given back
            self.ledger.refund(len(clean))
            raise VoiceUnavailable("service") from exc
        self.cache_dir.mkdir(parents=True, exist_ok=True)
        cached.write_bytes(audio)
        return audio
