"""Who may reach the speech service: anyone who accepted the notice, plus tutoring consent."""

from __future__ import annotations

import uuid
from typing import Any

import pytest

from app.auth.actor import Actor
from app.voice import router as voice_router

DB: Any = object()


def learner() -> Actor:
    return Actor(role="student", student_id=uuid.uuid4())


@pytest.fixture
def consent(monkeypatch: pytest.MonkeyPatch) -> dict[str, bool]:
    state = {"guest": False, "scope": True}
    monkeypatch.setattr(voice_router, "is_guest", lambda db, sid: state["guest"])
    monkeypatch.setattr(voice_router, "has_scope", lambda db, sid, scope: state["scope"])
    return state


def test_a_consented_learner_who_accepted_the_notice_may(consent: dict[str, bool]) -> None:
    assert voice_router.voice_allowed(DB, learner(), True)


def test_nobody_but_an_admin_may_without_the_notice(consent: dict[str, bool]) -> None:
    assert not voice_router.voice_allowed(DB, learner(), False)
    consent["guest"] = True
    assert not voice_router.voice_allowed(DB, learner(), False)
    assert voice_router.voice_allowed(DB, Actor(role="admin"), False)


def test_a_guest_may_after_accepting_the_notice(consent: dict[str, bool]) -> None:
    consent["guest"] = True
    consent["scope"] = False  # a guest has no consent record, and that is fine
    assert voice_router.voice_allowed(DB, learner(), True)


def test_a_signed_in_learner_without_the_tutoring_consent_may_not(consent: dict[str, bool]) -> None:
    consent["scope"] = False
    assert not voice_router.voice_allowed(DB, learner(), True)


def test_other_roles_may_not(consent: dict[str, bool]) -> None:
    assert not voice_router.voice_allowed(DB, Actor(role="parent"), True)
