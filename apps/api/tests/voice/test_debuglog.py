"""The voice diagnostics log: off by default, never text, bounded."""

from __future__ import annotations

import json
from pathlib import Path

from app.voice.debuglog import DebugLog


def test_it_is_off_without_a_path_and_writes_nothing(tmp_path: Path) -> None:
    log = DebugLog(None)
    assert not log.enabled
    log.write("page", "play", "ok")  # no error, no file
    assert list(tmp_path.iterdir()) == []


def test_it_appends_one_json_line_per_event(tmp_path: Path) -> None:
    path = tmp_path / "logs" / "debug.log"
    log = DebugLog(path)
    log.write("page", "audio", "play() rejected: NotAllowedError", "Chrome/131")
    log.write("server", "speak", "200 bytes=94124 chars=57 ms=1800")
    rows = [json.loads(line) for line in path.read_text(encoding="utf-8").splitlines()]
    assert [r["kind"] for r in rows] == ["audio", "speak"]
    assert (
        rows[0]["detail"] == "play() rejected: NotAllowedError" and rows[0]["agent"] == "Chrome/131"
    )
    assert "agent" not in rows[1]
    assert rows[0]["at"].endswith("+00:00")


def test_long_values_are_cut(tmp_path: Path) -> None:
    log = DebugLog(tmp_path / "d.log")
    log.write("a" * 50, "k" * 100, "d" * 1000, "u" * 500)
    row = json.loads((tmp_path / "d.log").read_text(encoding="utf-8"))
    assert (
        len(row["src"]) == 12
        and len(row["kind"]) == 40
        and len(row["detail"]) == 300
        and len(row["agent"]) == 120
    )
