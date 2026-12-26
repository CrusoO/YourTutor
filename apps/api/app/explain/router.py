"""POST /explain: an in-depth, first-principles explanation of a typed question."""

from __future__ import annotations

import json
import uuid
from collections.abc import Callable, Iterator
from typing import Any, Literal

from fastapi import APIRouter
from fastapi.responses import StreamingResponse
from pydantic import BaseModel, ConfigDict, Field

from app.auth.authz import FORBIDDEN
from app.auth.consent import has_scope, is_guest
from app.auth.deps import ActorDep, DbSession
from app.auth.security import now_utc
from app.budget import llm_budget, llm_student_budget
from app.config import settings
from app.conversation.voice import fallback_turn, register_for_grade
from app.db.models import AnswerReportRow, StudentRow
from app.explain import proof, usage
from app.explain.answer_guard import enforce_no_leak, known_text, load_active_item
from app.explain.chat_stream import final, stream_reply
from app.explain.converse import ScreenContext
from app.explain.scene_cache import SceneStore
from app.explain.service import Gate, explain
from app.explain.service_answer import PROMPT_VERSION as ANSWER_PROMPT_VERSION
from app.explain.service_answer import build_answer
from app.explain.service_chat import build_chat, can_stream, prepare_chat
from app.explain.service_converse import build_converse
from app.explain.service_lesson import (
    build_lesson,
    build_opening,
    build_rest,
    clean_client_opening,
)
from app.explain.service_scene import build_scene, revalidate_scene
from app.explain.story import build_story
from app.safety import guarded_llm_route, is_paused
from app.safety_classifier import get_classifier

router = APIRouter(prefix="/explain", tags=["explain"])

BUSY: dict[str, Any] = {"kind": "unavailable", "reason": "daily_limit"}


def _over_budget(student_id: object = None) -> bool:
    """True when this learner's daily limit (LLM_DAILY_CAP_PER_STUDENT) or today's model budget
    for the whole API (LLM_DAILY_CAP) is spent. The learner's own limit is checked first, so a
    learner who is over it does not use up anyone else's share."""
    if not llm_student_budget.charge(student_id, settings.llm_daily_cap_per_student):
        return True
    return not llm_budget.charge(settings.llm_daily_cap)


def _recorded(
    db: DbSession,
    student_id: object,
    route: str,
    language: str,
    version: str,
    run: Callable[[], dict[str, Any]],
) -> dict[str, Any]:
    """Run a model route so that only a real model call is counted against the daily caps (a
    request refused for consent, an off switch, a missing key or unsafe words never is), and so
    each call leaves a tokens-only `llm_calls` row. A spent cap answers "busy"."""
    with usage.recording(
        db,
        route,
        language,
        version,
        charger=lambda: not _over_budget(student_id),
        app_charger=lambda: llm_budget.charge(settings.llm_daily_cap),
    ) as rec:
        result = run()
    return dict(BUSY) if rec.spent else result


class ExplainIn(BaseModel):
    model_config = ConfigDict(extra="forbid")

    prompt: str = Field(max_length=2000)
    language: str = Field(default="en", max_length=16)


class LessonIn(ExplainIn):
    # The opening the student has already seen, sent back so the rest can follow from it.
    opening: list[dict[str, Any]] | None = Field(default=None, max_length=4)


class ChatMessage(BaseModel):
    model_config = ConfigDict(extra="forbid")

    role: str = Field(pattern="^(user|assistant)$")
    content: str = Field(max_length=1000)


class ChatIn(BaseModel):
    model_config = ConfigDict(extra="forbid")

    prompt: str = Field(max_length=500)
    language: str = Field(default="en", max_length=16)
    history: list[ChatMessage] = Field(default_factory=list, max_length=20)
    # The student's own open practice session. When given, the reply never gives away the answer
    # to the item on screen before two hints and an attempt.
    session_id: uuid.UUID | None = None


