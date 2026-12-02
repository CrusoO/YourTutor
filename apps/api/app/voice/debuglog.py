"""A local diagnostics log for the voice chain, for finding out why a learner cannot hear Brownie.

Off unless VOICE_DEBUG=true, and never in production. It records event names, status codes, error
types and timings only. It never records what anyone said or typed, or what Brownie said: callers
pass a kind and a short technical detail, and the length of a line, not the line.
"""

from __future__ import annotations

import json
import threading
from datetime import UTC, datetime
from pathlib import Path


class DebugLog:
    def __init__(self, path: Path | None) -> None:
        self.path = path
        self._lock = threading.Lock()

    @property
    def enabled(self) -> bool:
        return self.path is not None

    def write(self, source: str, kind: str, detail: str = "", agent: str = "") -> None:
        if self.path is None:
            return
        row = {
            "at": datetime.now(UTC).isoformat(timespec="milliseconds"),
            "src": source[:12],
            "kind": kind[:40],
            "detail": detail[:300],
        }
        if agent:
            row["agent"] = agent[:120]
        with self._lock:
            self.path.parent.mkdir(parents=True, exist_ok=True)
            with self.path.open("a", encoding="utf-8") as f:
                f.write(json.dumps(row, ensure_ascii=False) + "\n")
