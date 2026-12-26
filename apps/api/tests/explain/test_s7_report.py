"""S7 (ADR 0006): "Report a mistake" stores a reason code and a day, never text or an identity."""

from __future__ import annotations

from fastapi.testclient import TestClient
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.db.models import AnswerReportRow
from tests.conftest import World, auth_header


def test_report_stores_reason_code_only(client: TestClient, world: World, db: Session) -> None:
    r = client.post(
        "/explain/report", json={"reason": "wrong_number"}, headers=auth_header(world.student_token)
    )
    assert r.status_code == 200 and r.json() == {"ok": True}
    rows = db.scalars(select(AnswerReportRow)).all()
    assert [x.reason for x in rows] == ["wrong_number"]
    columns = {c.name for c in AnswerReportRow.__table__.columns}
    assert columns == {"id", "day", "reason"}  # no student, session, device or text column


def test_report_rejects_free_text_and_unknown_codes(client: TestClient, world: World) -> None:
    h = auth_header(world.student_token)
    assert (
        client.post(
            "/explain/report", json={"reason": "my question was x+1"}, headers=h
        ).status_code
        == 422
    )
    assert (
        client.post(
            "/explain/report", json={"reason": "other", "text": "hi"}, headers=h
        ).status_code
        == 422
    )
    assert client.post("/explain/report", json={}, headers=h).status_code == 422


def test_report_needs_a_signed_in_learner(client: TestClient) -> None:
    assert client.post("/explain/report", json={"reason": "other"}).status_code in (401, 403)
