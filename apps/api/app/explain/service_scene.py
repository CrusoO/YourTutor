"""A drawn explanation from one model call: the model fills the slots, code checks every field.

The model never draws and never gives screen coordinates. It picks one of five scene kinds (four
flat diagrams, or a 3D object made of a data-only "shape" plus actions) and writes short words for
it. This module checks each field against the same limits the web app's scene checker uses, gives
every part its id, and writes the beats (spoken words, and which parts they reveal). Anything
outside the limits is refused with plain-English reasons; the reasons are fed back once so the model
can fix its own answer. Nothing is repaired by guessing. The result is always marked as written by
a model: nothing here checks the facts.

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
from app.explain.scene_objects import ready_objects
from app.explain.service import Completer, ExplainProvider, Gate, precheck, unavailable
from app.explain.shape_check import declared_parts, validate_shape
from app.explain.story import extract_json
from app.explain.text_numbers import numbers_of, strings_with_stray
from app.llm.prompt import Prompt, strip_student_tags
from app.llm.provider import ProviderError
from app.llm.rules import default_rules

PROMPT_FILE = Path(__file__).parent / "prompts" / "scene.v2.md"
PROMPT_VERSION = "scene/v3"  # v3: the number rule (ADR 0006): older cached scenes are not served
MAX_TOKENS = 3600  # a 3D shape plus its beats needs room
MAX_ATTEMPTS = 2
LANGUAGES = ("en", "hi")
CONCEPTS = ("process", "structure", "comparison", "timeline", "object3d")

# The same limits as apps/web/lib/jarvis/scene/validate.ts. Change both together.
TITLE_MAX = 40
LABEL_MAX = 26
CELL_MAX = 34
WHEN_MAX = 14
MEANING_MAX = 240
BEAT_MAX = 420
PARTS = (2, 9)
STAGES = (2, 6)
ROWS = (1, 5)
EVENTS = (2, 6)
BEATS_3D = (2, 12)
ACTS_PER_BEAT = 3

# Same lists as ACTION_* in apps/web/lib/jarvis/scene/types.ts. Change both together.
ACTION_KINDS = ("pulse", "glow", "flow", "slide", "spin", "xray", "focus")
ACTION_SPEEDS = ("slow", "normal", "fast")
ACTION_AMOUNTS = ("small", "normal", "large")
ACTION_DIRS = ("up", "down", "left", "right")
ACTION_REPEATS = ("bounce", "restart")
ACTION_TONES = (
    "accent",
    "warning",
    "teal",
    "info",
    "danger",
    "neutral",
    "metal",
    "glass",
    "bone",
    "tissue",
)

# The repair message: at most this many reasons, each at most this long.
REASONS_MAX = 8
REASON_CHARS = 160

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
_FEEDBACK_SAFE = re.compile(r"[^A-Za-z0-9 .,:;()'\"_/=+\-\[\]]")


def _text(value: Any, limit: int) -> str | None:
    """A plain, short string, or None. Markup, links and over-long text are refused, never cut."""
    if not isinstance(value, str):
        return None
    clean = _SPACE.sub(" ", value).strip()
    if not clean or len(clean) > limit or _BAD_CHARS.search(clean):
        return None
    return clean


def _field(value: Any, limit: int, path: str, errs: list[str]) -> str | None:
    """`_text`, but a refusal adds a reason that names the field and never repeats its text."""
    clean = _text(value, limit)
    if clean is None:
        errs.append(
            f"{path}: must be plain text of 1 to {limit} characters, with no markup, "
            "brackets or links."
        )
    return clean


def _within(count: int, bounds: tuple[int, int]) -> bool:
    return bounds[0] <= count <= bounds[1]


def _list(value: Any) -> list[Any] | None:
    return value if isinstance(value, list) else None


def _list_field(
    value: Any, bounds: tuple[int, int], path: str, what: str, errs: list[str]
) -> list[Any] | None:
    items = _list(value)
    if items is None or not _within(len(items), bounds):
        errs.append(f"{path}: must be a list of {bounds[0]} to {bounds[1]} {what}.")
        return None
    return items


def _parts(
    items: list[Any], prefix: str, with_when: bool, errs: list[str]
) -> list[dict[str, str]] | None:
    out: list[dict[str, str]] = []
    for index, raw in enumerate(items, start=1):
        path = f"items[{index - 1}]"
        if not isinstance(raw, dict):
            errs.append(f"{path}: must be an object with label and meaning.")
            continue
        label = _field(raw.get("label"), LABEL_MAX, f"{path}.label", errs)
        meaning = _field(raw.get("meaning"), MEANING_MAX, f"{path}.meaning", errs)
        when = _field(raw.get("when"), WHEN_MAX, f"{path}.when", errs) if with_when else ""
        if label is None or meaning is None or when is None:
            continue
        part = {"id": f"{prefix}{index}", "label": label, "meaning": meaning}
        if with_when:
            part["when"] = when
        out.append(part)
    return out if len(out) == len(items) else None


def _beats(
    narration: Any, reveals: list[list[str]], errs: list[str]
) -> list[dict[str, Any]] | None:
    lines = _list(narration)
    if lines is None or len(lines) != len(reveals):
        errs.append(f"narration: must be a list of exactly {len(reveals)} sentences, one per unit.")
        return None
    beats: list[dict[str, Any]] = []
    for index, (line, ids) in enumerate(zip(lines, reveals, strict=True)):
        say = _field(line, BEAT_MAX, f"narration[{index}]", errs)
        if say is not None:
            beats.append({"say": say, "reveals": ids})
    return beats if len(beats) == len(lines) else None


# ── the 3D object ────────────────────────────────────────────────────────────

_ACT_KEYS = ("kind", "part", "via", "speed", "amount", "dir", "tone", "repeat")


def _act(raw: Any, known: list[str], path: str, errs: list[str]) -> dict[str, Any] | None:
    """One action, checked against the closed lists and the known parts. Same rules as the web
    scene checker (validate.ts) and wire.ts; slightly stricter on `via` and `part` use."""
    if not isinstance(raw, dict):
        errs.append(f"{path}: must be an object with a kind.")
        return None
    start = len(errs)
    for key in raw:
        if key not in _ACT_KEYS:
            errs.append(f'{path}: unknown key "{str(key)[:20]}" (allowed: {", ".join(_ACT_KEYS)}).')
    kind = raw.get("kind")
    if kind not in ACTION_KINDS:
        errs.append(f"{path}.kind: must be one of {', '.join(ACTION_KINDS)}.")
        return None
    out: dict[str, Any] = {"kind": kind}
    part = raw.get("part")
    via = raw.get("via")
    if kind == "flow":
        if part is not None:
            errs.append(f"{path}: flow uses via, not part.")
        if not (
            isinstance(via, list) and 2 <= len(via) <= 4 and all(v in known for v in via)
        ) or not all(isinstance(v, str) for v in via):
            errs.append(f"{path}.via: a flow needs 2 to 4 known part ids in via.")
        else:
            out["via"] = list(via)
    else:
        if via is not None:
            errs.append(f"{path}: only flow uses via.")
        if kind in ("pulse", "glow", "focus"):
            if not (isinstance(part, str) and part in known):
                errs.append(f"{path}.part: {kind} needs one known part id.")
            else:
                out["part"] = part
        elif part is not None:
            if not (isinstance(part, str) and part in known):
                errs.append(f"{path}.part: {kind} names a part that is not in the shape.")
            else:
                out["part"] = part
    for key, allowed in (
        ("speed", ACTION_SPEEDS),
        ("amount", ACTION_AMOUNTS),
        ("dir", ACTION_DIRS),
        ("tone", ACTION_TONES),
        ("repeat", ACTION_REPEATS),
    ):
        if key in raw:
            if raw[key] not in allowed:
                errs.append(f"{path}.{key}: must be one of {', '.join(allowed)}.")
            else:
                out[key] = raw[key]
    return out if len(errs) == start else None


def _beats_3d(narration: Any, known: list[str], errs: list[str]) -> list[dict[str, Any]] | None:
    lines = _list_field(narration, BEATS_3D, "narration", "beats", errs)
    if lines is None:
        return None
    start = len(errs)
    beats: list[dict[str, Any]] = []
    seen: list[str] = []
    for index, line in enumerate(lines):
        path = f"narration[{index}]"
        if isinstance(line, str):
            raw: dict[str, Any] = {
                "say": line
            }  # a bare sentence reveals nothing and acts on nothing
        elif isinstance(line, dict):
            raw = line
            for key in raw:
                if key not in ("say", "reveals", "acts"):
                    errs.append(
                        f'{path}: unknown key "{str(key)[:20]}" (allowed: say, reveals, acts).'
                    )
        else:
            errs.append(f"{path}: must be a sentence or an object with say, reveals and acts.")
            continue
        say = _field(raw.get("say"), BEAT_MAX, f"{path}.say", errs)
        reveals_raw = raw.get("reveals", [])
        reveals: list[str] = []
        if not isinstance(reveals_raw, list) or not all(isinstance(r, str) for r in reveals_raw):
            errs.append(f"{path}.reveals: must be a list of part ids.")
        else:
            for pid in reveals_raw:
                if pid not in known:
                    errs.append(f"{path}.reveals: names a part that is not in the shape.")
                elif pid in seen:
                    errs.append(f'{path}.reveals: part "{pid}" is revealed more than once.')
                else:
                    seen.append(pid)
                    reveals.append(pid)
        acts_raw = raw.get("acts", [])
        acts: list[dict[str, Any]] = []
        if not isinstance(acts_raw, list):
            errs.append(f"{path}.acts: must be a list of actions.")
        elif len(acts_raw) > ACTS_PER_BEAT:
            errs.append(f"{path}.acts: at most {ACTS_PER_BEAT} actions per beat.")
        else:
            for n, a in enumerate(acts_raw):
                if (act := _act(a, known, f"{path}.acts[{n}]", errs)) is not None:
                    acts.append(act)
        if not reveals and not acts_raw and say is not None and len(errs) == start:
            errs.append(f"{path}: reveals no part and has no actions; give it one or the other.")
        if say is not None:
            beat: dict[str, Any] = {"say": say, "reveals": reveals}
            if acts:
                beat["acts"] = acts
            beats.append(beat)
    missing = [pid for pid in known if pid not in seen]
    if missing:
        errs.append(
            f"narration: these parts are never revealed (each part must be revealed in exactly "
            f"one beat): {', '.join(missing)}."
        )
    return beats if len(errs) == start else None


def _object3d(data: dict[str, Any], base: dict[str, Any], errs: list[str]) -> dict[str, Any] | None:
    named = data.get("object")
    spec: dict[str, Any] | None = None
    if isinstance(named, str) and data.get("shape") is None:
        # a ready-made object by name: parts come from the shared list; the model draws nothing
        ready = ready_objects()
        if named not in ready:
            errs.append("object: not one of the ready-made objects; write a shape instead.")
        known = list(ready.get(named, ()))
    else:
        spec, shape_errors = validate_shape(data.get("shape"))
        errs.extend(f"shape: {e}" for e in shape_errors)
        known = declared_parts(spec) if spec is not None else []
    ready_ok = isinstance(named, str) and named in ready_objects() and data.get("shape") is None
    if spec is not None and not _within(len(known), PARTS):
        errs.append(
            f"shape: must name {PARTS[0]} to {PARTS[1]} different parts with a part key, "
            f"but names {len(known)}."
        )
    items = _list_field(data.get("items"), PARTS, "items", "parts", errs)
    parts: list[dict[str, str]] = []
    if items is not None:
        for index, raw in enumerate(items):
            path = f"items[{index}]"
            if not isinstance(raw, dict):
                errs.append(f"{path}: must be an object with part, label and meaning.")
                continue
            pid = raw.get("part")
            label = _field(raw.get("label"), LABEL_MAX, f"{path}.label", errs)
            meaning = _field(raw.get("meaning"), MEANING_MAX, f"{path}.meaning", errs)
            if not isinstance(pid, str) or ((spec is not None or ready_ok) and pid not in known):
                errs.append(f"{path}.part: must be a part name used in the shape.")
            elif any(p["id"] == pid for p in parts):
                errs.append(f'{path}.part: "{pid}" is listed twice.')
            elif label is not None and meaning is not None:
                parts.append({"id": pid, "label": label, "meaning": meaning})
        if spec is not None or ready_ok:
            unlisted = [pid for pid in known if all(p["id"] != pid for p in parts)]
            if unlisted:
                errs.append(f"items: no entry for these shape parts: {', '.join(unlisted)}.")
    beats = _beats_3d(data.get("narration"), known, errs)
    if errs or beats is None or (spec is None and not ready_ok):
        return None
    if ready_ok:
        return {**base, "object": named, "parts": parts, "beats": beats}
    return {**base, "shape": spec, "parts": parts, "beats": beats}


# ── the checks ───────────────────────────────────────────────────────────────


def check_scene(data: dict[str, Any] | None) -> tuple[dict[str, Any] | None, list[str]]:
    """The model's JSON as a checked scene plus no reasons, or None plus plain-English reasons
    (field paths and limits; the model's own text is not repeated)."""
    if data is None:
        return None, ["reply: must be one JSON object."]
    errs: list[str] = []
    concept = data.get("concept")
    title = _field(data.get("title"), TITLE_MAX, "title", errs)
    if concept not in CONCEPTS:
        errs.append(f"concept: must be one of {', '.join(CONCEPTS)}.")
        return None, errs
    base: dict[str, Any] = {"concept": concept, "title": title, "provenance": "model"}

    if concept == "object3d":
        scene = _object3d(data, base, errs)
        return (scene if title is not None else None), errs

    scene = _flat(data, concept, base, errs)
    return (scene if title is not None and not errs else None), errs


def _flat(
    data: dict[str, Any], concept: str, base: dict[str, Any], errs: list[str]
) -> dict[str, Any] | None:
    if concept in ("process", "structure", "timeline"):
        bounds = {"process": STAGES, "structure": PARTS, "timeline": EVENTS}[concept]
        items = _list_field(data.get("items"), bounds, "items", "entries", errs)
        if items is None:
            return None
        prefix = {"process": "s", "structure": "p", "timeline": "e"}[concept]
        parts = _parts(items, prefix, with_when=concept == "timeline", errs=errs)
        if parts is None:
            return None
        ids = [p["id"] for p in parts]
        if concept == "process":
            loop = data.get("loop") is True and len(parts) >= 3
            beats = _beats(data.get("narration"), [[i] for i in ids], errs)
            return (
                None if beats is None else {**base, "loop": loop, "stages": parts, "beats": beats}
            )
        if concept == "timeline":
            beats = _beats(data.get("narration"), [[i] for i in ids], errs)
            return None if beats is None else {**base, "events": parts, "beats": beats}
        container = _field(data.get("container"), LABEL_MAX, "container", errs)
        beats = _beats(data.get("narration"), [["container"], *[[i] for i in ids]], errs)
        if container is None or beats is None:
            return None
        return {**base, "container": container, "parts": parts, "beats": beats}

    left = _field(data.get("left"), LABEL_MAX, "left", errs)
    right = _field(data.get("right"), LABEL_MAX, "right", errs)
    rows_raw = _list_field(data.get("rows"), ROWS, "rows", "rows", errs)
    if left is None or right is None or rows_raw is None:
        return None
    rows: list[dict[str, str]] = []
    for index, raw in enumerate(rows_raw, start=1):
        path = f"rows[{index - 1}]"
        if not isinstance(raw, dict):
            errs.append(f"{path}: must be an object with aspect, left, right and meaning.")
            continue
        fields = (
            _field(raw.get("aspect"), LABEL_MAX, f"{path}.aspect", errs),
            _field(raw.get("left"), CELL_MAX, f"{path}.left", errs),
            _field(raw.get("right"), CELL_MAX, f"{path}.right", errs),
            _field(raw.get("meaning"), MEANING_MAX, f"{path}.meaning", errs),
        )
        if any(f is None for f in fields):
            continue
        aspect, lcell, rcell, meaning = fields
        assert aspect and lcell and rcell and meaning
        rows.append(
            {"id": f"r{index}", "aspect": aspect, "left": lcell, "right": rcell, "meaning": meaning}
        )
    if len(rows) != len(rows_raw):
        return None
    reveals = [[r["id"]] for r in rows]
    reveals[0] = ["head", *reveals[0]]
    beats = _beats(data.get("narration"), reveals, errs)
    if beats is None:
        return None
    return {**base, "left": left, "right": right, "rows": rows, "beats": beats}


def clean_scene(data: dict[str, Any] | None) -> dict[str, Any] | None:
    """The model's JSON as a checked scene, or None when any field is outside the limits."""
    return check_scene(data)[0]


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
    elif concept == "object3d":
        parts = scene.get("parts")
        if not isinstance(parts, list) or not all(isinstance(p, dict) for p in parts):
            return None
        if isinstance(scene.get("object"), str):
            raw["object"] = scene.get("object")
        else:
            raw["shape"] = scene.get("shape")
        raw["items"] = [
            {**{k: v for k, v in p.items() if k != "id"}, "part": p.get("id")} for p in parts
        ]
        raw["narration"] = [
            {k: v for k, v in b.items() if k in ("say", "reveals", "acts")} for b in beats
        ]
    else:
        return None
    return raw


def revalidate_scene(scene: dict[str, Any]) -> bool:
    """True when a saved scene still passes today's checks and the blocked-word list, unchanged."""
    raw = _raw_from_scene(scene)
    if raw is None or clean_scene(raw) != scene:
        return False
    text = str(scene).lower()
    if any(term in text for term in default_rules().blocked_terms):
        return False
    # No question is at hand here, so no number is allowed: a scene that holds one is made again.
    return not strings_with_stray(scene, set())


def _feedback(reasons: list[str]) -> str:
    """The reasons as a short message for the model's second try: capped, plain characters only."""
    lines: list[str] = []
    for reason in reasons[:REASONS_MAX]:
        text = _SPACE.sub(" ", _FEEDBACK_SAFE.sub("", reason)).strip()[:REASON_CHARS]
        if text:
            lines.append(f"- {text}")
    return (
        "Your last answer had these problems:\n"
        + "\n".join(lines)
        + "\nFix only these and output the full JSON again."
    )


def build_prompt(
    question: str, language: str, restricted: bool, reasons: list[str] | None = None
) -> Prompt:
    scope = SYLLABUS_SCOPE if restricted else OPEN_SCOPE
    system = PROMPT_FILE.read_text(encoding="utf-8").strip().replace("{scope_rule}", scope)
    cleaned = strip_student_tags(question)
    lang_note = "Write all words in Hindi (Devanagari). " if language == "hi" else ""
    user = f"<student_text>\n{cleaned}\n</student_text>\n\n{lang_note}Output the JSON object now."
    if reasons:
        user = f"{user}\n\n{_feedback(reasons)}"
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
    just before the first model call, and returns False when the daily budget is spent: a cache
    hit never reaches it, so a hit costs no budget. A repair attempt is a second model call, so it
    is charged too; if the budget is then spent, no second call is made."""
    language = language if language in LANGUAGES else "en"
    early, text_in, chosen = precheck(question, language, gate, provider, model)
    if early is not None:
        return early
    if not chosen:
        chosen = settings.llm_model_strong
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
        api_key=settings.anthropic_api_key or None,
        thinking_off=True,
    )
    outcome: dict[str, Any] = unavailable("provider_error")
    reasons: list[str] = []
    for attempt in range(MAX_ATTEMPTS):
        if attempt > 0 and charge is not None and not charge():
            return {"kind": "unavailable", "reason": "daily_limit"}
        try:
            reply = actual.complete(build_prompt(text_in, language, restricted, reasons), chosen)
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
            reasons = ["reply: contains words that are not allowed. Use plain, safe words."]
            continue
        scene, reasons = check_scene(data)
        if scene is None:
            outcome = unavailable("checks")
            continue
        # A number our code did not check is never shown (ADR 0006): the model is told where, and
        # asked again with the number written in words.
        stray = strings_with_stray(scene, numbers_of(text_in))
        if stray:
            outcome = unavailable("checks")
            reasons = [
                f"{path}: has a number that is not in the question. Write it in words."
                for path in stray
            ]
            continue
        result = {"kind": "scene", "scene": scene}
        if shared_key is not None and store is not None:
            store.put(shared_key, scene, locale=language, version=PROMPT_VERSION, model=chosen)
        elif cache_key is not None:
            lesson_cache.put(cache_key, result)
        return result
    return outcome
