"""A guardian adds a child with a PIN in one call (in-memory SQLite)."""

from __future__ import annotations

from typing import Any

import pytest
from fastapi.testclient import TestClient

from app.auth import service
from app.auth.sender import MemoryOtpSender
from tests.conftest import auth_header, signup


def _add(client: TestClient, token: str, name: str, pin: str) -> Any:
    return client.post(
        "/students",
        json={"display_name": name, "grade": 9, "board": "bhutan", "pin": pin},
        headers=auth_header(token),
    )


def _children(client: TestClient, token: str) -> list[str]:
    out = client.get("/parents/me/export", headers=auth_header(token)).json()
    return [s["display_name"] for s in out["students"]]


def _login_name(client: TestClient, code: str, pin: str, ids: list[str]) -> str:
    made = client.post("/auth/student-login", json={"family_code": code, "pin": pin})
    assert made.status_code == 200, made.text
    token = made.json()["access_token"]
    # a child's own token reads only their own record, so the id tells which child signed in
    for sid in ids:
        if client.get(f"/students/{sid}", headers=auth_header(token)).status_code == 200:
            return sid
    raise AssertionError("no child matched")


def test_each_child_signs_in_with_the_family_code_and_their_own_pin(
    client: TestClient, sender: MemoryOtpSender
) -> None:
    token = signup(client, sender, "g@example.com")
    first, second = _add(client, token, "Asha", "1234"), _add(client, token, "Ben", "5678")
    assert first.status_code == second.status_code == 200
    code = first.json()["family_code"]
    assert second.json()["family_code"] == code
    ids = [first.json()["id"], second.json()["id"]]
    assert _login_name(client, code, "1234", ids) == ids[0]
    assert _login_name(client, code, "5678", ids) == ids[1]


@pytest.mark.parametrize(("pin", "status"), [("1234", 409), ("12", 400), ("12ab", 400)])
def test_a_refused_pin_adds_no_child(
    client: TestClient, sender: MemoryOtpSender, pin: str, status: int
) -> None:
    token = signup(client, sender, "g@example.com")
    _add(client, token, "Asha", "1234")
    refused = _add(client, token, "Ben", pin)
    assert refused.status_code == status
    if status == 409:
        assert refused.json()["detail"]["code"] == "pin_in_use"
    assert _children(client, token) == ["Asha"]


def test_a_pin_cannot_be_changed_to_a_siblings_but_another_family_may_use_it(
    client: TestClient, sender: MemoryOtpSender
) -> None:
    token = signup(client, sender, "g@example.com")
    _add(client, token, "Asha", "1234")
    ben = _add(client, token, "Ben", "5678").json()["id"]
    url = f"/students/{ben}/pin"
    assert client.post(url, json={"pin": "1234"}, headers=auth_header(token)).status_code == 409
    assert client.post(url, json={"pin": "5678"}, headers=auth_header(token)).status_code == 200
    other = signup(client, sender, "h@example.com")
    assert _add(client, other, "Kiran", "1234").status_code == 200


def test_a_made_pin_is_never_a_siblings(
    client: TestClient, sender: MemoryOtpSender, monkeypatch: pytest.MonkeyPatch
) -> None:
    token = signup(client, sender, "g@example.com")
    _add(client, token, "Asha", "1234")
    ben = _add(client, token, "Ben", "5678").json()["id"]
    pins = iter(["1234", "4321"])
    monkeypatch.setattr(service, "new_student_pin", lambda: next(pins))
    made = client.post(f"/students/{ben}/login-details", headers=auth_header(token))
    assert made.json()["pin"] == "4321"
