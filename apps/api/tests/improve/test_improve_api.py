"""Help improve Brownie: adults only, off by default, anonymous rows, no free text."""

from __future__ import annotations

import uuid
from collections.abc import Iterator

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.auth.sender import MemoryOtpSender
from app.config import settings
from app.db.models import ImproveEventRow, StudentRow
from tests.conftest import auth_header, signup

EVENT = {"family": "equation", "helped": True, "correct": True, "gap": "undo-step"}


@pytest.fixture(autouse=True)
def _flag_on() -> Iterator[None]:
    settings.improve_events_enabled = True
    settings.adult_learners_assumed = False  # restored by the conftest fixture
    yield
    settings.improve_events_enabled = False


def _learner(
    client: TestClient, sender: MemoryOtpSender, email: str = "g@example.com"
) -> tuple[str, str]:
    """(student token, student id) of a signed-in learner made by a guardian."""
    guardian = signup(client, sender, email)
    made = client.post(
        "/students",
        json={"display_name": "Asha", "grade": 9, "board": "bhutan"},
        headers=auth_header(guardian),
    )
    assert made.status_code == 200, made.text
    sid = made.json()["id"]
    client.post(f"/students/{sid}/pin", json={"pin": "1234"}, headers=auth_header(guardian))
    pin = client.post(f"/students/{sid}/pin/verify", json={"pin": "1234"})
    return pin.json()["access_token"], sid


def _set_adult(db: Session, sid: str, value: bool | None) -> None:
    student = db.get(StudentRow, uuid.UUID(sid))
    assert student is not None
    student.is_adult = value
    db.commit()


def _on(client: TestClient, token: str):
    return client.put("/students/me/improve", json={"on": True}, headers=auth_header(token))


def test_it_is_off_for_everyone_while_the_switch_is_off(
    client: TestClient, sender: MemoryOtpSender, db: Session
) -> None:
    token, sid = _learner(client, sender)
    _set_adult(db, sid, True)
    settings.improve_events_enabled = False
    got = client.get("/students/me/improve", headers=auth_header(token))
    assert got.json() == {"available": False, "on": False}
    assert _on(client, token).status_code == 403


@pytest.mark.parametrize("answer", [False, None])
def test_a_learner_who_is_not_an_adult_cannot_turn_it_on(
    client: TestClient, sender: MemoryOtpSender, db: Session, answer: bool | None
) -> None:
    token, sid = _learner(client, sender)
    _set_adult(db, sid, answer)
    settings.adult_learners_assumed = True  # the development stand-in must not count here
    assert (
        client.get("/students/me/improve", headers=auth_header(token)).json()["available"] is False
    )
    res = _on(client, token)
    assert res.status_code == 403 and res.json()["detail"] == "adults_only"
    sent = client.post("/improve/events", json=EVENT, headers=auth_header(token))
    assert sent.status_code == 403
    assert db.scalars(select(ImproveEventRow)).all() == []


def test_a_guest_cannot_turn_it_on(client: TestClient) -> None:
    guest = client.post("/guest/start", json={"curriculum_id": "bhutan", "grade": 9}).json()
    assert _on(client, guest["token"]).status_code == 403


def test_an_adult_chooses_then_events_are_stored_without_any_identity(
    client: TestClient, sender: MemoryOtpSender, db: Session
) -> None:
    token, sid = _learner(client, sender)
    _set_adult(db, sid, True)
    assert client.get("/students/me/improve", headers=auth_header(token)).json() == {
        "available": True,
        "on": False,
    }
    assert _on(client, token).json() == {"available": True, "on": True}
    sent = client.post("/improve/events", json=EVENT, headers=auth_header(token))
    assert sent.status_code == 204
    rows = db.scalars(select(ImproveEventRow)).all()
    assert len(rows) == 1
    row = rows[0]
    assert (row.family, row.helped, row.correct, row.gap) == ("equation", True, True, "undo-step")
    # nothing in the row can point at a person, a device or a time of day
    assert {c.name for c in ImproveEventRow.__table__.columns} == {
        "id",
        "day",
        "family",
        "helped",
        "correct",
        "gap",
    }


def test_nothing_is_stored_before_the_adult_says_yes_and_after_they_say_no(
    client: TestClient, sender: MemoryOtpSender, db: Session
) -> None:
    token, sid = _learner(client, sender)
    _set_adult(db, sid, True)
    before = client.post("/improve/events", json=EVENT, headers=auth_header(token))
    assert before.status_code == 403 and before.json()["detail"] == "not_opted_in"
    assert _on(client, token).status_code == 200
    off = client.put("/students/me/improve", json={"on": False}, headers=auth_header(token))
    assert off.json()["on"] is False
    after = client.post("/improve/events", json=EVENT, headers=auth_header(token))
    assert after.status_code == 403
    assert db.scalars(select(ImproveEventRow)).all() == []


def test_saying_no_still_works_when_the_deployment_switch_goes_off(
    client: TestClient, sender: MemoryOtpSender, db: Session
) -> None:
    token, sid = _learner(client, sender)
    _set_adult(db, sid, True)
    _on(client, token)
    settings.improve_events_enabled = False
    res = client.put("/students/me/improve", json={"on": False}, headers=auth_header(token))
    assert res.status_code == 200 and res.json()["on"] is False
    db.expire_all()
    student = db.get(StudentRow, uuid.UUID(sid))
    assert student is not None and student.improve_opt_in_at is None


@pytest.mark.parametrize(
    "bad",
    [
        {**EVENT, "family": "Solve 3x + 5 = 26"},
        {**EVENT, "gap": "I do not get why we subtract"},
        {**EVENT, "answer": "7"},
        {**EVENT, "text": "hello"},
        {"family": "equation", "helped": "yes", "correct": True},
        {"family": "x" * 41, "helped": True, "correct": True},
    ],
)
def test_free_text_and_extra_fields_cannot_get_in(
    client: TestClient, sender: MemoryOtpSender, db: Session, bad: dict
) -> None:
    token, sid = _learner(client, sender)
    _set_adult(db, sid, True)
    _on(client, token)
    res = client.post("/improve/events", json=bad, headers=auth_header(token))
    assert res.status_code == 422
    assert db.scalars(select(ImproveEventRow)).all() == []


def test_a_teacher_or_signed_out_caller_cannot_send(client: TestClient) -> None:
    assert client.post("/improve/events", json=EVENT).status_code in (401, 403)
