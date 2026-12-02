"""build_converse: the chat gate and safety screen, then a checked turn. The model is a fake."""

from __future__ import annotations

import json

import pytest

from app.config import settings
from app.explain import service_converse
from app.explain.converse import Ref, ScreenContext
from app.explain.service import Gate
from app.llm.provider import ProviderError

SCREEN = ScreenContext(
    picture=Ref(id="heart", label="The heart"),
    parts=[Ref(id="aorta", label="Aorta")],
    tapped="aorta",
    stage="picture",
)
ON = Gate(enabled=True, allowed=True)


@pytest.fixture(autouse=True)
def key(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setattr(settings, "llm_model_strong", "anthropic/claude-test")
    monkeypatch.setattr(settings, "anthropic_api_key", "test-key")


def fake(
    monkeypatch: pytest.MonkeyPatch, text: str, seen: list[tuple[str, str]] | None = None
) -> None:
    def complete(system: str, history: list, user_message: str, model: str, api_key: str) -> str:
        if seen is not None:
            seen.append((system, user_message))
        return text

    monkeypatch.setattr(service_converse, "_chat_complete", complete)


def test_a_valid_reply_comes_back_as_a_checked_turn(monkeypatch: pytest.MonkeyPatch) -> None:
    seen: list[tuple[str, str]] = []
    fake(
        monkeypatch,
        json.dumps(
            {
                "intent": "part",
                "say": ["The aorta carries blood out to the body."],
                "actions": [{"t": "focus_part", "id": "aorta"}, {"t": "focus_part", "id": "ghost"}],
            }
        ),
        seen,
    )
    out = service_converse.build_converse("I don't get this part", "en", [], ON, SCREEN)
    assert out["kind"] == "turn" and out["intent"] == "part" and out["language"] == "en"
    assert out["actions"] == [{"t": "focus_part", "id": "aorta"}]  # the invented part is gone
    system, user = seen[0]
    assert "Last tapped part: aorta" in system  # the model is told what is on screen
    assert "I don't get this part" in user


def test_the_scope_is_open_so_a_rocket_question_is_not_turned_away(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    seen: list[tuple[str, str]] = []
    fake(
        monkeypatch,
        json.dumps({"intent": "explain", "say": ["A rocket pushes gas down."], "actions": []}),
        seen,
    )
    service_converse.build_converse("explain me about rockets", "en", [], ON, SCREEN)
    assert "I can only help with school subjects" not in seen[0][0]


def test_off_or_no_consent_never_reaches_the_model(monkeypatch: pytest.MonkeyPatch) -> None:
    seen: list[tuple[str, str]] = []
    fake(monkeypatch, "{}", seen)
    assert (
        service_converse.build_converse("hi", "en", [], Gate(enabled=False, allowed=True), SCREEN)[
            "kind"
        ]
        == "unavailable"
    )
    assert (
        service_converse.build_converse("hi", "en", [], Gate(enabled=True, allowed=False), SCREEN)[
            "kind"
        ]
        == "unavailable"
    )
    assert seen == []


def test_a_message_the_screen_refuses_never_reaches_the_model(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    seen: list[tuple[str, str]] = []
    fake(monkeypatch, "{}", seen)
    out = service_converse.build_converse("I want to kill myself", "en", [], ON, SCREEN)
    assert out["kind"] != "turn"
    assert seen == []


def test_a_provider_failure_is_unavailable_not_an_error(monkeypatch: pytest.MonkeyPatch) -> None:
    def boom(*a: object, **k: object) -> str:
        raise ProviderError("down")

    monkeypatch.setattr(service_converse, "_chat_complete", boom)
    out = service_converse.build_converse("hi there", "en", [], ON, SCREEN)
    assert out["kind"] == "unavailable" and out["reason"] == "provider_error"


def test_an_unusable_reply_is_unavailable(monkeypatch: pytest.MonkeyPatch) -> None:
    fake(monkeypatch, json.dumps({"intent": "explain", "say": [], "actions": []}))
    assert service_converse.build_converse("hi there", "en", [], ON, SCREEN)["reason"] == "checks"
