"""The local-walk fake model (ADR 0006 walk): canned, no network, and refused in production."""

from __future__ import annotations

import json

import pytest

from app.config import DEV_ONLY_FLAGS, Settings, production_flag_errors
from app.explain.answer_check import check_spec
from app.explain.answer_spec import parse_answer
from app.explain.service import Gate
from app.explain.service_answer import build_answer
from app.llm import anthropic_client
from app.llm.dev_fake import canned


def test_the_switch_is_dev_only_and_off_by_default() -> None:
    assert "dev_fake_model" in DEV_ONLY_FLAGS
    assert Settings(_env_file=None).dev_fake_model is False  # type: ignore[call-arg]
    prod = Settings(_env_file=None, app_env="production", dev_fake_model=True)  # type: ignore[call-arg]
    assert production_flag_errors(prod) == ["DEV_FAKE_MODEL"]


def test_with_the_switch_on_the_client_makes_no_network_call(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    monkeypatch.setattr(anthropic_client.settings, "dev_fake_model", True)
    anthropic_client._client.cache_clear()
    try:
        client = anthropic_client._client("k", 5.0)
        out = client.messages.create(
            messages=[{"role": "user", "content": "what is a mole"}],
            output_config={"format": {"type": "json_schema"}},
        )
        assert parse_answer(out.content[0].text) is not None
    finally:
        anthropic_client._client.cache_clear()


@pytest.mark.parametrize(
    ("question", "needle"),
    [
        ("a ball is thrown at 20 m/s at 30 degrees, how far does it go", "m"),
        ("two 4 ohm resistors in series with a 12 V battery, what is the current", "1.5"),
    ],
)
def test_the_numeric_canned_answers_pass_the_real_number_check(question: str, needle: str) -> None:
    spec = parse_answer(json.dumps(canned(question)))
    assert spec is not None
    checked = check_spec(spec, question, set())
    assert checked is not None and not checked.numbers_unchecked
    assert needle in checked.answer


@pytest.mark.parametrize(
    "question",
    [
        "a ball is thrown at 20 m/s at 30 degrees, how far does it go",
        "two 4 ohm resistors in series with a 12 V battery, what is the current",
    ],
)
def test_the_canned_second_solve_agrees_with_the_canned_answer(
    question: str, monkeypatch: pytest.MonkeyPatch
) -> None:
    monkeypatch.setattr(anthropic_client.settings, "dev_fake_model", True)
    monkeypatch.setattr(anthropic_client.settings, "anthropic_api_key", "k")
    monkeypatch.setattr(anthropic_client.settings, "llm_model_strong", "anthropic/claude-haiku-5-5")
    anthropic_client._client.cache_clear()
    try:
        out = build_answer(question, "en", Gate(enabled=True, allowed=True))
        assert out["kind"] == "answer" and out["answer"] and not out["numbers_unchecked"]
    finally:
        anthropic_client._client.cache_clear()