@router.post("")
def explain_question(body: ExplainIn, db: DbSession, actor: ActorDep) -> dict[str, Any]:
    if not actor.is_student or actor.student_id is None:
        raise FORBIDDEN
    guest = is_guest(db, actor.student_id)
    # A guest holds no AI consent, so a guest is served only where the owner has switched that on.
    allowed = (
        settings.explain_guests_enabled
        if guest
        else has_scope(db, actor.student_id, "ai_processing")
    )
    gate = Gate(enabled=settings.explain_enabled, allowed=allowed)
    student_id = actor.student_id
    result = _recorded(
        db,
        student_id,
        "explain.explain",
        body.language,
        "explain/v1",
        lambda: guarded_llm_route(
            db,
            student_id,
            "explain",
            body.prompt,
            body.language,
            lambda: explain(body.prompt, body.language, gate, restricted=True),
        ),
    )
    if result["kind"] == "explanation":
        # The web client calls /explain/story separately in parallel to get the animated story.
        # /explain only needs to provide a text fallback for the client.
        source = proof.video_source(result["title"], result["sections"])
        result["video"] = {"source": source, "proof": proof.sign(actor.student_id, source)}
    return result


def _lesson_gate(db: DbSession, actor: ActorDep) -> tuple[Gate, bool]:
    """The consent gate for any lesson call, and whether the caller is a guest."""
    if not actor.is_student or actor.student_id is None:
        raise FORBIDDEN
    guest = is_guest(db, actor.student_id)
    allowed = (
        settings.explain_guests_enabled
        if guest
        else has_scope(db, actor.student_id, "ai_processing")
    )
    return Gate(enabled=settings.explain_enabled, allowed=allowed), guest


@router.post("/lesson")
def explain_lesson(body: LessonIn, db: DbSession, actor: ActorDep) -> dict[str, Any]:
    """A student question compiled into structured interactive lesson blocks (JSON).

    Without `opening`: returns {kind:"lesson", level, objectives,
    blocks:[hook|predict|widget|explain|check|transfer|recap]}.
    With the `opening` the student has already seen (from /explain/lesson/opening): returns
    {kind:"rest", blocks:[...]}, the remaining blocks written to follow it.
    The same consent gate and safety screen as /explain apply.
    """
    gate, _ = _lesson_gate(db, actor)
    assert actor.student_id is not None  # _lesson_gate refuses anyone else
    student_id = actor.student_id
    if body.opening is not None:
        opening = clean_client_opening(body.opening)
        if opening is None:
            return {"kind": "unavailable", "reason": "bad_opening"}
        return _recorded(
            db,
            student_id,
            "explain.lesson_rest",
            body.language,
            "lesson",
            lambda: guarded_llm_route(
                db,
                student_id,
                "lesson",
                body.prompt,
                body.language,
                lambda: build_rest(body.prompt, body.language, opening, gate, restricted=True),
            ),
        )
    return _recorded(
        db,
        student_id,
        "explain.lesson",
        body.language,
        "lesson",
        lambda: guarded_llm_route(
            db,
            student_id,
            "lesson",
            body.prompt,
            body.language,
            lambda: build_lesson(body.prompt, body.language, gate, restricted=True),
        ),
    )


@router.post("/scene")
def explain_scene(body: ExplainIn, db: DbSession, actor: ActorDep) -> dict[str, Any]:
    """A typed question drawn as a small diagram: the model fills the slots of one of four kinds
    (process, structure, comparison, timeline), code checks every field and the app draws it.

    Returns {kind:"scene", scene:{...}} where the scene is always marked provenance "model": nothing
    here checks the facts. Needs EXPLAIN_ENABLED and EXPLAIN_SCENE_ENABLED, the student's
    ai_processing consent, a model key and room in the daily cap (a saved scene from the shared
    cache costs none). Same safety screen as /explain.
    """
    gate, _ = _lesson_gate(db, actor)
    gate = Gate(enabled=gate.enabled and settings.explain_scene_enabled, allowed=gate.allowed)
    assert actor.student_id is not None  # _lesson_gate refuses anyone else
    days = settings.explain_scene_cache_days
    store = SceneStore(db, days, revalidate_scene) if days > 0 else None
    # The budget is charged just before a model call: a saved scene is free.
    student_id = actor.student_id
    return _recorded(
        db,
        student_id,
        "explain.scene",
        body.language,
        "scene",
        lambda: guarded_llm_route(
            db,
            student_id,
            "scene",
            body.prompt,
            body.language,
            lambda: build_scene(body.prompt, body.language, gate, restricted=True, store=store),
        ),
    )


