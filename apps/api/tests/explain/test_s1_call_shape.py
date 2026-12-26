"""S1 (ADR 0006): the Haiku 5.5 call shape: thinking off on short routes, cut-off and refused
replies are never shown, and every explain call leaves a tokens-only llm_calls row."""

from __future__ import annotations

from types import SimpleNamespace
from typing import Any

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.config import settings
from app.db.models import LlmCallRow
from app.explain import service_chat
from app.explain.service import Gate
from app.llm import anthropic_client
from tests.conftest import World, auth_header

OPEN = Gate(enabled=True, allowed=True)
MODEL = "anthropic/claude-haiku-5-5"


class _Messages:
    def __init__(self, stop: str = "end_turn", blocks: list[Any] | None = None) -> None:
        self.calls: list[dict[str, Any]] = []
        self.stop = stop
        self.blocks = blocks or [SimpleNamespace(type="text", text="What do you notice first?")]

    def create(self, **kwargs: Any) -> Any:
        self.calls.append(kwargs)
        return SimpleNamespace(
            stop_reason=self.stop,
            content=self.blocks,
            usage=SimpleNamespace(input_tokens=11, output_tokens=6),
        )


@pytest.fixture
def messages(monkeypatch: pytest.MonkeyPatch) -> _Messages:
    fake = _Messages()
    monkeypatch.setattr(anthropic_client, "_client", lambda *_a: SimpleNamespace(messages=fake))
    monkeypatch.setattr(settings, "anthropic_api_key", "k")
    monkeypatch.setattr(settings, "llm_model_strong", MODEL)
    monkeypatch.setattr(settings, "explain_enabled", True)
    return fake


def test_chat_sends_thinking_disabled(messages: _Messages) -> None:
    out = service_chat.build_chat("what is slope", "en", [], OPEN)
    assert out["kind"] == "reply"
    (call,) = messages.calls
    assert call["thinking"] == {"type": "disabled"}
    assert not {"temperature", "top_p", "top_k"} & call.keys()


def test_max_tokens_stop_is_not_shown(messages: _Messages) -> None:
    messages.stop = "max_tokens"
    messages.blocks = [SimpleNamespace(type="text", text="Slope is the rise over")]
    out = service_chat.build_chat("what is slope", "en", [], OPEN)
    assert out == {"kind": "unavailable", "reason": "incomplete"}


def test_refusal_stop_gives_kind_line(
    client: TestClient, world: World, messages: _Messages
) -> None:
    messages.stop = "refusal"
    messages.blocks = []
    r = client.post(
        "/explain/chat", json={"prompt": "what is slope"}, headers=auth_header(world.student_token)
    )
    body = r.json()
    assert body["kind"] == "unavailable" and body["reason"] == "refusal"
    assert body["fallback"]["text"]  # the authored kind line, never an empty reply


def test_thinking_block_first_is_ignored(messages: _Messages) -> None:
    messages.blocks = [
        SimpleNamespace(type="thinking", thinking="hmm"),
        SimpleNamespace(type="text", text="Look at the rise."),
    ]
    out = service_chat.build_chat("what is slope", "en", [], OPEN)
    assert out["text"] == "Look at the rise."


def test_effort_goes_in_output_config(monkeypatch: pytest.MonkeyPatch) -> None:
    fake = _Messages()
    monkeypatch.setattr(anthropic_client, "_client", lambda *_a: SimpleNamespace(messages=fake))
    anthropic_client.complete(
        "S", [{"role": "user", "content": "x"}], "claude-haiku-5-5", "k",
        max_tokens=50, timeout_s=5.0, effort="low",
    )  # fmt: skip
    assert fake.calls[0]["output_config"] == {"effort": "low"}


def test_explain_call_records_tokens_not_text(
    client: TestClient, world: World, db: Session, messages: _Messages
) -> None:
    r = client.post(
        "/explain/chat",
        json={"prompt": "what is slope of a line"},
        headers=auth_header(world.student_token),
    )
    assert r.json()["kind"] == "reply"
    rows = list(db.scalars(select(LlmCallRow).where(LlmCallRow.purpose == "explain.chat")))
    assert len(rows) == 1
    row = rows[0]
    assert (row.model, row.tokens_in, row.tokens_out) == (MODEL, 11, 6)
    assert row.output_text is None and row.sampled is False
    assert "slope" not in repr([row.failure_codes, row.skip_reason, row.prompt_version])


def test_stream_sends_thinking_disabled_and_cut_off_stream_raises(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    seen: dict[str, Any] = {}

    class _S:
        text_stream = iter(["Think. "])

        def __enter__(self) -> _S:
            return self

        def __exit__(self, *_a: Any) -> None:
            return None

        def get_final_message(self) -> Any:
            return SimpleNamespace(stop_reason="max_tokens")

    def stream(**kwargs: Any) -> _S:
        seen.update(kwargs)
        return _S()

    monkeypatch.setattr(
        anthropic_client,
        "_client",
        lambda *_a: SimpleNamespace(messages=SimpleNamespace(stream=stream)),
    )
    from app.llm.provider import ProviderError

    with pytest.raises(ProviderError, match="max_tokens"):
        list(
            anthropic_client.stream_text(
                "S", [{"role": "user", "content": "x"}], "m", "k", max_tokens=50, timeout_s=5.0
            )
        )
    assert seen["thinking"] == {"type": "disabled"}
