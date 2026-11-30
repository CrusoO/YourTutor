"""A drawn explanation from one model call: the model fills the slots, code checks every field.

The model never draws and never gives coordinates. It picks one of four diagram kinds and writes
short words for it. This module checks each field against the same limits the web app's scene
checker uses, gives every part its id, and writes the beats (one spoken sentence, and which parts
it reveals). Anything outside the limits is refused and tried again once; nothing is repaired by
guessing. The result is always marked as written by a model: nothing here checks the facts.

The question is cleaned and screened (same lists as Study Mode Ask) before any model is called,
and the question text is never stored or logged here.
"""

from __future__ import annotations

import re
from collections.abc import Callable
from pathlib import Path
from typing import Any

from app.config import settings
from app.explain import lesson_cache, scene_cache
from app.explain.service import Completer, ExplainProvider, Gate, precheck, unavailable
from app.explain.story import extract_json
from app.llm.prompt import STUDENT_TAG, Prompt
from app.llm.provider import ProviderError
from app.llm.rules import default_rules

PROMPT_FILE = Path(__file__).parent / "prompts" / "scene.v1.md"
PROMPT_VERSION = "scene/v1"
MAX_TOKENS = 1800
MAX_ATTEMPTS = 2
LANGUAGES = ("en", "hi")
CONCEPTS = ("process", "structure", "comparison", "timeline")

# The same limits as apps/web/lib/jarvis/scene/validate.ts. Change both together.
TITLE_MAX = 40
LABEL_MAX = 26
CELL_MAX = 34
WHEN_MAX = 14
MEANING_MAX = 240
BEAT_MAX = 220
PARTS = (2, 9)
STAGES = (2, 6)
ROWS = (1, 5)
EVENTS = (2, 6)

OPEN_SCOPE = (
    "Draw for any topic a curious student might want to learn about, in any subject. Refuse "
    "only requests that are harmful, sexual, hateful, ask for personal advice or help with a "
    'crime: for those output exactly {"refuse": true} and nothing else.'
)
SYLLABUS_SCOPE = (
    "Draw only topics from a school syllabus (classes 6 to 12) and the ideas they are built on. "
    'If the question is not about that, output exactly {"refuse": true} and nothing else.'
)

_BAD_CHARS = re.compile(r"[<>{}\[\]`]|https?:|www\.|\\u|[\x00-\x1f\x7f]", re.IGNORECASE)
_SPACE = re.compile(r"\s+")


def _text(value: Any, limit: int) -> str | None:
    """A plain, short string, or None. Markup, links and over-long text are refused, never cut."""
    if not isinstance(value, str):
        return None
    clean = _SPACE.sub(" ", value).strip()
    if not clean or len(clean) > limit or _BAD_CHARS.search(clean):
        return None
    return clean


def _within(count: int, bounds: tuple[int, int]) -> bool:
    return bounds[0] <= count <= bounds[1]


def _list(value: Any) -> list[Any] | None:
    return value if isinstance(value, list) else None


def _parts(items: list[Any], prefix: str, with_when: bool) -> list[dict[str, str]] | None:
    out: list[dict[str, str]] = []
    for index, raw in enumerate(items, start=1):
        if not isinstance(raw, dict):
            return None
        label = _text(raw.get("label"), LABEL_MAX)
        meaning = _text(raw.get("meaning"), MEANING_MAX)
        if label is None or meaning is None:
            return None
        part = {"id": f"{prefix}{index}", "label": label, "meaning": meaning}
        if with_when:
            when = _text(raw.get("when"), WHEN_MAX)
            if when is None:
                return None
            part["when"] = when
        out.append(part)
    return out


def _beats(narration: Any, reveals: list[list[str]]) -> list[dict[str, Any]] | None:
    lines = _list(narration)
    if lines is None or len(lines) != len(reveals):
        return None
    beats: list[dict[str, Any]] = []
    for line, ids in zip(lines, reveals, strict=True):
        say = _text(line, BEAT_MAX)
        if say is None:
            return None
        beats.append({"say": say, "reveals": ids})
    return beats


def clean_scene(data: dict[str, Any] | None) -> dict[str, Any] | None:
    """The model's JSON as a checked scene, or None when any field is outside the limits."""
    if data is None:
        return None
    concept = data.get("concept")
    title = _text(data.get("title"), TITLE_MAX)
    if concept not in CONCEPTS or title is None:
        return None
    base: dict[str, Any] = {"concept": concept, "title": title, "provenance": "model"}

    if concept in ("process", "structure", "timeline"):
        items = _list(data.get("items"))
        if items is None:
            return None
        bounds = {"process": STAGES, "structure": PARTS, "timeline": EVENTS}[concept]
        if not _within(len(items), bounds):
            return None
        prefix = {"process": "s", "structure": "p", "timeline": "e"}[concept]
        parts = _parts(items, prefix, with_when=concept == "timeline")
        if parts is None:
            return None
        ids = [p["id"] for p in parts]
        if concept == "process":
            loop = data.get("loop") is True and len(parts) >= 3
            beats = _beats(data.get("narration"), [[i] for i in ids])
            if beats is None:
                return None
            return {**base, "loop": loop, "stages": parts, "beats": beats}
        if concept == "timeline":
            beats = _beats(data.get("narration"), [[i] for i in ids])
            if beats is None:
                return None
            return {**base, "events": parts, "beats": beats}
        container = _text(data.get("container"), LABEL_MAX)
        beats = _beats(data.get("narration"), [["container"], *[[i] for i in ids]])
        if container is None or beats is None:
            return None
        return {**base, "container": container, "parts": parts, "beats": beats}

    left, right = _text(data.get("left"), LABEL_MAX), _text(data.get("right"), LABEL_MAX)
    rows_raw = _list(data.get("rows"))
    if left is None or right is None or rows_raw is None or not _within(len(rows_raw), ROWS):
        return None
    rows: list[dict[str, str]] = []
    for index, raw in enumerate(rows_raw, start=1):
        if not isinstance(raw, dict):
            return None
        fields = (
            _text(raw.get("aspect"), LABEL_MAX),
            _text(raw.get("left"), CELL_MAX),
            _text(raw.get("right"), CELL_MAX),
            _text(raw.get("meaning"), MEANING_MAX),
        )
        if any(f is None for f in fields):
            return None
        aspect, lcell, rcell, meaning = fields
        assert aspect and lcell and rcell and meaning
        rows.append(
            {"id": f"r{index}", "aspect": aspect, "left": lcell, "right": rcell, "meaning": meaning}
        )
    reveals = [[r["id"]] for r in rows]
    reveals[0] = ["head", *reveals[0]]
    beats = _beats(data.get("narration"), reveals)
    if beats is None:
        return None
    return {**base, "left": left, "right": right, "rows": rows, "beats": beats}


