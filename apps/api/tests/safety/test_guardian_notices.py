"""GET /parents/me/safety-notices: what a guardian is told, and what is held back."""

from __future__ import annotations

import uuid
from datetime import UTC, datetime, timedelta
from typing import Any

from fastapi.testclient import TestClient
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.db.models import SafetyFlagRow, StudentRow, TeacherAlertRow
from app.safety import apply_distress, is_paused, raise_distress
from app.safety_lexicon import CONCERN, Detection
from tests.conftest import World, auth_header

URL = "/parents/me/safety-notices"


def _child(db: Session, student_id: str) -> StudentRow:
    student = db.get(StudentRow, uuid.UUID(student_id))
    assert student is not None
    return student


def _get(client: TestClient, token: str) -> dict[str, Any]:
    response = client.get(URL, headers=auth_header(token))
    assert response.status_code == 200, response.text
    return response.json()


def test_every_child_with_an_open_flag_is_listed_with_helplines_and_no_category(
    client: TestClient, world: World, db: Session
) -> None:
    raise_distress(db, _child(db, world.student_share_id), "chat:suicide")
    raise_distress(db, _child(db, world.student_noshare_id), "ask:self_harm")
    db.commit()
    body = _get(client, world.parent_token)
    assert {n["student_name"] for n in body["notices"]} == {"Share Kid", "Private Kid"}
    assert all(n["paused"] and len(n["flag_ids"]) == 1 for n in body["notices"])
    assert {h["number"] for h in body["helplines"]} == {"14416", "1098"}
    assert "suicide" not in str(body) and "self_harm" not in str(body)


def test_no_open_flag_means_no_notice(client: TestClient, world: World) -> None:
    assert _get(client, world.parent_token) == {"notices": [], "helplines": []}


def test_only_the_childs_own_guardian_can_read_it(
    client: TestClient, world: World, db: Session
) -> None:
    raise_distress(db, _child(db, world.student_share_id), "chat:suicide")
    db.commit()
    assert _get(client, world.other_parent_token)["notices"] == []
    for token in (world.student_token, world.teacher_token):
        assert client.get(URL, headers=auth_header(token)).status_code == 403


def test_an_abuse_disclosure_is_never_shown_to_the_guardian(
    client: TestClient, world: World, db: Session
) -> None:
    student = _child(db, world.student_share_id)
    raise_distress(db, student, "chat:abuse")
    db.commit()
    assert _get(client, world.parent_token)["notices"] == []
    view = client.get(
        f"/students/{student.id}/guardian-view", headers=auth_header(world.parent_token)
    ).json()
    assert view["safety_flags"] == []
    assert is_paused(db, student.id)  # the child's own flow is unchanged


def test_exam_stress_and_an_adult_learners_flag_are_not_reported(
    client: TestClient, world: World, db: Session
) -> None:
    apply_distress(
        db, _child(db, world.student_share_id), "chat", Detection(CONCERN, "exam_stress")
    )
    adult = _child(db, world.student_noshare_id)
    adult.is_adult = True
    raise_distress(db, adult, "chat:suicide")
    db.commit()
    assert _get(client, world.parent_token)["notices"] == []


def test_acknowledging_removes_the_notice_and_leaves_a_hidden_alert_open(
    client: TestClient, world: World, db: Session
) -> None:
    student = _child(db, world.student_share_id)
    hidden = raise_distress(db, student, "chat:abuse", datetime.now(UTC) - timedelta(hours=30))
    shown = raise_distress(db, student, "chat:suicide")
    db.commit()
    (notice,) = _get(client, world.parent_token)["notices"]
    assert notice["flag_ids"] == [str(shown.id)]
    url = f"/students/{student.id}/safety-flags/{shown.id}/acknowledge"
    assert client.post(url, headers=auth_header(world.parent_token)).status_code == 200
    assert _get(client, world.parent_token)["notices"] == []
    db.expire_all()
    assert not is_paused(db, student.id)
    kept = db.get(SafetyFlagRow, hidden.id)
    assert kept is not None and kept.acknowledged_at is None
    alerts = db.scalars(select(TeacherAlertRow).where(TeacherAlertRow.type == "distress")).all()
    assert sorted(a.resolved_at is None for a in alerts) == [False, True]


def test_a_flag_older_than_a_day_is_still_shown_but_no_longer_paused(
    client: TestClient, world: World, db: Session
) -> None:
    student = _child(db, world.student_share_id)
    raise_distress(db, student, "ask:suicide", datetime.now(UTC) - timedelta(hours=25))
    db.commit()
    (notice,) = _get(client, world.parent_token)["notices"]
    assert notice["paused"] is False and notice["last_at"]