@router.post("/lesson/opening")
def explain_lesson_opening(body: ExplainIn, db: DbSession, actor: ActorDep) -> dict[str, Any]:
    """Just the first two blocks of a lesson (a hook and a prediction), fast.

    Returns {kind:"opening", level, objectives, blocks:[hook, predict]}. The student can start at
    once; the rest comes from /explain/lesson with this opening sent back.
    """
    gate, _ = _lesson_gate(db, actor)
    assert actor.student_id is not None  # _lesson_gate refuses anyone else
    student_id = actor.student_id
    return _recorded(
        db,
        student_id,
        "explain.lesson_opening",
        body.language,
        "lesson",
        lambda: guarded_llm_route(
            db,
            student_id,
            "lesson",
            body.prompt,
            body.language,
            lambda: build_opening(body.prompt, body.language, gate, restricted=True),
        ),
    )


class _ChatTurn:
    """What a chat request needs, worked out once so the plain and streamed routes agree."""

    def __init__(self, body: ChatIn, db: DbSession, actor: ActorDep) -> None:
        assert actor.student_id is not None
        self.student_id = actor.student_id
        guest = is_guest(db, actor.student_id)
        allowed = (
            settings.explain_guests_enabled
            if guest
            else has_scope(db, actor.student_id, "ai_processing")
        )
        self.gate = Gate(enabled=settings.explain_enabled, allowed=allowed)
        self.history = [{"role": m.role, "content": m.content} for m in body.history]
        student = db.get(StudentRow, actor.student_id)
        self.register = register_for_grade(student.grade if student else None)
        self.active = load_active_item(db, actor.student_id, body.session_id)
        self.body = body

    def with_fallback(self, result: dict[str, Any]) -> dict[str, Any]:
        """Never a bare error: an honest authored line and the next choices. `kind` and `reason`
        are unchanged, so a client that ignores `fallback` behaves as before."""
        if result.get("kind") == "unavailable":
            turns = sum(1 for m in self.history if m["role"] == "assistant")
            result["fallback"] = fallback_turn(
                str(result.get("reason", "")), self.register, self.body.language, turns
            )
        return result


def _run_chat(turn: _ChatTurn, db: DbSession) -> dict[str, Any]:
    body = turn.body
    result = _recorded(
        db,
        turn.student_id,
        "explain.chat",
        body.language,
        "tutor/v2",
        lambda: guarded_llm_route(
            db,
            turn.student_id,
            "chat",
            body.prompt,
            body.language,
            lambda: enforce_no_leak(
                lambda rule: build_chat(
                    body.prompt,
                    body.language,
                    turn.history,
                    turn.gate,
                    restricted=True,
                    register=turn.register,
                    extra_rule=rule,
                    known=known_text(turn.active),
                ),
                turn.active,
                body.language,
            ),
        ),
    )
    return turn.with_fallback(result)


@router.post("/chat")
def explain_chat(body: ChatIn, db: DbSession, actor: ActorDep) -> dict[str, Any]:
    """Socratic tutor: one short reply to a student's follow-up question.

    The client sends the full conversation history with each request (stateless server).
    Returns {kind:"reply", text, language} or a gate/safety signal. When no reply can be given,
    {kind:"unavailable", reason, fallback:{reason, text, offers}} carries an authored line.
    """
    if not actor.is_student or actor.student_id is None:
        raise FORBIDDEN
    return _run_chat(_ChatTurn(body, db, actor), db)


class AnswerIn(BaseModel):
    """One question for the answer lane. `level` and `style` shape the prompt only: they are never
    stored, logged or sent anywhere else."""

    model_config = ConfigDict(extra="forbid")

    prompt: str = Field(max_length=500)
    language: str = Field(default="en", max_length=16)
    level: str | None = Field(default=None, pattern="^(new|shaky|getting_there|strong)$")
    style: str | None = Field(default=None, pattern="^(steps|simple|short)$")
    session_id: uuid.UUID | None = None


