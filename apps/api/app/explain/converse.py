"""A spoken conversation turn: what the learner said plus what is on screen, in; what Brownie
says and does, out.

The model chooses (what the learner means, what to say, which part to point at); code checks.
Nothing here calls a model: this module builds the instruction, and reads and validates the
model's JSON reply. A reply that is not valid JSON still works: its text becomes the spoken
answer with no actions. An action that names a part or a scene that is not on the learner's
screen or in the library is dropped, so the page never acts on something invented.
"""

from __future__ import annotations

import json
import re
from typing import Any, Literal

from pydantic import BaseModel, ConfigDict, Field

from app.explain.text_numbers import scrub_lines

INTENTS = ("explain", "part", "followup", "open", "clarify", "smalltalk", "decline")
# What Brownie may DO on the screen. A closed list: the page maps each name to one thing it
# already knows how to do, and nothing outside it runs. Mirrored in the page
# (lib/jarvis/ui/controls.ts); the shared fixture packages/shared/fixtures/ui_control_ops.json
# holds the list both sides are tested against.
CONTROL_OPS = (
    "picture_show",
    "picture_hide",
    "words_show",
    "words_hide",
    "progress_show",
    "progress_hide",
    "voice_on",
    "voice_off",
    "slower",
    "normal_speed",
    "stage_picture",
    "stage_board",
    "stage_video",
    "tap_parts",
    "clean_screen",
    "new_chat",
    "theme_dark",
    "theme_light",
    "spin_off",
    "spin_on",
    "zoom_in",
    "zoom_out",
    "reset_view",
    "labels_off",
    "labels_on",
    "turn_left",
    "turn_right",
    "tilt_up",
    "tilt_down",
)
VIEW_OPS = (
    "spin_off",
    "spin_on",
    "zoom_in",
    "zoom_out",
    "reset_view",
    "labels_off",
    "labels_on",
    "turn_left",
    "turn_right",
    "tilt_up",
    "tilt_down",
)  # need an open picture
MAX_ACTIONS = 4
STAGES = ("picture", "board", "video")
MAX_SENTENCES = 5  # a reaction, a short idea of two or three sentences, and the question
MAX_WORDS = 30  # a spoken sentence: short enough to say in one breath
MAX_OPTIONS = 4


class Ref(BaseModel):
    model_config = ConfigDict(extra="forbid")
    id: str = Field(min_length=1, max_length=60)
    label: str = Field(default="", max_length=80)


class ScreenContext(BaseModel):
    """What the learner can see. Built by the page from its own lists, never from typed text."""

    model_config = ConfigDict(extra="forbid")
    picture: Ref | None = None  # the picture that is open
    parts: list[Ref] = Field(default_factory=list, max_length=40)  # its tappable parts
    tapped: str | None = Field(default=None, max_length=60)  # the part tapped last
    stage: Literal["none", "picture", "board", "video"] = "none"
    step: str | None = Field(default=None, max_length=120)  # the lesson step in progress
    known_scenes: list[Ref] = Field(default_factory=list, max_length=60)  # pictures that exist
    buttons: list[Ref] = Field(
        default_factory=list, max_length=16
    )  # quick-reply buttons on screen that may be pressed
    # What the stage can show right now. None means the page did not say (anything is allowed); a
    # list, even an empty one, is exact: a stage that is not in it is never asked for.
    stages: list[Literal["picture", "board", "video"]] | None = Field(default=None, max_length=3)
    can_draw: bool = False  # the page can draw a picture the learner asks for
    spinning: bool | None = None  # the open picture is turning by itself (None: no picture)
    labels: bool | None = None  # the open picture shows its name tags (None: no picture)
    zoom: float | None = Field(default=None, ge=0.1, le=10)  # how far in it is (1 is normal)


_CLEAN = re.compile(r"[<>`\r\n]+")


def _tidy(text: str, limit: int) -> str:
    return _CLEAN.sub(" ", text).strip()[:limit]


