"""A failed render says why: the engine's last stderr lines reach the worker log."""

from __future__ import annotations

import logging
import sys
import uuid
from pathlib import Path
from typing import Any

import pytest

from app.video_jobs import worker


def test_the_last_engine_error_lines_are_logged(
    tmp_path: Path, caplog: pytest.LogCaptureFixture
) -> None:
    request = tmp_path / "vj_x.json"
    worker._engine_log_path(request).write_text(
        "\n".join(f"line {i}" for i in range(50)), encoding="utf-8"
    )
    with caplog.at_level(logging.WARNING, logger="yourtutor.worker.vj"):
        worker._log_engine_errors(uuid.uuid4(), request, lines=3)
    text = caplog.text
    assert "line 49" in text and "line 47" in text and "line 46" not in text


def test_no_log_file_or_an_empty_one_logs_nothing(
    tmp_path: Path, caplog: pytest.LogCaptureFixture
) -> None:
    request = tmp_path / "vj_y.json"
    with caplog.at_level(logging.WARNING, logger="yourtutor.worker.vj"):
        worker._log_engine_errors(uuid.uuid4(), request)
        worker._engine_log_path(request).write_text("  \n", encoding="utf-8")
        worker._log_engine_errors(uuid.uuid4(), request)
    assert caplog.text == ""


def test_the_engine_process_writes_its_stderr_to_the_log_file(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    seen: dict[str, Any] = {}

    class _Fake:
        def __init__(self, cmd: list[str], **kwargs: Any) -> None:
            seen.update(kwargs)
            kwargs["stderr"].write(b"boom")

    monkeypatch.setattr(worker.subprocess, "Popen", _Fake)
    monkeypatch.setattr(sys, "platform", "linux")
    request = tmp_path / "vj_z.json"
    worker._popen_engine(tmp_path, request)
    assert worker._engine_log_path(request).read_text() == "boom"
    assert seen["stdout"] is worker.subprocess.DEVNULL