@router.post("/answer")
def explain_answer(body: AnswerIn, db: DbSession, actor: ActorDep) -> dict[str, Any]:
    """Ask before telling: a Class 9-12 maths or science question answered as a checked AnswerSpec.

    Returns {kind:"answer", nudge, answer, steps:[{say, value}], check_question, follow_ups,
    topic_guess}: show `nudge` first and the rest behind a "Show the answer" control. Every number
    in `answer` and `steps` was computed by our code. Or a gate, scope or safety result. Needs
    EXPLAIN_ENABLED and EXPLAIN_ANSWER_ENABLED and the learner's ai_processing consent (given at
    sign-up). The daily caps count only a real model call. Typed text is not stored.
    """
    if not actor.is_student or actor.student_id is None:
        raise FORBIDDEN
    student_id = actor.student_id
    guest = is_guest(db, student_id)
    # Signing up is the consent: a guest never reaches the model here, whatever
    # EXPLAIN_GUESTS_ENABLED says (that switch is for the older chat routes only).
    allowed = False if guest else has_scope(db, student_id, "ai_processing")
    gate = Gate(
        enabled=settings.explain_enabled and settings.explain_answer_enabled, allowed=allowed
    )
    student = db.get(StudentRow, student_id)
    register = register_for_grade(student.grade if student else None)
    curriculum = student.curriculum_id if student else ""
    active = load_active_item(db, student_id, body.session_id)
    result = _recorded(
        db,
        student_id,
        "explain.answer",
        body.language,
        ANSWER_PROMPT_VERSION,
        lambda: guarded_llm_route(
            db,
            student_id,
            "answer",
            body.prompt,
            body.language,
            lambda: build_answer(
                body.prompt,
                body.language,
                gate,
                curriculum_id=curriculum,
                register=register,
                level=body.level,
                style=body.style,
                active=active,
            ),
        ),
    )
    if result.get("kind") == "unavailable":
        turns = 0
        result["fallback"] = fallback_turn(
            str(result.get("reason", "")), register, body.language, turns
        )
    return result


@router.get("/answer/access")
def explain_answer_access(db: DbSession, actor: ActorDep) -> dict[str, Any]:
    """Whether this learner may use the answer lane: no model call, no budget, no text. The web asks
    this before it sends a question, so a guest never posts a question to a lane that would refuse
    it. {enabled: the lane is switched on here, allowed: the learner has signed up for AI help,
    reason: "guest" (not signed up) or "consent" (signed in, agreement item missing) or null}."""
    if not actor.is_student or actor.student_id is None:
        raise FORBIDDEN
    guest = is_guest(db, actor.student_id)
    allowed = False if guest else has_scope(db, actor.student_id, "ai_processing")
    return {
        "enabled": settings.explain_enabled and settings.explain_answer_enabled,
        "allowed": bool(allowed),
        "reason": None if allowed else ("guest" if guest else "consent"),
    }


class ReportIn(BaseModel):
    """A reason code and nothing else: no free text, no question, no answer, no id."""

    model_config = ConfigDict(extra="forbid")

    reason: Literal["wrong_number", "wrong_idea", "confusing", "off_topic", "other"]


@router.post("/report")
def report_mistake(body: ReportIn, db: DbSession, actor: ActorDep) -> dict[str, bool]:
    """ "Report a mistake" on an answer. Stores the day and the reason code only, so a report
    cannot be traced to a learner and holds none of the learner's words (ADR 0006)."""
    if not actor.is_student or actor.student_id is None:
        raise FORBIDDEN
    db.add(AnswerReportRow(day=now_utc().date(), reason=body.reason))
    db.flush()
    return {"ok": True}


class ConverseIn(ChatIn):
    """One spoken turn: what was said, the conversation so far, and what is on screen."""

    screen: ScreenContext = Field(default_factory=ScreenContext)


