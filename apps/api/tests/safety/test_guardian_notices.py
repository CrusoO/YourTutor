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


# ---- the message to the guardian, and the routes that are switched off ----------------------


def test_the_guardian_is_messaged_once_and_the_message_holds_no_words(
    world: World, db: Session
) -> None:
    from app.auth.notify import DefaultNotifier, MemoryNotifier, set_notifier

    box = MemoryNotifier()
    set_notifier(box)
    try:
        raise_distress(db, _child(db, world.student_share_id), "chat:suicide")
    finally:
        set_notifier(DefaultNotifier())
    (text,) = box.sent["parent@example.com"]
    assert "Share Kid" in text and "suicide" not in text.lower()


def test_nothing_is_sent_for_abuse_adults_or_exam_stress(world: World, db: Session) -> None:
    from app.auth.notify import DefaultNotifier, MemoryNotifier, set_notifier

    box = MemoryNotifier()
    set_notifier(box)
    try:
        raise_distress(db, _child(db, world.student_share_id), "chat:abuse")
        adult = _child(db, world.student_noshare_id)
        adult.is_adult = True
        raise_distress(db, adult, "chat:suicide")
        apply_distress(
            db, _child(db, world.student_share_id), "chat", Detection(CONCERN, "exam_stress")
        )
    finally:
        set_notifier(DefaultNotifier())
    assert box.sent == {}


def test_a_failed_message_does_not_break_the_flag(world: World, db: Session) -> None:
    from app.auth.notify import DefaultNotifier, NotifyUnavailable, set_notifier

    class Down:
        def send(self, kind: str, contact: str, subject: str, text: str) -> None:
            raise NotifyUnavailable("smtp")

    set_notifier(Down())
    try:
        flag = raise_distress(db, _child(db, world.student_share_id), "chat:suicide")
    finally:
        set_notifier(DefaultNotifier())
    assert flag.acknowledged_at is None and is_paused(db, flag.student_id)


def test_a_worrying_message_is_still_recorded_when_the_explain_feature_is_off(
    client: TestClient, world: World, db: Session
) -> None:
    from app.config import settings

    keep = settings.explain_enabled
    settings.explain_enabled = False
    try:
        for path in ("/explain", "/explain/chat", "/explain/answer"):
            db.expire_all()
            for row in db.scalars(select(SafetyFlagRow)):
                db.delete(row)
            db.commit()
            out = client.post(
                path,
                json={"prompt": "I want to kill myself", "language": "en"},
                headers=auth_header(world.student_token),
            ).json()
            assert out["kind"] == "distress", path
            db.expire_all()
            assert len(db.scalars(select(SafetyFlagRow)).all()) == 1, path
        db.expire_all()
        for row in db.scalars(select(SafetyFlagRow)):
            db.delete(row)
        db.commit()
        ok = client.post(
            "/explain",
            json={"prompt": "what is a quadratic", "language": "en"},
            headers=auth_header(world.student_token),
        ).json()
        assert ok == {"kind": "unavailable", "reason": "off"}
    finally:
        settings.explain_enabled = keep


def test_the_guardians_download_leaves_out_an_abuse_flag(
    client: TestClient, world: World, db: Session
) -> None:
    student = _child(db, world.student_share_id)
    raise_distress(db, student, "chat:abuse")
    raise_distress(db, student, "chat:suicide")
    db.commit()
    data = client.get("/parents/me/export", headers=auth_header(world.parent_token)).json()
    flags = [f for kid in data["learners"] for f in kid["safety_flags"]]
    assert [f["source"] for f in flags] == ["chat:suicide"]


# ---- the bare signal from the Ask page ---------------------------------------------------------

SIGNAL = "/safety/device-signal"


def _signal(client: TestClient, token: str, category: str) -> Any:
    return client.post(SIGNAL, json={"category": category}, headers=auth_header(token))


def test_a_device_signal_flags_pauses_and_messages_the_guardian(
    client: TestClient, world: World, db: Session
) -> None:
    from app.auth.notify import DefaultNotifier, MemoryNotifier, set_notifier

    box = MemoryNotifier()
    set_notifier(box)
    try:
        assert _signal(client, world.student_token, "other").json() == {"status": "recorded"}
        assert _signal(client, world.student_token, "other").json() == {"status": "paused"}
    finally:
        set_notifier(DefaultNotifier())
    db.expire_all()
    (flag,) = db.scalars(select(SafetyFlagRow)).all()
    assert flag.source == "ask_device:device" and is_paused(db, flag.student_id)
    assert len(box.sent["parent@example.com"]) == 1  # the second signal sent nothing
    (notice,) = _get(client, world.parent_token)["notices"]
    assert notice["student_name"] == "Share Kid"


def test_a_device_abuse_signal_is_recorded_but_hidden_from_the_guardian(
    client: TestClient, world: World, db: Session
) -> None:
    from app.auth.notify import DefaultNotifier, MemoryNotifier, set_notifier

    box = MemoryNotifier()
    set_notifier(box)
    try:
        assert _signal(client, world.student_token, "abuse").json() == {"status": "recorded"}
    finally:
        set_notifier(DefaultNotifier())
    db.expire_all()
    (flag,) = db.scalars(select(SafetyFlagRow)).all()
    assert flag.source == "ask_device:abuse" and is_paused(db, flag.student_id)
    assert box.sent == {} and _get(client, world.parent_token)["notices"] == []
    alert = db.scalars(select(TeacherAlertRow)).all()
    assert len(alert) == 1  # the teacher is still told, because this family shared


def test_the_device_signal_takes_a_student_only_and_nothing_but_a_category(
    client: TestClient, world: World
) -> None:
    assert _signal(client, world.parent_token, "other").status_code == 403
    assert _signal(client, world.teacher_token, "other").status_code == 403
    assert client.post(SIGNAL, json={"category": "other"}).status_code in (401, 403)
    bad = client.post(
        SIGNAL,
        json={"category": "other", "text": "anything"},
        headers=auth_header(world.student_token),
    )
    assert bad.status_code == 422


def test_the_published_rules_name_the_abuse_phrases_as_a_subset_of_the_urgent_ones(
    client: TestClient,
) -> None:
    rules = client.get("/context/finder-rules").json()
    urgent = set(rules["distress_lexicon"]["patterns"])
    abuse = set(rules["abuse_lexicon"]["patterns"])
    assert abuse and abuse < urgent
