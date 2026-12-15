"""POST /voice/debug takes no session, so it must be off in production even with VOICE_DEBUG on."""

from __future__ import annotations

from collections.abc import Generator
from pathlib import Path

import pytest
from fastapi.testclient import TestClient

from app.config import settings
from app.voice import router as voice_router

BODY = {"events": [{"t": 1, "kind": "play", "detail": "ok"}], "agent": "test"}


@pytest.fixture(autouse=True)
def _fresh_log(tmp_path: Path) -> Generator[None, None, None]:
    settings.voice_data_dir = str(tmp_path)  # restored by the conftest fixture
    voice_router._debug_log.cache_clear()
    yield
    voice_router._debug_log.cache_clear()


def test_it_is_off_in_production_even_with_voice_debug_on(
    client: TestClient, tmp_path: Path
) -> None:
    settings.voice_debug = True
    settings.app_env = "production"
    assert client.post("/voice/debug", json=BODY).status_code == 404
    assert not (tmp_path / "debug.log").exists()


def test_it_is_off_by_default(client: TestClient, tmp_path: Path) -> None:
    settings.voice_debug = False
    settings.app_env = "development"
    assert client.post("/voice/debug", json=BODY).status_code == 404
    assert not (tmp_path / "debug.log").exists()


def test_in_development_with_voice_debug_it_logs_events_only(
    client: TestClient, tmp_path: Path
) -> None:
    settings.voice_debug = True
    settings.app_env = "development"
    assert client.post("/voice/debug", json=BODY).status_code == 204
    assert '"kind": "play"' in (tmp_path / "debug.log").read_text(encoding="utf-8")