@router.post("/converse")
def explain_converse(body: ConverseIn, db: DbSession, actor: ActorDep) -> dict[str, Any]:
    """A live tutor turn: understand what the learner means given their screen, and answer.

    Returns {kind:"turn", intent, say:[sentences], actions:[...], language} (every action already
    checked against the screen sent), or the same gate and safety signals as POST /explain/chat.
    """
    if not actor.is_student or actor.student_id is None:
        raise FORBIDDEN
    turn = _ChatTurn(body, db, actor)
    result = _recorded(
        db,
        turn.student_id,
        "explain.converse",
        body.language,
        "converse/v1",
        lambda: guarded_llm_route(
            db,
            turn.student_id,
            "chat",
            body.prompt,
            body.language,
            lambda: build_converse(
                body.prompt, body.language, turn.history, turn.gate, body.screen, turn.register
            ),
        ),
    )
    return turn.with_fallback(result)


def _sse(event: dict[str, Any]) -> str:
    return f"data: {json.dumps(event, ensure_ascii=False)}\n\n"


def _sse_response(events: Iterator[str]) -> StreamingResponse:
    return StreamingResponse(
        events,
        media_type="text/event-stream",
        headers={"Cache-Control": "no-cache", "X-Accel-Buffering": "no"},
    )


def _once(result: dict[str, Any]) -> StreamingResponse:
    return _sse_response(iter([_sse(final(result))]))


@router.post("/chat/stream")
def explain_chat_stream(body: ChatIn, db: DbSession, actor: ActorDep) -> StreamingResponse:
    """The same reply as POST /explain/chat, sent as server-sent events.

    Each event is a JSON line `data: {...}`: `{"type":"delta","text":"..."}` carries one checked
    sentence; the last event is `{"type":"final","result":{...}}`, the same body /explain/chat
    returns. Keep the final result: it replaces what was shown if the guard had to step in.
    Anything decided before a model is called (distress, refusal, pause, no consent) arrives as a
    lone `final`. The same checks apply as on the plain route.
    """
    if not actor.is_student or actor.student_id is None:
        raise FORBIDDEN
    turn = _ChatTurn(body, db, actor)
    # Streaming shows text before the whole reply exists, so it is used only when no check needs
    # the whole reply (the output classifier) and the chat is not paused.
    if get_classifier() is not None or is_paused(db, turn.student_id):
        return _once(_run_chat(turn, db))
    prepared = prepare_chat(
        body.prompt,
        body.language,
        turn.history,
        turn.gate,
        restricted=True,
        register=turn.register,
    )
    if isinstance(prepared, dict):  # decided before any model call: the shared distress flow
        early = guarded_llm_route(
            db, turn.student_id, "chat", body.prompt, body.language, lambda: prepared
        )
        return _once(turn.with_fallback(early))
    if not can_stream(prepared.model):
        return _once(_run_chat(turn, db))
    # A model call is now certain: count it (a refusal above cost nothing).
    if _over_budget(turn.student_id):
        return _once(turn.with_fallback(dict(BUSY)))

    def events() -> Iterator[str]:
        for event in stream_reply(prepared, turn.active):
            if event["type"] == "final":
                event = final(turn.with_fallback(event["result"]))
            yield _sse(event)

    return _sse_response(events())


@router.post("/story")
def explain_story(body: ExplainIn, db: DbSession, actor: ActorDep) -> dict[str, Any]:
    """The question planned as an animated story, written scene by scene and signed."""
    if not actor.is_student or actor.student_id is None:
        raise FORBIDDEN
    guest = is_guest(db, actor.student_id)
    allowed = (
        settings.explain_guests_enabled
        if guest
        else has_scope(db, actor.student_id, "ai_processing")
    )
    gate = Gate(enabled=settings.explain_enabled, allowed=allowed)
    student_id = actor.student_id
    result = _recorded(
        db,
        student_id,
        "explain.story",
        body.language,
        "story",
        lambda: guarded_llm_route(
            db,
            student_id,
            "story",
            body.prompt,
            body.language,
            lambda: build_story(body.prompt, body.language, gate, restricted=True),
        ),
    )
    if result["kind"] == "story":
        result["proof"] = proof.sign(actor.student_id, result["story"])
    return result
