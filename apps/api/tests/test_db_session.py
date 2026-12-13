from __future__ import annotations

import pytest
from sqlalchemy.engine import make_url

from app.config import settings
from app.db.session import database_url


@pytest.mark.parametrize("password", ["plain", "with@at", "colon:slash/hash#pct%q", "sp ace?&="])
def test_database_url_keeps_special_characters_in_the_password(
    monkeypatch: pytest.MonkeyPatch, password: str
) -> None:
    monkeypatch.setattr(settings, "postgres_user", "neondb_owner")
    monkeypatch.setattr(settings, "postgres_password", password)
    monkeypatch.setattr(settings, "postgres_host", "ep-example.c-3.aws.neon.tech")
    monkeypatch.setattr(settings, "postgres_db", "neondb")

    parsed = make_url(database_url())

    assert parsed.username == "neondb_owner"
    assert parsed.password == password
    assert parsed.host == "ep-example.c-3.aws.neon.tech"
    assert parsed.database == "neondb"


def test_database_url_override_is_returned_unchanged() -> None:
    assert database_url("sqlite://") == "sqlite://"
