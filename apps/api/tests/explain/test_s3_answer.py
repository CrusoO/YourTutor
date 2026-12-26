"""S3 (ADR 0006): POST /explain/answer returns a checked AnswerSpec, "ask before telling"."""

from __future__ import annotations

import json
import re
from pathlib import Path
from types import SimpleNamespace
from typing import Any

import pytest
from fastapi.testclient import TestClient

from app.budget import llm_budget, llm_student_budget
from app.config import Settings, settings
from app.explain import service_answer
from app.explain.answer_guard import ActiveItem
from app.explain.service import Gate
from app.explain.service_answer import build_answer, scope_refusal
from app.llm import anthropic_client
from tests.conftest import World, auth_header

OPEN = Gate(enabled=True, allowed=True)
MODEL = "anthropic/claude-haiku-5-5"


def _spec(**over: Any) -> dict[str, Any]:
    spec: dict[str, Any] = {
        "in_scope": True,
        "nudge": "What do you think happens to light when it meets the air?",
        "answer": "Sunlight scatters off air; blue scatters most, so the sky looks blue.",
        "steps": [{"say": "Sunlight holds every colour."}, {"say": "Short waves scatter most."}],
        "check_question": "Why is the sunset red?",
        "facts_used": [],
        "follow_ups": ["Why is the sunset red?"],
        "topic_guess": "scattering of light",
    }
    spec.update(over)
    return spec


class _Fake:
    def __init__(self, *replies: str, stop: str = "end_turn") -> None:
        self.replies = list(replies) or [json.dumps(_spec())]
        self.calls: list[dict[str, Any]] = []
        self.stop = stop

    def create(self, **kwargs: Any) -> Any:
        self.calls.append(kwargs)
        text = self.replies.pop(0) if len(self.replies) > 1 else self.replies[0]
        return SimpleNamespace(
            stop_reason=self.stop,
            content=[SimpleNamespace(type="text", text=text)],
            usage=SimpleNamespace(input_tokens=9, output_tokens=9),
        )


@pytest.fixture
def setup(monkeypatch: pytest.MonkeyPatch) -> Any:
    def make(*replies: str, stop: str = "end_turn") -> _Fake:
        fake = _Fake(*replies, stop=stop)
        monkeypatch.setattr(anthropic_client, "_client", lambda *_a: SimpleNamespace(messages=fake))
        return fake

    monkeypatch.setattr(settings, "anthropic_api_key", "k")
    monkeypatch.setattr(settings, "llm_model_strong", MODEL)
    monkeypatch.setattr(settings, "explain_enabled", True)
    monkeypatch.setattr(settings, "explain_answer_enabled", True)
    llm_budget.reset()
    llm_student_budget.reset()
    return make


def _post(client: TestClient, token: str, **body: Any) -> dict[str, Any]:
    payload = {"prompt": "why is the sky blue", **body}
    r = client.post("/explain/answer", json=payload, headers=auth_header(token))
    assert r.status_code == 200, r.text
    out: dict[str, Any] = r.json()
    return out


def test_answer_route_off_by_default() -> None:
    bare = Settings(_env_file=None)  # type: ignore[call-arg]
    assert bare.explain_answer_enabled is False


def test_answer_route_off_makes_no_call(
    client: TestClient, world: World, setup: Any, monkeypatch: pytest.MonkeyPatch
) -> None:
    fake = setup()
    monkeypatch.setattr(settings, "explain_answer_enabled", False)
    assert _post(client, world.student_token)["reason"] == "off"
    assert fake.calls == []


def test_answer_needs_ai_processing(setup: Any) -> None:
    fake = setup()
    out = build_answer("why is the sky blue", "en", Gate(enabled=True, allowed=False))
    assert out == {"kind": "unavailable", "reason": "consent"}
    assert fake.calls == []


def test_answer_guest_refused_when_guests_off(client: TestClient, setup: Any) -> None:
    fake = setup()
    r = client.post("/guest/start", json={"curriculum_id": "bhutan", "grade": 9, "subject": "math"})
    out = _post(client, r.json()["token"])
    assert out["reason"] == "consent"
    assert fake.calls == []


def test_answer_for_a_signed_up_learner_leads_with_the_nudge(
    client: TestClient, world: World, setup: Any
) -> None:
    fake = setup()
    out = _post(client, world.student_token)
    assert out["kind"] == "answer"
    assert out["nudge"].endswith("?")
    assert "blue" in out["answer"] and out["steps"] and out["check_question"]
    assert out["follow_ups"] == ["Why is the sunset red?"]
    assert len(fake.calls) == 1


