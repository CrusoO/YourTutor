"""Spending limits: the day's model budget and the video queue."""

from __future__ import annotations

import uuid
from datetime import UTC, datetime, timedelta
from typing import Any

import pytest
from fastapi.testclient import TestClient
from sqlalchemy.orm import Session

from app.auth.security import now_utc
from app.budget import (
    DailyBudget,
    PerStudentBudget,
    llm_budget,
    llm_student_budget,
    video_jobs_today,
    video_queue_full,
)
from app.config import settings
from app.db.models import VideoJobRow
from tests.conftest import World, auth_header


def test_the_daily_budget_counts_then_refuses_and_starts_again_tomorrow() -> None:
    budget = DailyBudget()
    day1 = datetime(2026, 11, 4, 9, tzinfo=UTC)
    assert [budget.charge(2, day1) for _ in range(3)] == [True, True, False]
    assert budget.used() == 2
    assert budget.charge(2, day1 + timedelta(days=1)) is True  # a new UTC day


def test_one_learner_cannot_use_up_another_learners_share() -> None:
    budget = PerStudentBudget()
    day = datetime(2026, 12, 7, 9, tzinfo=UTC)
    assert [budget.charge("a", 2, day) for _ in range(3)] == [True, True, False]
    assert budget.charge("b", 2, day) is True  # b is untouched by a
    assert budget.used("a") == 2
    assert budget.charge("a", 2, day + timedelta(days=1)) is True  # a new UTC day


def test_the_per_learner_limit_is_off_at_zero_or_without_a_learner() -> None:
    budget = PerStudentBudget()
    assert all(budget.charge("a", 0) for _ in range(50))
    assert all(budget.charge(None, 1) for _ in range(5))


def test_a_limit_of_zero_means_no_limit() -> None:
    budget = DailyBudget()
    assert all(budget.charge(0) for _ in range(50))
    assert budget.used() == 0


def _job(student_id: uuid.UUID, status: str = "queued", hours_ago: float = 0) -> VideoJobRow:
    return VideoJobRow(
        id=uuid.uuid4(),
        student_id=student_id,
        node_id="n",
        request_json={},
        idempotency_key=str(uuid.uuid4()),
        status=status,
        events=[],
        created_at=now_utc() - timedelta(hours=hours_ago),
    )


def test_the_queue_counts_only_waiting_jobs(world: World, db: Session) -> None:
    student = uuid.UUID(world.student_share_id)
    db.add_all([_job(student), _job(student), _job(student, status="done")])
    db.commit()
    assert video_queue_full(db, 2) and not video_queue_full(db, 3)
    assert not video_queue_full(db, 0)  # off


def test_a_learners_jobs_today_ignore_older_ones(world: World, db: Session) -> None:
    student = uuid.UUID(world.student_share_id)
    db.add_all([_job(student), _job(student, hours_ago=30)])
    db.commit()
    assert video_jobs_today(db, student) == 1


@pytest.fixture
def budget_reset() -> Any:
    llm_budget.reset()
    llm_student_budget.reset()
    yield
    llm_budget.reset()
    llm_student_budget.reset()


def test_the_model_endpoints_say_busy_once_the_daily_budget_is_spent(
    client: TestClient, world: World, monkeypatch: pytest.MonkeyPatch, budget_reset: Any
) -> None:
    """Only a real model call is counted (ADR 0006), so this uses a fake Claude client."""
    from types import SimpleNamespace

    from app.llm import anthropic_client

    reply = SimpleNamespace(
        stop_reason="end_turn",
        content=[SimpleNamespace(type="text", text="What do you notice first?")],
        usage=SimpleNamespace(input_tokens=1, output_tokens=1),
    )
    fake = SimpleNamespace(messages=SimpleNamespace(create=lambda **_k: reply))
    monkeypatch.setattr(anthropic_client, "_client", lambda *_a: fake)
    monkeypatch.setattr(settings, "anthropic_api_key", "k")
    monkeypatch.setattr(settings, "llm_model_strong", "anthropic/claude-haiku-5-5")
    monkeypatch.setattr(settings, "explain_enabled", True)
    monkeypatch.setattr(settings, "llm_daily_cap", 1)
    head = auth_header(world.student_token)
    first = client.post("/explain/chat", json={"prompt": "tides"}, headers=head)
    second = client.post("/explain/lesson/opening", json={"prompt": "tides"}, headers=head)
    assert first.json()["kind"] == "reply"
    assert second.json() == {"kind": "unavailable", "reason": "daily_limit"}
    for path in ("/explain", "/explain/lesson", "/explain/story"):
        assert client.post(path, json={"prompt": "tides"}, headers=head).json()["reason"] == (
            "daily_limit"
        )


def test_a_full_queue_and_a_daily_video_limit_are_refused_plainly(
    client: TestClient, world: World, db: Session, monkeypatch: pytest.MonkeyPatch
) -> None:
    student = uuid.UUID(world.student_share_id)
    db.add(_job(student))
    db.commit()
    body = {"idempotency_key": str(uuid.uuid4()), "node_id": "cbse.10.maths.ch02.s2_3"}
    head = auth_header(world.student_token)
    monkeypatch.setattr(settings, "video_queue_max", 1)
    assert client.post("/video-jobs", json=body, headers=head).status_code == 503
    monkeypatch.setattr(settings, "video_queue_max", 0)
    monkeypatch.setattr(settings, "video_jobs_per_day", 1)
    again = {**body, "idempotency_key": str(uuid.uuid4())}
    assert client.post("/video-jobs", json=again, headers=head).status_code == 429


def test_new_video_jobs_are_refused_when_videos_are_switched_off(
    client: TestClient, world: World, db: Session, monkeypatch: pytest.MonkeyPatch
) -> None:
    head = auth_header(world.student_token)
    body = {"idempotency_key": str(uuid.uuid4()), "node_id": "cbse.10.maths.ch02.s2_3"}
    monkeypatch.setattr(settings, "video_jobs_enabled", False)
    refused = client.post("/video-jobs", json=body, headers=head)
    assert refused.status_code == 503
    assert "switched off" in refused.json()["detail"]
    monkeypatch.setattr(settings, "video_jobs_enabled", True)
    assert client.post("/video-jobs", json=body, headers=head).status_code == 202
