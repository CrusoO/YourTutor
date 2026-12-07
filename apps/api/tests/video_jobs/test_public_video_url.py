"""A finished video can be served from object storage: the owner is redirected to its address."""

from __future__ import annotations

import uuid
from types import SimpleNamespace
from typing import Any

import pytest
from fastapi import HTTPException

from app.config import settings
from app.video_jobs import router
from app.video_jobs.files import public_video_url


def test_the_address_is_built_from_a_https_base_and_a_plain_folder_name() -> None:
    assert (
        public_video_url("https://videos.example.com/jobs/", "abc123")
        == "https://videos.example.com/jobs/abc123/lesson.mp4"
    )


@pytest.mark.parametrize(
    ("base", "name"),
    [
        ("", "abc"),
        ("http://videos.example.com", "abc"),  # not https
        ("https://videos.example.com", "../etc"),
        ("https://videos.example.com", "a/b"),
        ("https://videos.example.com", ""),
        ("https://videos.example.com", "x" * 65),
    ],
)
def test_anything_unsafe_gives_no_address(base: str, name: str) -> None:
    assert public_video_url(base, name) is None


def _row(status: str = "done", path: str | None = r"C:\engine\dist\jobs\abc-123") -> Any:
    return SimpleNamespace(id=uuid.uuid4(), status=status, result_path=path, request_json={})


def _serve(monkeypatch: pytest.MonkeyPatch, row: Any) -> Any:
    monkeypatch.setattr(router, "_job_or_404", lambda db, job_id: row)
    monkeypatch.setattr(router, "_require_owner", lambda actor, job: None)
    return router.serve_lesson_mp4(row.id, None, None)  # type: ignore[arg-type]


def test_the_owner_is_redirected_to_the_stored_copy(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setattr(settings, "video_public_base_url", "https://cdn.example.com/v")
    out = _serve(monkeypatch, _row())
    assert out.status_code == 307
    assert out.headers["location"] == "https://cdn.example.com/v/abc-123/lesson.mp4"
    assert out.headers["cache-control"] == "private, no-store"


def test_a_job_that_is_not_done_is_never_redirected(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setattr(settings, "video_public_base_url", "https://cdn.example.com/v")
    with pytest.raises(HTTPException) as err:
        _serve(monkeypatch, _row(status="running"))
    assert err.value.status_code == 404


def test_without_a_base_address_the_local_file_path_is_used(
    monkeypatch: pytest.MonkeyPatch, tmp_path: Any
) -> None:
    monkeypatch.setattr(settings, "video_public_base_url", "")
    monkeypatch.setattr(settings, "engine_jobs_dir", str(tmp_path))
    (tmp_path / "abc-123").mkdir()
    (tmp_path / "abc-123" / "lesson.mp4").write_bytes(b"x")
    out = _serve(monkeypatch, _row())
    assert out.path == str(tmp_path / "abc-123" / "lesson.mp4")
