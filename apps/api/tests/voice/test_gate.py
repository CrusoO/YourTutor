"""Who may reach the speech service: a guardian-consented student or an admin, never a guest."""

from __future__ import annotations

import uuid
from typing import Any

import pytest

from app.auth.actor import Actor
from app.voice import router as voice_router


def student() -> Actor:
    return Actor(role="student", student_id=uuid.uuid4())


@pytest.fixture
def consent(monkeypatch: pytest.MonkeyPatch) -> dict[str, bool]:
    state = {"guest": False, "scope": True}
    monkeypatch.setattr(voice_router, "is_guest", lambda db, sid: state["guest"])
    monkeypatch.setattr(voice_router, "has_scope", lambda db, sid, scope: state["scope"])
    return state


def test_a_consented_student_may(consent: dict[str, bool]) -> None:
    db: Any = object()
    assert voice_router.voice_allowed(db, student())


def test_a_guest_may_not(consent: dict[str, bool]) -> None:
    consent["guest"] = True
    assert not voice_router.voice_allowed(object(), student())  # type: ignore[arg-type]


def test_a_student_without_the_guardian_consent_may_not(consent: dict[str, bool]) -> None:
    consent["scope"] = False
    assert not voice_router.voice_allowed(object(), student())  # type: ignore[arg-type]


def test_an_admin_may_test_and_other_roles_may_not(consent: dict[str, bool]) -> None:
    assert voice_router.voice_allowed(object(), Actor(role="admin"))  # type: ignore[arg-type]
    assert not voice_router.voice_allowed(object(), Actor(role="parent"))  # type: ignore[arg-type]