def turn_rule(ctx: ScreenContext, language: str = "en") -> str:
    """The instruction added to the tutor prompt: the output contract and the learner's screen."""
    parts = "; ".join(f"{p.id} = {_tidy(p.label, 60)}" for p in ctx.parts) or "none"
    scenes = "; ".join(f"{s.id} = {_tidy(s.label, 60)}" for s in ctx.known_scenes) or "none"
    now = f"{ctx.picture.id} ({_tidy(ctx.picture.label, 60)})" if ctx.picture else "nothing"
    tapped = ctx.tapped or "none"
    step = _tidy(ctx.step, 120) if ctx.step else "none"
    buttons = "; ".join(f"{b.id} = {_tidy(b.label, 60)}" for b in ctx.buttons) or "none"
    stages = "unknown" if ctx.stages is None else (", ".join(ctx.stages) or "none")
    drawing = (
        "available: use a draw action when the learner asks you to draw something, "
        "or says yes to your offer to draw it"
        if ctx.can_draw
        else "not available right now"
    )
    view = (
        f"turning by itself = {ctx.spinning}, name tags shown = {ctx.labels}, zoom = {ctx.zoom}"
        if ctx.picture
        else "no picture is open"
    )
    lang = "Hindi (Devanagari)" if language == "hi" else "English"
    return (
        "You are speaking aloud with a learner, like a live tutor, so understand what they "
        'mean even when they are vague or half-finished ("I don\'t get this part" means the '
        'part they tapped last; "that" means what is on screen). '
        "Reply with ONE JSON object and nothing else:\n"
        '{"intent": one of explain|part|followup|open|clarify|smalltalk|decline,\n'
        ' "say": [1 to 5 short spoken sentences, each at most 30 words, in '
        + lang
        + ", no lists, no symbols],\n"
        ' "actions": [optional, at most 4, each one of:\n'
        '   {"t":"focus_part","id":<a part id below>,"at":<optional: the number, from 0, of the '
        "sentence you are saying when you point at it>},\n"
        '   {"t":"open_scene","id":<a picture id below>},\n'
        '   {"t":"stage","mode":"picture"|"board"|"video"},\n'
        '   {"t":"do","op":<one of: ' + ", ".join(CONTROL_OPS) + ">},\n"
        '   {"t":"press","id":<a button id listed below>},\n'
        '   {"t":"ask_back","options":[2 to 4 short choices]},\n'
        '   {"t":"draw","topic":<a short topic to draw when no picture below fits>}]}\n'
        "Rules: use only the ids listed below. If you are not sure what they mean, "
        "use intent clarify, say one short question and give ask_back options. "
        "Give a little, then check: one idea in two or three short sentences, then one short "
        "question that shows whether they have it. Always add an ask_back action with two to four "
        'short choices, and make the last choice a way to say they are lost, such as "I\'m lost". '
        "When the learner asks you to change something on the screen, DO it with an action, "
        "say in one short sentence what you did, and do not ask a check question about it. "
        "Never say you cannot control the screen when one of the actions above can do it. "
        "The picture ops (spin_off, spin_on, zoom_in, zoom_out, reset_view, labels_off, "
        "labels_on, turn_left, turn_right, tilt_up, tilt_down) work only while a picture is open. "
        "Use turn_* and tilt_* to show the other side, the top or the underside of the picture. "
        "Press a button only when the learner "
        "clearly asked for exactly that. "
        "Only say you did something if you gave the matching action; if you cannot do it right "
        "now, say so plainly in one sentence and offer what you can do. Never describe a drawing "
        "or a board you did not make. "
        "Never answer an explain request with only a question. "
        "Never state a number or a result you were not given. "
        "Say it the way you would to one person, one idea at a time.\n"
        f"On screen now: picture = {now}. Parts of it: {parts}. Last tapped part: {tapped}. "
        f"Stage showing: {ctx.stage}. Lesson step: {step}.\n"
        f"Pictures that exist: {scenes}.\n"
        f"Picture view now: {view}. Buttons on screen you may press: {buttons}. "
        f"The stage can show: {stages}. Drawing a new picture is {drawing}."
    )


_FENCE = re.compile(r"^```(?:json)?\s*|\s*```$", re.IGNORECASE)


def _extract_json(text: str) -> dict[str, Any] | None:
    """The first JSON object in the reply that looks like a turn, wherever it sits.

    The model sometimes writes a sentence before the JSON or a note after it, so each `{` is tried
    in turn and the text after a complete object is ignored.
    """
    cleaned = _FENCE.sub("", text.strip())
    decoder = json.JSONDecoder()
    pos = cleaned.find("{")
    while pos != -1:
        try:
            value, _ = decoder.raw_decode(cleaned[pos:])
        except ValueError:
            value = None
        if isinstance(value, dict) and ("say" in value or "intent" in value):
            return value
        pos = cleaned.find("{", pos + 1)
    return None


_LOOKS_LIKE_JSON = re.compile(r'\{\s*"(?:intent|say|actions)"')


def _salvage(text: str) -> list[str] | None:
    """The complete sentences of a damaged JSON reply (cut off, or with a stray character).

    Reads the strings inside `"say": [ ... ]` one by one and stops at the first one that is not
    complete, so a learner still gets what was whole and never sees the code.
    """
    match = re.search(r'"say"\s*:\s*\[', text)
    if not match:
        return None
    decoder = json.JSONDecoder()
    pos, out = match.end(), []
    while True:
        while pos < len(text) and text[pos] in " \t\r\n,":
            pos += 1
        if pos >= len(text) or text[pos] != '"':
            break
        try:
            value, used = decoder.raw_decode(text[pos:])
        except ValueError:
            break  # a sentence that was cut off is not said
        if isinstance(value, str):
            out.append(value)
        pos += used
    return out or None