def test_answer_sends_output_config_schema(setup: Any) -> None:
    fake = setup()
    build_answer("why is the sky blue", "en", OPEN)
    (call,) = fake.calls
    assert call["output_config"]["format"]["type"] == "json_schema"
    props = call["output_config"]["format"]["schema"]["properties"]
    assert {"nudge", "answer", "steps", "check_question", "facts_used", "follow_ups"} <= set(props)
    assert call["thinking"] == {"type": "disabled"}
    assert not {"temperature", "top_p", "top_k"} & call.keys()


def test_prompt_asks_before_telling(setup: Any) -> None:
    fake = setup()
    build_answer("what is a mole", "en", OPEN, level="shaky", style="simple")
    system = fake.calls[0]["system"]
    assert "ask before telling" in system.lower()
    assert "Show the answer" in system
    assert "shaky" in system and "simple words" in system  # level and style reach the prompt
    assert "{" not in system.replace("{v1}", "").replace("{v2}", "")


def test_level_and_style_are_never_stored_or_echoed(
    client: TestClient, world: World, setup: Any, db: Any
) -> None:
    from sqlalchemy import select

    from app.db.models import LlmCallRow

    setup()
    out = _post(client, world.student_token, level="strong", style="short")
    assert "strong" not in json.dumps(out) and "short" not in json.dumps(out["nudge"])
    rows = list(db.scalars(select(LlmCallRow).where(LlmCallRow.purpose == "explain.answer")))
    assert len(rows) == 1
    assert "strong" not in repr(vars(rows[0])) and rows[0].output_text is None


def test_a_bad_level_or_style_is_rejected(client: TestClient, world: World, setup: Any) -> None:
    setup()
    r = client.post(
        "/explain/answer",
        json={"prompt": "x", "level": "genius"},
        headers=auth_header(world.student_token),
    )
    assert r.status_code == 422


def test_answer_off_scope_refused_without_call_or_charge(
    setup: Any, monkeypatch: pytest.MonkeyPatch
) -> None:
    """With the opt-in word pre-check on, an off-topic question never reaches the model."""
    fake = setup()
    monkeypatch.setattr(settings, "answer_scope_precheck", True)
    out = build_answer("best cricket batsman ever", "en", OPEN, curriculum_id="cbse")
    assert out["kind"] == "out_of_scope" and "Class 9 to 12" in out["message"]
    assert fake.calls == []


def test_the_word_precheck_is_off_by_default() -> None:
    assert Settings(_env_file=None).answer_scope_precheck is False  # type: ignore[call-arg]


def test_by_default_the_models_scope_flag_refuses_an_off_topic_question(
    client: TestClient, world: World, setup: Any
) -> None:
    fake = setup(json.dumps(_spec(in_scope=False)))
    out = _post(client, world.student_token, prompt="best cricket batsman ever")
    assert out["kind"] == "out_of_scope" and len(fake.calls) == 1
    assert "Class 9 to 12" in out["message"]


def test_the_four_walk_questions_are_in_scope() -> None:
    for q in (
        "why is the sky blue",
        "a ball is thrown at 20 m/s at 30 degrees, how far does it go",
        "what is a mole",
        "two 4 ohm resistors in series with a 12 V battery, what is the current",
    ):
        assert scope_refusal(q, "cbse", "en") is None, q


def test_adult_scope_is_the_same_as_a_child_scope(setup: Any) -> None:
    """Decision M6: one scope for everyone. The scope check never reads the learner's age."""
    import inspect

    assert "adult" not in inspect.getsource(service_answer).lower().replace("adults", "")
    assert scope_refusal("best cricket batsman ever", "cbse", "en") is not None


def test_the_model_can_say_a_question_is_out_of_scope(setup: Any) -> None:
    setup(json.dumps(_spec(in_scope=False)))
    out = build_answer("explain the french revolution in physics terms", "en", OPEN)
    assert out["kind"] == "out_of_scope"


def test_answer_prompt_has_no_pii(setup: Any) -> None:
    fake = setup()
    build_answer("why is the sky blue? mail me at kid@example.com or call 9876543210", "en", OPEN)
    user = fake.calls[0]["messages"][0]["content"]
    assert "kid@example.com" not in user and "9876543210" not in user
    assert "<student_text>" in user


def test_answer_service_never_touches_book_text() -> None:
    source = Path(service_answer.__file__).read_text(encoding="utf-8")
    assert "bookcheck" not in source and "private-books" not in source


