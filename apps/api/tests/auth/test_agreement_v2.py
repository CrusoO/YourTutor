"""S6 (ADR 0006): agreement-v2. Signing up is the consent to AI help, so a v1 acceptance re-asks."""

from __future__ import annotations

import uuid
from datetime import timedelta

from fastapi.testclient import TestClient
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.auth import agreements
from app.auth.security import now_utc
from app.auth.sender import MemoryOtpSender
from app.db.models import AgreementRow, UserRow
from tests.conftest import auth_header, signup


def test_agreement_version_is_v2() -> None:
    assert agreements.VERSION == "agreement-v2"
    assert agreements.version_for("guardian") == "agreement-v2"
    assert agreements.version_for("reviewer") == agreements.REVIEWER_VERSION  # untouched


def test_ai_processing_is_a_required_item_for_guardians_and_adults() -> None:
    for role in ("guardian", "adult"):
        item = next(i for i in agreements.items_for(role) if i.id == "ai_processing")
        assert item.required is True and item.scope == "ai_processing"


def test_old_v1_acceptance_prompts_reaccept(
    client: TestClient, sender: MemoryOtpSender, db: Session
) -> None:
    token = signup(client, sender, "old@example.com")
    user = db.scalars(select(UserRow).where(UserRow.email == "old@example.com")).one()
    db.add(
        AgreementRow(
            id=uuid.uuid4(),
            user_id=user.id,
            role="guardian",
            version="agreement-v1",
            items=[i.id for i in agreements.items_for("guardian") if i.required],
            granted_at=now_utc() - timedelta(days=30),
        )
    )
    db.commit()
    me = client.get("/auth/me", headers=auth_header(token)).json()
    assert me["agreements"] == ["guardian", "adult"]  # asked once more, with the new wording
    done = client.post(
        "/agreements/guardian",
        json={
            "version": "agreement-v2",
            "items": [i.id for i in agreements.items_for("guardian") if i.required],
        },
        headers=auth_header(token),
    )
    assert done.status_code == 200, done.text
    assert client.get("/auth/me", headers=auth_header(token)).json()["agreements"] == []


def test_a_v1_version_string_is_refused_on_accept(
    client: TestClient, sender: MemoryOtpSender
) -> None:
    token = signup(client, sender, "stale@example.com")
    stale = client.post(
        "/agreements/guardian",
        json={"version": "agreement-v1", "items": ["tutoring", "ai_processing"]},
        headers=auth_header(token),
    )
    assert stale.status_code == 409
