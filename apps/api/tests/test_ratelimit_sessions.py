"""One school or hostel address, many students: each session gets its own allowance."""

from __future__ import annotations

from app.ratelimit import Limiter, Limits, session_key


def _limiter(multiplier: int = 4) -> Limiter:
    return Limiter(Limits(60, 100, (("/explain", 2),), ("/health",), multiplier))


def test_students_behind_one_address_do_not_use_each_others_allowance() -> None:
    lim = _limiter()
    for student in ("a", "b"):
        assert lim.check("1.1.1.1", "/explain/x", 0.0, session=student) is None
        assert lim.check("1.1.1.1", "/explain/x", 0.1, session=student) is None
    assert lim.check("1.1.1.1", "/explain/x", 0.2, session="a") is not None  # a is over its own 2


def test_invented_tokens_still_hit_the_address_backstop() -> None:
    lim = _limiter(multiplier=4)  # address allows 2 x 4 = 8
    results = [lim.check("2.2.2.2", "/explain/x", 0.0, session=f"fake{i}") for i in range(10)]
    assert results[:8] == [None] * 8
    assert results[8] is not None and results[9] is not None


def test_a_request_without_a_token_is_counted_by_address_alone() -> None:
    lim = _limiter()
    results = [lim.check("3.3.3.3", "/explain/x", 0.0) for _ in range(3)]
    assert results[:2] == [None, None] and results[2] is not None
    # signed-in traffic from the same address does not eat the signed-out allowance
    assert lim.check("3.3.3.3", "/explain/x", 0.0, session="s") is None


def test_the_session_key_is_a_hash_and_only_for_bearer_tokens() -> None:
    key = session_key({"authorization": "Bearer secret-token"})
    assert key is not None and "secret" not in key and len(key) == 16
    assert session_key({"authorization": "Basic abc"}) is None
    assert session_key({}) is None
    assert session_key({"authorization": "Bearer "}) is None


def test_exempt_paths_are_never_limited() -> None:
    lim = _limiter()
    assert all(lim.check("4.4.4.4", "/health", 0.0, session="s") is None for _ in range(500))
