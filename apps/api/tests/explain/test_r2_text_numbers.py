"""Round 2 (ADR 0006): a number in model-written text that our code did not compute is removed, on
every route that shows model prose. One set of tests per route. No label is shown instead."""

from __future__ import annotations

import json
from collections.abc import Iterator
from typing import Any

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.config import settings
from app.db.models import GroupLessonRow
from app.explain import service_chat, service_converse
from app.explain import service_lesson as sl
from app.explain import service_scene as ss
from app.explain.chat_stream import stream_reply
from app.explain.service import Gate, explain
from app.explain.service_chat import ChatCall, build_chat
from app.explain.service_converse import build_converse
from app.explain.story import build_story, scrub_scene
from app.explain.text_numbers import numbers_of, scrub_lines, scrub_text, strings_with_stray
from app.llm.provider import FakeProvider
from tests.conftest import World, auth_header
from tests.groups.test_service import blocks as group_blocks

OPEN = Gate(enabled=True, allowed=True)


@pytest.fixture(autouse=True)
def key(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setattr(settings, "llm_model_strong", "anthropic/claude-test")
    monkeypatch.setattr(settings, "anthropic_api_key", "test-key")


# ---- the helper ----------------------


def test_numbers_the_learner_typed_are_allowed_and_others_are_dropped() -> None:
    allowed = numbers_of("a rod is 12 cm and 5 cm")
    assert scrub_text("It is 12 cm. That is 17 inches. Done.", allowed) == "It is 12 cm. Done."


def test_list_marks_and_line_breaks_are_kept_and_a_list_mark_is_not_a_number() -> None:
    text = "1. First idea.\n2. It is 99 units.\n\n3. Last idea."
    assert scrub_text(text, set()) == "1. First idea.\n\n3. Last idea."


def test_spelled_numbers_from_eleven_up_count_but_small_words_do_not() -> None:
    assert (
        scrub_text("There are two kinds. There are forty kinds.", set()) == "There are two kinds."
    )


def test_signs_fractions_and_glued_digits_count() -> None:
    for text in ("It is -12 A.", "It is ½ A.", "It is Ans48 A.", "It is .5 A."):
        assert scrub_text(text, set()) == "", text


def test_formulas_and_variables_are_not_numbers() -> None:
    assert scrub_text("Water is H2O and x1 is a name.", set()) == "Water is H2O and x1 is a name."


def test_scrub_lines_drops_a_line_with_nothing_left() -> None:
    assert scrub_lines(["It is 99.", "Fine."], set()) == ["Fine."]


def test_strings_with_stray_names_the_fields() -> None:
    data = {"title": "Rain", "items": [{"label": "ok", "meaning": "Heats to 100 C."}], "id": "p9"}
    assert strings_with_stray(data, set()) == ["items[0].meaning"]


# ---- /explain/chat: a whole reply ----------------------


def _chat(monkeypatch: pytest.MonkeyPatch, text: str) -> None:
    monkeypatch.setattr(service_chat, "_chat_complete", lambda *a: text)


def test_chat_reply_drops_a_sentence_with_an_unchecked_number(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    _chat(monkeypatch, "A rod of 12 cm is short. It weighs 340 grams. Try measuring it.")
    out = build_chat("a rod of 12 cm, is it long", "en", [], OPEN)
    assert out["kind"] == "reply" and out["text"] == "A rod of 12 cm is short. Try measuring it."


def test_chat_reply_allows_numbers_from_earlier_learner_turns(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    _chat(monkeypatch, "So the 7 you said earlier still holds.")
    history = [{"role": "user", "content": "I got 7"}, {"role": "assistant", "content": "Why 99?"}]
    out = build_chat("is that right", "en", history, OPEN)
    assert out["text"] == "So the 7 you said earlier still holds."


def test_chat_reply_numbers_the_model_said_earlier_are_not_allowed(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    _chat(monkeypatch, "As I said, 99 is the answer. Check your working.")
    history = [{"role": "assistant", "content": "It is 99."}]
    out = build_chat("is that right", "en", history, OPEN)
    assert out["text"] == "Check your working."


def test_chat_reply_with_nothing_left_is_the_kind_line_not_a_label(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    _chat(monkeypatch, "It is 340 grams. It is 12 metres.")
    out = build_chat("tell me", "en", [], OPEN)
    assert out["kind"] == "unavailable" and out["reason"] == "checks"


# ---- /explain/chat/stream: scanned a sentence at a time, before it is sent


class Wire:
    def __init__(self, pieces: list[str]) -> None:
        self.pieces = pieces

    def __call__(self, *_a: Any) -> Iterator[str]:
        yield from self.pieces


def test_a_streamed_sentence_with_a_stray_number_is_never_sent(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    monkeypatch.setattr(
        service_chat, "_chat_stream", Wire(["It is 12 cm. ", "It weighs 340 g. ", "Done."])
    )
    call = ChatCall("sys", [], "a rod of 12 cm", "anthropic/test", "key", "en")
    events = list(stream_reply(call, None))
    deltas = [e["text"] for e in events if e["type"] == "delta"]
    assert "".join(deltas) == "It is 12 cm. Done."
    assert "340" not in json.dumps(events)
    assert events[-1]["result"]["text"] == "It is 12 cm. Done."


def test_a_stream_of_only_unchecked_sentences_ends_on_the_kind_line(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    monkeypatch.setattr(service_chat, "_chat_stream", Wire(["It weighs 340 g."]))
    call = ChatCall("sys", [], "tell me", "anthropic/test", "key", "en")
    events = list(stream_reply(call, None))
    assert [e["type"] for e in events] == ["final"]
    assert events[0]["result"]["kind"] == "unavailable"


# ---- /explain/converse ----------------------


def test_converse_drops_a_spoken_sentence_with_an_unchecked_number(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    turn = {
        "intent": "explain",
        "say": ["The valve is 12 mm wide.", "It opens one way."],
        "actions": [],
    }
    monkeypatch.setattr(service_converse, "_chat_complete", lambda *a: json.dumps(turn))
    from app.explain.converse import ScreenContext

    out = build_converse("what does the valve do", "en", [], OPEN, ScreenContext())
    assert out["kind"] == "turn" and out["say"] == ["It opens one way."]


def test_converse_with_nothing_sayable_left_is_unavailable(monkeypatch: pytest.MonkeyPatch) -> None:
    turn = {"intent": "explain", "say": ["It is 340 g."], "actions": []}
    monkeypatch.setattr(service_converse, "_chat_complete", lambda *a: json.dumps(turn))
    from app.explain.converse import ScreenContext

    out = build_converse("what does the valve do", "en", [], OPEN, ScreenContext())
    assert out["kind"] == "unavailable"


def test_converse_allows_a_number_that_is_on_the_screen(monkeypatch: pytest.MonkeyPatch) -> None:
    from app.explain.converse import Ref, ScreenContext

    screen = ScreenContext(picture=Ref(id="heart", label="Chamber 4 of the heart"), stage="picture")
    turn = {"intent": "explain", "say": ["Chamber 4 pumps out."], "actions": []}
    monkeypatch.setattr(service_converse, "_chat_complete", lambda *a: json.dumps(turn))
    out = build_converse("what is this", "en", [], OPEN, screen)
    assert out["say"] == ["Chamber 4 pumps out."]


# ---- the written explanation ----------------------


def test_the_written_explanation_drops_a_sentence_with_an_unchecked_number() -> None:
    text = (
        "# Rain\n## How\nWater rises. It is 3000 metres high. Clouds form.\n"
        "## Why\nCool air sinks.\n## End\nRain falls."
    )
    out = explain("how does rain form", "en", OPEN, FakeProvider([text]), "m")
    assert out["kind"] == "explanation"
    body = " ".join(s["body"] for s in out["sections"])
    assert "3000" not in body and "Water rises." in body and "Clouds form." in body


# ---- the interactive lesson ----------------------


def _lesson(explain_text: str = "Light scatters. Air is 78 percent nitrogen.") -> dict[str, Any]:
    return {
        "level": "school",
        "objectives": ["see why"],
        "blocks": [
            {"kind": "hook", "text": "Look up. It is 4 pm.", "question": "Why is it blue?"},
            {
                "kind": "predict",
                "prompt": "What happens to blue light?",
                "options": ["It scatters", "It stops"],
                "correct": 0,
                "reveal_after": "It scatters in 99 directions.",
            },
            {"kind": "explain", "text": explain_text},
            {
                "kind": "check",
                "question": "Which colour scatters most?",
                "options": ["red", "blue", "green", "yellow"],
                "correct": 1,
                "feedback_per_option": ["No.", "Yes, 450 nm.", "No.", "No."],
                "hint_ladder": ["Think.", "Short waves.", "Blue."],
            },
            {
                "kind": "recap",
                "three_bullets": [
                    "Air scatters light.",
                    "Blue is 10 times more.",
                    "Sunsets are red.",
                ],
                "spaced_review_question": "Why red at sunset?",
            },
        ],
    }


def test_lesson_text_loses_sentences_with_unchecked_numbers() -> None:
    out = sl.build_lesson(
        "why is the sky blue", "en", OPEN, FakeProvider([json.dumps(_lesson())]), "m"
    )
    assert out["kind"] == "lesson"
    dumped = json.dumps(out["blocks"])
    for stray in ("78", "99", "450", "10 times", "4 pm"):
        assert stray not in dumped, stray
    explain_block = next(b for b in out["blocks"] if b["kind"] == "explain")
    assert explain_block["text"] == "Light scatters."
    hook = out["blocks"][0]
    assert hook["text"] == "Look up." or hook["text"] == ""  # the hook keeps its checked part


def test_lesson_keeps_numbers_the_learner_typed() -> None:
    q = "why is light 450 nm blue at 4 pm"
    out = sl.build_lesson(
        q, "en", OPEN, FakeProvider([json.dumps(_lesson("It is 450 nm. It is 4 pm."))]), "m"
    )
    dumped = json.dumps(out["blocks"])
    assert "450" in dumped and "4 pm" in dumped


def test_a_quiz_option_with_a_number_nobody_checked_drops_the_block() -> None:
    data = _lesson()
    data["blocks"].insert(
        4,
        {
            "kind": "check",
            "question": "Which fact is true about air?",
            "options": ["78 percent nitrogen", "21 percent nitrogen", "50 percent", "1 percent"],
            "correct": 0,
            "feedback_per_option": ["", "", "", ""],
            "hint_ladder": ["a", "b", "c"],
        },
    )
    out = sl.build_lesson("why is the sky blue", "en", OPEN, FakeProvider([json.dumps(data)]), "m")
    assert out["kind"] == "lesson"
    assert all("nitrogen" not in json.dumps(b) for b in out["blocks"])


def _sum_quiz(options: list[str], correct: int) -> dict[str, Any]:
    return {
        "kind": "check",
        "question": "What is 12 + 5?",
        "options": options,
        "correct": correct,
        "feedback_per_option": ["No.", "No.", "Yes, 17.", "No."],
        "hint_ladder": ["Add.", "Count up.", "Seventeen."],
    }


def test_a_verified_quiz_keeps_the_question_and_the_correct_option() -> None:
    data = _lesson()
    data["blocks"][3] = _sum_quiz(["12", "5", "17", "none of these"], 2)
    out = sl.build_lesson("sums please", "en", OPEN, FakeProvider([json.dumps(data)]), "m")
    quiz = next(b for b in out["blocks"] if b["kind"] == "check")
    assert quiz["verified"] is True and quiz["options"][2] == "17"
    assert quiz["feedback_per_option"][2] == "Yes, 17."


def test_a_verified_quiz_with_made_up_wrong_numbers_is_dropped() -> None:
    data = _lesson()
    data["blocks"][3] = _sum_quiz(["15", "16", "17", "18"], 2)  # 15, 16 and 18 are the model's
    out = sl.build_lesson("sums please", "en", OPEN, FakeProvider([json.dumps(data)]), "m")
    assert all(b["kind"] != "check" for b in out["blocks"])


def test_the_opening_and_the_rest_are_scrubbed_too() -> None:
    opening = {"blocks": _lesson()["blocks"][:2]}
    out = sl.build_opening(
        "why is the sky blue", "en", OPEN, FakeProvider([json.dumps(opening)]), "m"
    )
    assert out["kind"] == "opening" and "99" not in json.dumps(out["blocks"])
    rest = {
        "blocks": _lesson()["blocks"][2:]
        + [
            {
                "kind": "transfer",
                "scenario": "A 40 m tower.",
                "question": "Why blue?",
                "model_answer": "Scattering.",
            }
        ]
    }
    out2 = sl.build_rest(
        "why is the sky blue", "en", out["blocks"], OPEN, FakeProvider([json.dumps(rest)]), "m"
    )
    assert out2["kind"] == "rest" and "78" not in json.dumps(out2["blocks"])


# ---- a group lesson ----------------------


def test_a_published_group_lesson_is_scrubbed(
    client: TestClient, world: World, db: Session
) -> None:
    lesson = group_blocks()
    lesson[0] = {"kind": "hook", "text": "It is 99 km away. Look up.", "question": "Why blue?"}
    r = client.post(
        "/groups",
        json={"prompt": "what is quantum tunnelling?", "language": "en", "blocks": lesson},
        headers=auth_header(world.teacher_token),
    )
    assert r.status_code == 200, r.text
    row = db.scalar(select(GroupLessonRow).where(GroupLessonRow.code == r.json()["code"]))
    assert row is not None
    stored = json.dumps(row.blocks)
    assert "99" not in stored and "Look up." in stored


# ---- a scene ----------------------


def _process(**over: Any) -> dict[str, Any]:
    data: dict[str, Any] = {
        "refuse": False,
        "concept": "process",
        "title": "How rain forms",
        "loop": True,
        "items": [
            {"label": "Evaporation", "meaning": "The sun warms water and it rises as vapour."},
            {"label": "Condensation", "meaning": "The vapour cools and forms clouds."},
            {"label": "Rain", "meaning": "Drops get heavy and fall."},
        ],
        "narration": ["Water rises.", "Clouds form.", "Rain falls."],
    }
    data.update(over)
    return data


def test_a_scene_with_an_unchecked_number_is_retried_and_the_model_is_told_why() -> None:
    bad = _process(
        items=[
            {"label": "Evaporation", "meaning": "Water boils at 100 degrees and rises."},
            {"label": "Condensation", "meaning": "The vapour cools and forms clouds."},
            {"label": "Rain", "meaning": "Drops get heavy and fall."},
        ]
    )
    provider = FakeProvider([json.dumps(bad), json.dumps(_process())])
    out = ss.build_scene("how does rain form", "en", OPEN, provider, "m")
    assert out["kind"] == "scene" and "100" not in json.dumps(out["scene"])
    assert len(provider.calls) == 2 and "number" in provider.calls[1].user.lower()


def test_a_scene_that_keeps_a_stray_number_is_unavailable() -> None:
    bad = _process(title="Rain at 100 degrees")
    provider = FakeProvider([json.dumps(bad), json.dumps(bad)])
    out = ss.build_scene("how does rain form", "en", OPEN, provider, "m")
    assert out["kind"] == "unavailable" and out["reason"] == "checks"


def test_a_scene_allows_the_numbers_in_the_question() -> None:
    ok = _process(title="Rain at 100 degrees")
    out = ss.build_scene("rain at 100 degrees", "en", OPEN, FakeProvider([json.dumps(ok)]), "m")
    assert out["kind"] == "scene" and "100" in out["scene"]["title"]


# ---- a story ----------------------


def _plan() -> str:
    scenes = [
        {"heading": f"Scene {i}", "purpose": "build", "story": f"Idea {i}.", "picture": "a ball"}
        for i in range(4)
    ]
    return json.dumps({"title": "Why things fall", "scenes": scenes})


def _scene(i: int) -> dict[str, Any]:
    return {
        "heading": f"Part {i}",
        "sentences": [
            "Newton was born in 1643.",
            "A ball falls down.",
            "It speeds up as it falls.",
        ],
        "visuals": [{"kind": "circle", "cx": 50, "cy": 20, "r": 4, "in": {"s": 0}}],
    }


def test_story_sentences_with_unchecked_numbers_are_dropped() -> None:
    provider = FakeProvider([_plan(), json.dumps({"scenes": [_scene(i) for i in range(4)]})])
    out = build_story("why do things fall", "en", OPEN, provider, "m")
    assert out["kind"] == "story"
    spoken = " ".join(s for sc in out["story"]["scenes"] for s in sc["sentences"])
    assert "1643" not in spoken and "A ball falls down." in spoken


def test_a_story_scene_left_with_one_sentence_is_dropped() -> None:
    scenes = [_scene(i) for i in range(4)]
    scenes[0]["sentences"] = ["It is 1643.", "It was 1700.", "A ball falls."]
    provider = FakeProvider([_plan(), json.dumps({"scenes": scenes})])
    out = build_story("why do things fall", "en", OPEN, provider, "m")
    assert out["kind"] in ("story", "unavailable")
    if out["kind"] == "story":
        assert all(len(sc["sentences"]) >= 2 for sc in out["story"]["scenes"])
        assert out["fallbacks"] >= 1


# ---- round 3: nothing the model wrote reaches the screen unscanned ----------------


def test_a_story_visual_is_scanned_whole() -> None:
    scenes = []
    for i in range(4):
        sc = _scene(i)
        sc["visuals"] = [
            {"kind": "circle", "cx": "5+t", "cy": 20, "r": 4, "in": {"s": 0}},
            {"kind": "formula", "latex": "E = 940 MeV", "in": {"s": 0}},
            {"kind": "axes", "xlabel": "time (3000 s)", "in": {"s": 0}},
            {"kind": "graph", "marks": [{"label": "peak at 77", "x": 3}], "in": {"s": 0}},
            {"kind": "callout", "target": "the 55 tower", "symbol": "ok", "in": {"s": 0}},
        ]
        sc["sentences"] = ["A ball falls down.", "It speeds up as it falls."]
        scenes.append(sc)
    out = build_story(
        "why do things fall",
        "en",
        OPEN,
        FakeProvider([_plan(), json.dumps({"scenes": scenes})]),
        "m",
    )
    assert out["kind"] == "story"
    dumped = json.dumps(out["story"])
    for stray in ("940", "3000", "77", "55"):
        assert stray not in dumped, stray
    assert '"cx": "5+t"' in dumped  # coordinates and expressions are not text


def test_dropping_a_sentence_moves_the_pointers_of_visuals_and_highlights() -> None:
    sc = {
        "heading": "Part one",
        "sentences": ["First idea.", "It is 1643.", "Third idea."],
        "visuals": [
            {"kind": "circle", "cx": 5, "in": {"s": 2}, "out": {"s": 2}},
            {"kind": "square", "x": 1, "in": {"s": 0}},
        ],
        "highlights": [{"s": 2, "word": "Third", "role": "term"}],
    }
    shown = scrub_scene(sc, set())
    assert shown is not None and shown["sentences"] == ["First idea.", "Third idea."]
    assert shown["visuals"][0]["in"]["s"] == 1 and shown["visuals"][1]["in"]["s"] == 0
    assert shown["highlights"][0]["s"] == 1


def _widget(**spec_over: Any) -> dict[str, Any]:
    spec: dict[str, Any] = {"x_label": "time", "y_label": "speed", "x_unit": "s", "y_unit": "m/s"}
    spec.update(spec_over)
    return {
        "kind": "widget", "widget_kind": "graph_explore", "spec": spec, "controls": [],
        "what_to_notice": "Watch the line.",
    }  # fmt: skip


@pytest.mark.parametrize(
    "spec",
    [
        {"x_label": "time at 3000 s"},
        {"y_unit": "m/s at 99"},
        {"series": [{"name": "for 77 people", "formula": "2*x", "color": "blue"}]},
        {"steps": [{"label": "after 12 hours", "description": "ok", "picture": None}]},
        {"items": ["first", "in 1999", "last"]},
        {"label_a": "version 88", "description_a": "a", "label_b": "b", "description_b": "b"},
    ],
)
def test_a_widget_text_field_with_an_unchecked_number_drops_the_widget(
    spec: dict[str, Any],
) -> None:
    from app.explain.lesson_numbers import scrub_blocks

    assert scrub_blocks([_widget(**spec)], set()) == []


def test_widget_formulas_and_ranges_are_not_text() -> None:
    from app.explain.lesson_numbers import scrub_blocks

    ok = _widget(series=[{"name": "line", "formula": "2*x + 3", "color": "blue"}], x_max=50)
    ok["controls"] = [{"label": "speed", "var": "v", "min": 0, "max": 20, "step": 1}]
    assert scrub_blocks([ok], set()) == [ok]


def test_a_verified_quiz_lets_through_the_correct_option_only() -> None:
    from app.explain.lesson_numbers import allowed_numbers

    quiz = {
        "kind": "check", "question": "What is 12 + 5?", "options": ["15", "16", "17", "18"],
        "correct": 2, "verified": True,
    }  # fmt: skip
    allowed = allowed_numbers("sums", [quiz])
    assert {"12", "5", "17"} <= allowed and not ({"15", "16", "18"} & allowed)


def test_the_written_explanation_title_and_headings_are_scanned() -> None:
    text = (
        "# Rain in 1999\\n## Step 3\\nWater rises. Clouds form.\\n## Why\\nCool air sinks.\\n"
        "## End\\nRain falls."
    ).replace("\\n", "\n")
    out = explain("how does rain form", "en", OPEN, FakeProvider([text]), "m")
    assert out["kind"] == "explanation"
    shown = " ".join([out["title"], *(s["heading"] for s in out["sections"])])
    assert "1999" not in shown and "3" not in shown


# ---- caches --------------------------------------------------------------------------------------


def test_a_cached_scene_with_a_number_is_not_served() -> None:
    from app.explain.service_scene import revalidate_scene

    bad = ss.check_scene(_process(title="Rain at 100 degrees"))[0]
    good = ss.check_scene(_process())[0]
    assert good is not None and revalidate_scene(good) is True
    assert bad is not None and revalidate_scene(bad) is False


def test_the_cache_versions_were_bumped_with_the_number_rule() -> None:
    from app.explain import story

    assert ss.PROMPT_VERSION == "scene/v3" and sl.PROMPT_VERSION == "lesson/v5"
    assert story.PROMPT_VERSION == "story/v4"


def test_an_old_group_lesson_is_scrubbed_when_it_is_opened(
    client: TestClient, world: World, db: Session
) -> None:
    lesson = group_blocks()
    r = client.post(
        "/groups",
        json={"prompt": "what is quantum tunnelling?", "language": "en", "blocks": lesson},
        headers=auth_header(world.teacher_token),
    )
    code = r.json()["code"]
    row = db.scalar(select(GroupLessonRow).where(GroupLessonRow.code == code))
    assert row is not None
    old = [dict(b) for b in row.blocks]
    old[0] = {**old[0], "text": "It is 99 km away. Look up."}  # stored before the rule existed
    row.blocks = old
    db.commit()
    opened = client.get(f"/groups/{code}").json()
    assert "99" not in json.dumps(opened["blocks"]) and "Look up." in json.dumps(opened["blocks"])


def test_a_streamed_list_keeps_its_marks_and_drops_only_the_stray_item(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    pieces = ["1. First idea.\n", "2. It is 99 units.\n", "3. Last idea."]
    monkeypatch.setattr(service_chat, "_chat_stream", Wire(pieces))
    call = ChatCall("sys", [], "list some ideas", "anthropic/test", "key", "en")
    events = list(stream_reply(call, None))
    text = events[-1]["result"]["text"]
    assert "99" not in text and "First idea." in text and "Last idea." in text
    assert "1." in text and "3." in text