_SENTENCE = re.compile(r"(?<=[.!?।])\s+")


def _speak(items: Any) -> list[str]:
    """The sentences to say: strings only, at most four, each short enough for one breath."""
    if isinstance(items, str):
        items = _SENTENCE.split(items.strip())
    if not isinstance(items, list):
        return []
    out: list[str] = []
    for raw in items:
        if not isinstance(raw, str):
            continue
        for sentence in _SENTENCE.split(_tidy(raw, 400)):
            sentence = sentence.strip()
            if sentence and len(sentence.split()) <= MAX_WORDS:
                out.append(
                    sentence
                )  # a sentence too long to say in one breath is dropped, not cut mid-thought
    return out[:MAX_SENTENCES]


def _actions(items: Any, ctx: ScreenContext, sentences: int = 0) -> list[dict[str, Any]]:
    if not isinstance(items, list):
        return []
    part_ids = {p.id for p in ctx.parts}
    scene_ids = {s.id for s in ctx.known_scenes}
    valid: list[dict[str, Any]] = []
    button_ids = {b.id for b in ctx.buttons}
    for a in items[:10]:  # look at a few, keep the first four that are valid
        if len(valid) == MAX_ACTIONS:
            break
        if not isinstance(a, dict):
            continue
        kind = a.get("t")
        if kind == "focus_part" and a.get("id") in part_ids:
            action: dict[str, Any] = {"t": "focus_part", "id": a["id"]}
            at = a.get("at")
            if isinstance(at, int) and not isinstance(at, bool) and 0 <= at < sentences:
                action["at"] = at  # point while that sentence is spoken
            valid.append(action)
        elif kind == "open_scene" and a.get("id") in scene_ids:
            valid.append({"t": "open_scene", "id": a["id"]})
        elif (
            kind == "stage"
            and a.get("mode") in STAGES
            and (ctx.stages is None or a["mode"] in ctx.stages)
        ):
            valid.append({"t": "stage", "mode": a["mode"]})
        elif kind == "do" and a.get("op") in CONTROL_OPS:
            if a["op"] in VIEW_OPS and ctx.picture is None:
                continue  # a picture control with no picture open: nothing to act on
            valid.append({"t": "do", "op": a["op"]})
        elif kind == "press" and a.get("id") in button_ids:
            valid.append({"t": "press", "id": a["id"]})
        elif kind == "ask_back" and isinstance(a.get("options"), list):
            opts = [_tidy(o, 40) for o in a["options"] if isinstance(o, str) and _tidy(o, 40)]
            if len(opts) >= 2:
                valid.append({"t": "ask_back", "options": opts[:MAX_OPTIONS]})
        elif (
            kind == "draw"
            and ctx.can_draw
            and isinstance(a.get("topic"), str)
            and _tidy(a["topic"], 80)
        ):
            valid.append({"t": "draw", "topic": _tidy(a["topic"], 80)})
    return valid


def _unstray(say: list[str], allowed: set[str] | None) -> list[str]:
    """The spoken sentences without those that hold a number our code did not check (ADR 0006)."""
    return say if allowed is None else scrub_lines(say, allowed)


def parse_turn(
    text: str, ctx: ScreenContext, allowed: set[str] | None = None
) -> dict[str, Any] | None:
    """The model's reply as a checked turn, or None when there is nothing sayable.

    Valid JSON gives the intent, the sentences and the actions that survive the checks. Plain text
    (the model ignored the format) still gives a spoken answer with no actions, so a learner is
    never left without a reply.
    """
    data = _extract_json(text)
    if data is None:
        # Not a usable JSON turn. Anything that looks like code is never said: take the complete
        # sentences out of it if there are any, otherwise only the plain words written before it.
        code = _LOOKS_LIKE_JSON.search(text)
        if code:
            say = _speak(_salvage(text)) or _speak(text[: code.start()])
        else:
            say = _speak(text)
        say = _unstray(say, allowed)
        return {"kind": "turn", "intent": "explain", "say": say, "actions": []} if say else None
    # Sentences with a number nobody checked go first: actions point at sentence positions.
    say = _unstray(_speak(data.get("say")), allowed)
    actions = _actions(data.get("actions"), ctx, len(say))
    if not say:
        return None
    intent = data.get("intent") if data.get("intent") in INTENTS else "explain"
    return {"kind": "turn", "intent": intent, "say": say, "actions": actions}
