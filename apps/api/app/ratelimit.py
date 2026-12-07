"""A per-address request limit in front of the API (config/limits.yaml).

A sliding window held in this process: enough to stop a single client hammering an endpoint, not a
replacement for a gateway in front of several API processes.

A request that carries a session token is counted against that session (so a class of students
behind one school or hostel address each get their own allowance), and also against the address
at `address_multiplier` times the limit, which keeps invented tokens from avoiding the limit.
A request with no token is counted against its address alone, as before.

The OTP, PIN and guest-start limits stay where they are, in the database.
Over the limit the answer is 429 with `Retry-After`.
"""

from __future__ import annotations

import hashlib
import time
from collections import defaultdict, deque
from collections.abc import Mapping
from dataclasses import dataclass
from functools import lru_cache

import yaml

from app.registries.paths import config_dir


@dataclass(frozen=True)
class Limits:
    window: int
    default: int
    groups: tuple[tuple[str, int], ...]
    exempt: tuple[str, ...]
    address_multiplier: int = 1

    def for_path(self, path: str) -> tuple[str, int] | None:
        if path in self.exempt:
            return None
        for prefix, limit in self.groups:
            if path.startswith(prefix):
                return prefix, limit
        return "*", self.default


@lru_cache(maxsize=1)
def load_limits() -> Limits:
    data = yaml.safe_load((config_dir() / "limits.yaml").read_text(encoding="utf-8"))
    return Limits(
        window=int(data["window_seconds"]),
        default=int(data["default"]),
        groups=tuple((str(g["prefix"]), int(g["limit"])) for g in data.get("groups", [])),
        exempt=tuple(str(x) for x in data.get("exempt", [])),
        address_multiplier=max(1, int(data.get("address_multiplier", 1))),
    )


class Limiter:
    def __init__(self, limits: Limits | None = None) -> None:
        self.limits = limits or load_limits()
        self.hits: dict[tuple[str, str], deque[float]] = defaultdict(deque)

    def check(
        self, client: str, path: str, now: float | None = None, session: str | None = None
    ) -> int | None:
        """None when allowed; otherwise the seconds to wait.

        With a `session` (a hash of its token) the session gets the normal limit and the address
        gets `address_multiplier` times that; without one the address gets the normal limit."""
        rule = self.limits.for_path(path)
        if rule is None:
            return None
        group, limit = rule
        moment = time.monotonic() if now is None else now
        if session is None:
            return self._count((client, group), limit, moment)
        wait = self._count(("s:" + session, group), limit, moment)
        if wait is not None:
            return wait
        return self._count(("a:" + client, group), limit * self.limits.address_multiplier, moment)

    def _count(self, key: tuple[str, str], limit: int, moment: float) -> int | None:
        queue = self.hits[key]
        while queue and moment - queue[0] >= self.limits.window:
            queue.popleft()
        if len(queue) >= limit:
            return max(1, int(self.limits.window - (moment - queue[0])))
        queue.append(moment)
        return None

    def reset(self) -> None:
        self.hits.clear()


def session_key(headers: Mapping[str, str]) -> str | None:
    """A short hash of the bearer token, or None when the request has none."""
    scheme, _, token = headers.get("authorization", "").partition(" ")
    token = token.strip()
    if scheme.lower() != "bearer" or not token:
        return None
    return hashlib.sha256(token.encode()).hexdigest()[:16]


limiter = Limiter()
