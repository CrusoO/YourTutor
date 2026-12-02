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
    point = [a for a in out["actions"] if a["t"] == "focus_part"]
    assert point == [{"t": "focus_part", "id": "aorta"}]  # the invented part is gone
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


def test_the_tutor_prompt_is_the_conversation_one_not_the_praise_first_socratic_one(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    seen: list[tuple[str, str]] = []
    fake(
        monkeypatch,
        json.dumps({"intent": "explain", "say": ["Carbon links to four things."], "actions": []}),
        seen,
    )
    service_converse.build_converse("explain me organic chemistry", "en", [], ON, SCREEN)
    system = seen[0][0]
    assert "from first principles" in system and "Find the real gap first" in system
    assert "Give a little, then check" in system
    assert "Never open with praise filler" in system
    assert "Start by acknowledging" not in system  # the old praise-first rule is gone
    assert "Nothing you say has been checked" in system  # never claims to be verified


def test_an_explanation_always_ends_by_asking_what_is_unclear(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    fake(
        monkeypatch,
        json.dumps({"intent": "explain", "say": ["Carbon links to four things."], "actions": []}),
    )
    out = service_converse.build_converse("explain carbon", "en", [], ON, SCREEN)
    asks = [a for a in out["actions"] if a["t"] == "ask_back"]
    assert len(asks) == 1 and asks[0]["options"][-1] == "I'm lost"


def test_the_models_own_choices_are_kept_and_other_languages_get_no_english_defaults(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    own = {
        "intent": "explain",
        "say": ["Carbon links to four things."],
        "actions": [{"t": "ask_back", "options": ["A", "B"]}],
    }
    fake(monkeypatch, json.dumps(own))
    out = service_converse.build_converse("explain carbon", "en", [], ON, SCREEN)
    assert [a["options"] for a in out["actions"] if a["t"] == "ask_back"] == [["A", "B"]]
    fake(
        monkeypatch,
        json.dumps({"intent": "explain", "say": ["कार्बन चार से जुड़ता है।"], "actions": []}),
    )
    hindi = service_converse.build_converse("कार्बन समझाओ", "hi", [], ON, SCREEN)
    assert hindi["actions"] == []  # never a machine translation of the English choices


def test_a_greeting_or_small_talk_is_not_followed_by_a_forced_question(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    fake(monkeypatch, json.dumps({"intent": "smalltalk", "say": ["Hello there."], "actions": []}))
    assert service_converse.build_converse("hello", "en", [], ON, SCREEN)["actions"] == []


# ---- drawing: only when asked for, and only when the server has it switched on ----

from app.explain.service_converse import draw_asked  # noqa: E402

DRAW_TURN = json.dumps(
    {
        "intent": "explain",
        "say": ["Here is a rocket."],
        "actions": [{"t": "draw", "topic": "a rocket"}],
    }
)
CAN_DRAW = ScreenContext(can_draw=True)


@pytest.mark.parametrize(
    "question",
    [
        "draw a rocket for me",
        "can you sketch it",
        "show me a diagram",
        "please show me a picture of it",
        "इसे बनाओ",
    ],
)
def test_asking_for_a_drawing_counts(question: str) -> None:
    assert draw_asked(question, [])


def test_a_short_yes_counts_only_straight_after_an_offer_to_draw() -> None:
    offer = [{"role": "assistant", "content": "Would you like me to draw a rocket?"}]
    other = [{"role": "assistant", "content": "A rocket pushes gas out of the back."}]
    assert draw_asked("yes please", offer)
    assert not draw_asked("yes please", other)
    assert not draw_asked(
        "yes please, and also tell me all about the engines and the fuel and the history", offer
    )


def test_a_draw_action_the_learner_did_not_ask_for_is_dropped(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    monkeypatch.setattr(settings, "explain_scene_enabled", True)
    fake(monkeypatch, DRAW_TURN)
    out = service_converse.build_converse("explain how a rocket works", "en", [], ON, CAN_DRAW)
    assert [a for a in out["actions"] if a["t"] == "draw"] == []


def test_a_draw_action_the_learner_asked_for_is_kept(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setattr(settings, "explain_scene_enabled", True)
    fake(monkeypatch, DRAW_TURN)
    out = service_converse.build_converse("please draw that for me", "en", [], ON, CAN_DRAW)
    assert [a for a in out["actions"] if a["t"] == "draw"] == [{"t": "draw", "topic": "a rocket"}]


def test_when_the_server_has_drawing_off_the_model_is_told_and_a_draw_action_is_dropped(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    monkeypatch.setattr(settings, "explain_scene_enabled", False)
    seen: list[tuple[str, str]] = []
    fake(monkeypatch, DRAW_TURN, seen)
    out = service_converse.build_converse("please draw that for me", "en", [], ON, CAN_DRAW)
    assert "Drawing a new picture is not available" in seen[0][0]
    assert [a for a in out["actions"] if a["t"] == "draw"] == []
