"""The made-to-order voice service: cache, monthly budget, scrubbing, failure. A fake vendor."""

from __future__ import annotations

from datetime import UTC, datetime
from pathlib import Path

import pytest

from app.voice.service import SpendLedger, VoiceService, VoiceUnavailable, scrub


class Fake:
    def __init__(self, fail: bool = False) -> None:
        self.calls: list[dict[str, object]] = []
        self.headers: list[dict[str, str]] = []
        self.fail = fail

    def __call__(self, url: str, headers: dict[str, str], body: dict[str, object]) -> bytes:
        self.calls.append(body)
        self.headers.append(headers)
        if self.fail:
            raise RuntimeError("down")
        return b"RIFFwav"


def make(tmp_path: Path, fake: Fake, *, key: str = "k", inr: float = 1000) -> VoiceService:
    return VoiceService(
        api_key=key,
        monthly_budget_inr=inr,
        inr_per_10k_chars=30,
        model="bulbul:v3",
        speaker="shubh",
        speaker_female="ritu",
        ledger=SpendLedger(tmp_path / "budget.json"),
        cache_dir=tmp_path / "cache",
        post=fake,
    )


def test_a_thousand_rupees_is_about_333k_characters(tmp_path: Path) -> None:
    assert make(tmp_path, Fake()).limit_chars == 333_333


def test_it_is_off_without_a_key_or_a_budget(tmp_path: Path) -> None:
    for svc in (make(tmp_path, Fake(), key=""), make(tmp_path, Fake(), inr=0)):
        with pytest.raises(VoiceUnavailable) as e:
            svc.speak("Hello there.", "en")
        assert e.value.reason == "off"


def test_a_sentence_is_paid_for_once(tmp_path: Path) -> None:
    fake = Fake()
    svc = make(tmp_path, fake)
    assert svc.speak("Good try.", "en") == b"RIFFwav"
    assert svc.speak("Good try.", "en") == b"RIFFwav"
    assert len(fake.calls) == 1
    assert svc.ledger.used() == len("Good try.")


def test_the_key_goes_only_in_the_header_and_the_language_is_mapped(tmp_path: Path) -> None:
    fake = Fake()
    make(tmp_path, fake, key="secret").speak("नमस्ते दोस्तो।", "hi")
    assert fake.headers[0]["api-subscription-key"] == "secret"
    assert "secret" not in str(fake.calls[0])
    assert fake.calls[0]["language_code"] == "hi-IN"


def test_personal_details_never_reach_the_vendor(tmp_path: Path) -> None:
    fake = Fake()
    make(tmp_path, fake).speak("Mail a@b.com or call +91 98765 43210 now.", "en")
    assert fake.calls[0]["text"] == "Mail or call now."
    assert scrub("see https://x.io/p ok") == "see ok"


def test_it_stops_at_the_monthly_limit(tmp_path: Path) -> None:
    fake = Fake()
    svc = make(tmp_path, fake, inr=0.03)  # 10 characters
    svc.speak("Good try.", "en")  # 9
    with pytest.raises(VoiceUnavailable) as e:
        svc.speak("Another sentence.", "en")
    assert e.value.reason == "budget"
    assert len(fake.calls) == 1


def test_the_limit_survives_a_restart_and_resets_next_month(tmp_path: Path) -> None:
    ledger = SpendLedger(tmp_path / "budget.json")
    assert ledger.charge(100, 150, datetime(2026, 12, 2, tzinfo=UTC))
    again = SpendLedger(tmp_path / "budget.json")  # a new process reads the file
    assert not again.charge(100, 150, datetime(2026, 12, 20, tzinfo=UTC))
    assert again.charge(100, 150, datetime(2027, 1, 1, tzinfo=UTC))


def test_a_failed_call_costs_nothing_and_stays_silent(tmp_path: Path) -> None:
    svc = make(tmp_path, Fake(fail=True))
    with pytest.raises(VoiceUnavailable) as e:
        svc.speak("Good try.", "en")
    assert e.value.reason == "service"
    assert svc.ledger.used() == 0


def test_a_language_the_vendor_lacks_stays_silent(tmp_path: Path) -> None:
    with pytest.raises(VoiceUnavailable) as e:
        make(tmp_path, Fake()).speak("नमस्ते", "ne")
    assert e.value.reason == "language"


def test_male_or_female_voice_choice_is_cached_apart(tmp_path: Path) -> None:
    fake = Fake()
    svc = make(tmp_path, fake)
    svc.speak("Good try.", "en")  # no choice: the default voice
    svc.speak("Good try.", "en", "female")
    svc.speak("Good try.", "en", "female")  # cached
    svc.speak("Good try.", "en", "male")  # same as the default, cached
    assert [c["speaker"] for c in fake.calls] == ["shubh", "ritu"]