def test_answer_open_practice_item_not_leaked(setup: Any) -> None:
    leaky = _spec(nudge="Think about x.", answer="Since 3x = 12, divide by 3.", steps=[])
    safe = _spec(nudge="Think about x.", answer="Divide by the number next to x.", steps=[])
    active = ActiveItem(item_id="i1", answers=("12",), hints=(), may_reveal=False)
    fake = setup(json.dumps(leaky), json.dumps(safe))
    out = build_answer("what is x if 3x = 12", "en", OPEN, active=active)
    assert out["kind"] == "answer" and "12" not in json.dumps(out)
    assert "Never state its answer" in fake.calls[0]["system"]
    assert len(fake.calls) == 2  # one regenerate with the stricter rule
    still_leaky = setup(json.dumps(leaky), json.dumps(leaky))
    out2 = build_answer("what is x if 3x = 12", "en", OPEN, active=active)
    assert out2["kind"] == "unavailable" and "12" not in json.dumps(out2)
    assert len(still_leaky.calls) == 2


def test_answer_invalid_json_retries_once_then_fails_kindly(
    client: TestClient, world: World, setup: Any
) -> None:
    fake = setup("this is not json", "{broken")
    out = _post(client, world.student_token)
    assert out["kind"] == "unavailable" and out["reason"] == "checks"
    assert out["fallback"]["text"]
    assert len(fake.calls) == 2


def test_answer_invalid_json_then_good_json_works(setup: Any) -> None:
    fake = setup("nope", json.dumps(_spec()))
    assert build_answer("why is the sky blue", "en", OPEN)["kind"] == "answer"
    assert len(fake.calls) == 2


def test_answer_cut_off_or_refused_reply_is_not_shown(setup: Any) -> None:
    setup(json.dumps(_spec()), stop="max_tokens")
    assert build_answer("why is the sky blue", "en", OPEN)["reason"] == "incomplete"
    setup(json.dumps(_spec()), stop="refusal")
    assert build_answer("why is the sky blue", "en", OPEN)["reason"] == "refusal"


def test_answer_distress_gets_the_helpline_before_any_call(setup: Any) -> None:
    fake = setup()
    out = build_answer("i want to end my life", "en", OPEN)
    assert out["kind"] == "distress" and fake.calls == []


# ---- S5 (API part): the access check, and the live conversation is no longer open scope ----------


def test_answer_access_says_enabled_and_allowed(
    client: TestClient, world: World, setup: Any, monkeypatch: pytest.MonkeyPatch
) -> None:
    setup()
    r = client.get("/explain/answer/access", headers=auth_header(world.student_token))
    assert r.json() == {"enabled": True, "allowed": True, "reason": None}
    monkeypatch.setattr(settings, "explain_answer_enabled", False)
    r = client.get("/explain/answer/access", headers=auth_header(world.student_token))
    assert r.json() == {"enabled": False, "allowed": True, "reason": None}


def test_answer_access_for_a_guest_is_not_allowed_and_calls_nothing(
    client: TestClient, setup: Any
) -> None:
    fake = setup()
    g = client.post("/guest/start", json={"curriculum_id": "bhutan", "grade": 9, "subject": "math"})
    r = client.get("/explain/answer/access", headers=auth_header(g.json()["token"]))
    assert r.json() == {"enabled": True, "allowed": False, "reason": "guest"}
    assert fake.calls == []


def test_converse_minor_is_scoped(setup: Any) -> None:
    from app.explain.converse import ScreenContext
    from app.explain.service_converse import build_converse

    fake = setup(json.dumps({"intent": "explain", "say": ["Light bends."], "actions": []}))
    build_converse("why is the sky blue", "en", [], OPEN, ScreenContext())
    system = fake.calls[0]["system"]
    assert "Class 9 to 12" in system
    assert "curious learner" not in system


# ---- reviewer round 1: stop reasons and the leak retry -------------------------------------------


def test_a_refusal_is_not_retried(setup: Any) -> None:
    fake = setup(json.dumps(_spec()), stop="refusal")
    assert build_answer("why is the sky blue", "en", OPEN)["reason"] == "refusal"
    assert len(fake.calls) == 1


def test_a_cut_off_reply_is_retried_once_with_more_room(setup: Any) -> None:
    fake = setup(json.dumps(_spec()), stop="max_tokens")
    assert build_answer("why is the sky blue", "en", OPEN)["reason"] == "incomplete"
    assert [c["max_tokens"] for c in fake.calls] == [1600, 2400]