def _raw_from_scene(scene: dict[str, Any]) -> dict[str, Any] | None:
    """A checked scene turned back into the model's shape, so `clean_scene` can re-check it."""
    concept = scene.get("concept")
    beats = scene.get("beats")
    if not isinstance(beats, list) or not all(isinstance(b, dict) for b in beats):
        return None
    raw: dict[str, Any] = {
        "concept": concept,
        "title": scene.get("title"),
        "narration": [b.get("say") for b in beats],
    }
    if concept == "process":
        raw.update(items=scene.get("stages"), loop=scene.get("loop"))
    elif concept == "timeline":
        raw["items"] = scene.get("events")
    elif concept == "structure":
        raw.update(items=scene.get("parts"), container=scene.get("container"))
    elif concept == "comparison":
        raw.update(left=scene.get("left"), right=scene.get("right"), rows=scene.get("rows"))
    else:
        return None
    return raw


def revalidate_scene(scene: dict[str, Any]) -> bool:
    """True when a saved scene still passes today's checks and the blocked-word list, unchanged."""
    raw = _raw_from_scene(scene)
    if raw is None or clean_scene(raw) != scene:
        return False
    text = str(scene).lower()
    return not any(term in text for term in default_rules().blocked_terms)


def build_prompt(question: str, language: str, restricted: bool) -> Prompt:
    scope = SYLLABUS_SCOPE if restricted else OPEN_SCOPE
    system = PROMPT_FILE.read_text(encoding="utf-8").strip().replace("{scope_rule}", scope)
    cleaned = STUDENT_TAG.sub("", question)
    lang_note = "Write all words in Hindi (Devanagari). " if language == "hi" else ""
    user = f"<student_text>\n{cleaned}\n</student_text>\n\n{lang_note}Output the JSON object now."
    return Prompt(system=system, user=user, version=PROMPT_VERSION, max_words=900)


def build_scene(
    question: str,
    language: str,
    gate: Gate,
    provider: Completer | None = None,
    model: str | None = None,
    restricted: bool = False,
    store: scene_cache.SceneStore | None = None,
    charge: Callable[[], bool] | None = None,
) -> dict[str, Any]:
    """One checked scene for a typed question, or an honest `unavailable` / `out_of_scope`.

    `store` is the shared database cache (used only with the real provider). `charge` is called
    once, just before the first model call, and returns False when the daily budget is spent: a
    cache hit never reaches it, so a hit costs no budget."""
    language = language if language in LANGUAGES else "en"
    early, text_in, chosen = precheck(question, language, gate, provider, model)
    if early is not None:
        return early
    if not chosen:
        chosen = settings.llm_story_model or settings.llm_model_strong
    if not chosen:
        return unavailable("no_key")

    cache_key = (
        lesson_cache.key_for(
            version=PROMPT_VERSION,
            model=chosen,
            language=language,
            restricted=restricted,
            part="scene",
            question=text_in,
            opening=None,
        )
        if provider is None
        else None
    )
    shared_key = (
        scene_cache.key_text(text_in, language, PROMPT_VERSION, restricted)
        if store is not None and provider is None
        else None
    )
    if shared_key is not None and store is not None:
        if (saved := store.get(shared_key)) is not None:
            return {"kind": "scene", "scene": saved, "cached": True}
    elif cache_key is not None and (hit := lesson_cache.get(cache_key)) is not None:
        return hit
    if charge is not None and not charge():
        return {"kind": "unavailable", "reason": "daily_limit"}

    actual = provider or ExplainProvider(
        json_mode=True,
        max_tokens=MAX_TOKENS,
        api_key=settings.llm_story_api_key or settings.anthropic_api_key or None,
        thinking_off=True,
    )
    outcome: dict[str, Any] = unavailable("provider_error")
    for _ in range(MAX_ATTEMPTS):
        try:
            reply = actual.complete(build_prompt(text_in, language, restricted), chosen)
        except ProviderError:
            outcome = unavailable("provider_error")
            continue
        text = reply.text.strip()
        data = extract_json(text)
        if data is not None and data.get("refuse") is True:
            return {
                "kind": "out_of_scope",
                "message": (
                    "I cannot draw that one. Try asking about something you would like to learn."
                ),
            }
        lowered = text.lower()
        if any(term in lowered for term in default_rules().blocked_terms):
            outcome = unavailable("checks")
            continue
        scene = clean_scene(data)
        if scene is None:
            outcome = unavailable("checks")
            continue
        result = {"kind": "scene", "scene": scene}
        if shared_key is not None and store is not None:
            store.put(shared_key, scene, locale=language, version=PROMPT_VERSION, model=chosen)
        elif cache_key is not None:
            lesson_cache.put(cache_key, result)
        return result
    return outcome