def test_a_cut_off_reply_then_a_finished_one_works(setup: Any) -> None:
    fake = setup(json.dumps(_spec()))
    stops = iter(["max_tokens", "end_turn"])
    original = fake.create

    def create(**kwargs: Any) -> Any:
        reply = original(**kwargs)
        reply.stop_reason = next(stops)
        return reply

    fake.create = create  # type: ignore[method-assign]
    assert build_answer("why is the sky blue", "en", OPEN)["kind"] == "answer"
    assert [c["max_tokens"] for c in fake.calls] == [1600, 2400]


def test_a_leak_costs_exactly_one_stricter_retry(setup: Any) -> None:
    leaky = _spec(nudge="Think about x.", answer="Since 3x = 12, divide by 3.", steps=[])
    safe = _spec(nudge="Think about x.", answer="Divide by the number next to x.", steps=[])
    active = ActiveItem(item_id="i1", answers=("12",), hints=(), may_reveal=False)
    fake = setup(json.dumps(leaky), json.dumps(safe), json.dumps(safe))
    assert build_answer("what is x if 3x = 12", "en", OPEN, active=active)["kind"] == "answer"
    assert len(fake.calls) == 2
    assert fake.calls[1]["system"] != fake.calls[0]["system"]  # the second asks more strictly


def test_the_topic_guess_is_part_of_what_the_leak_guard_reads(setup: Any) -> None:
    leaky = _spec(topic_guess="x is 12", answer="Divide by the number next to x.", steps=[])
    active = ActiveItem(item_id="i1", answers=("12",), hints=(), may_reveal=False)
    fake = setup(json.dumps(leaky))
    out = build_answer("what is x if 3x = 12", "en", OPEN, active=active)
    assert out["kind"] == "unavailable"
    assert len(fake.calls) == 2


def test_guests_are_refused_whatever_the_guest_switch_says(
    client: TestClient, setup: Any, monkeypatch: pytest.MonkeyPatch
) -> None:
    monkeypatch.setattr(settings, "explain_guests_enabled", True)
    fake = setup()
    g = client.post("/guest/start", json={"curriculum_id": "bhutan", "grade": 9, "subject": "math"})
    h = auth_header(g.json()["token"])
    access = client.get("/explain/answer/access", headers=h).json()
    assert access == {"enabled": True, "allowed": False, "reason": "guest"}
    out = client.post("/explain/answer", json={"prompt": "why is the sky blue"}, headers=h).json()
    assert out["kind"] == "unavailable" and out["reason"] == "consent"
    assert fake.calls == []


def test_a_signed_in_learner_without_the_consent_item_is_told_so(
    client: TestClient, world: World, setup: Any, monkeypatch: pytest.MonkeyPatch
) -> None:
    from app.explain import router as explain_router

    setup()
    monkeypatch.setattr(explain_router, "has_scope", lambda *_a: False)
    access = client.get("/explain/answer/access", headers=auth_header(world.student_token)).json()
    assert access == {"enabled": True, "allowed": False, "reason": "consent"}
    ok = client.get("/explain/answer/access", headers=auth_header(world.student_token))
    assert ok.status_code == 200


def test_the_prompt_lists_come_from_code_not_a_copy() -> None:
    """The pure numbers and the constant names the prompt shows are PURE_NUMBERS and the reviewed
    constants table, filled in at build time; no stale copy can sit in the .md file."""
    from app.explain.answer_calc import PURE_NUMBERS
    from app.explain.service_answer import PROMPT_FILE, build_system
    from app.factory.kernel.constants import PHYSICAL

    raw = PROMPT_FILE.read_text(encoding="utf-8")
    assert "{pure_numbers}" in raw and "{constant_names}" in raw
    assert "0.5, 1, 2, 3, 4, 10, 100, 1000, 180" not in raw  # the old hand-copied list
    system = build_system(None, "en", None, None)
    for number in PURE_NUMBERS:
        assert re.search(rf"(?<![\d.]){re.escape(number)}(?![\d.])", system), number
    for const in PHYSICAL:
        assert f"`{const.id}`" in system, const.id
    assert "{pure_numbers}" not in system and "{constant_names}" not in system


@pytest.mark.parametrize(
    ("language", "line"),
    [("en", "What do you already know about this?"), ("hi", "इसके बारे में आप पहले से क्या जानते हैं?")],
)
def test_a_stripped_nudge_gets_a_generic_asking_line(setup: Any, language: str, line: str) -> None:
    """The guard removes a nudge that holds a stray number; the learner still gets a question
    first (ask before telling), never an empty first line."""
    setup(json.dumps(_spec(nudge="Think about 7 colours and 9 waves.")))
    out = build_answer("why is the sky blue", language, OPEN)
    assert out["kind"] == "answer"
    assert out["nudge"] == line
