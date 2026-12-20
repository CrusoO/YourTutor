"""Help improve Brownie: an adult's own choice to send anonymous practice outcomes.

Rules, all enforced here and nowhere else:

- Only a learner recorded as an adult (`StudentRow.is_adult is True`) can turn it on. An unknown
  answer is not an adult: the deployment-wide stand-in that development uses is NOT consulted.
- A guest cannot turn it on. It is off until the learner says yes, and saying no is always allowed.
- An event carries the day, the kind of problem, whether help was used, whether the answer was
  right and an optional mistake id. No learner id, no text, no time of day is stored.
- The whole feature is behind `improve_events_enabled` (off by default).
"""

from __future__ import annotations

from typing import Any

from fastapi import HTTPException
from sqlalchemy.orm import Session

from app.auth.actor import Actor
from app.auth.authz import FORBIDDEN, student_or_404
from app.auth.consent import is_guest
from app.auth.security import now_utc
from app.config import settings
from app.db.models import ImproveEventRow, StudentRow


def _student(session: Session, actor: Actor) -> StudentRow:
    if not actor.is_student or actor.student_id is None:
        raise FORBIDDEN
    return student_or_404(session, actor.student_id)


def _eligible(session: Session, student: StudentRow) -> bool:
    """Adult, signed in (not a guest), and the feature is switched on for this deployment."""
    return (
        settings.improve_events_enabled
        and student.is_adult is True
        and not is_guest(session, student.id)
    )


def status(session: Session, actor: Actor) -> dict[str, Any]:
    student = _student(session, actor)
    available = _eligible(session, student)
    return {"available": available, "on": available and student.improve_opt_in_at is not None}


def set_opt_in(session: Session, actor: Actor, on: bool) -> dict[str, Any]:
    student = _student(session, actor)
    if not on:
        student.improve_opt_in_at = None
        session.flush()
        return {"available": _eligible(session, student), "on": False}
    if not _eligible(session, student):
        raise HTTPException(status_code=403, detail="adults_only")
    if student.improve_opt_in_at is None:
        student.improve_opt_in_at = now_utc()
        session.flush()
    return {"available": True, "on": True}


def record_event(
    session: Session, actor: Actor, family: str, helped: bool, correct: bool, gap: str | None
) -> None:
    student = _student(session, actor)
    if not _eligible(session, student):
        raise HTTPException(status_code=403, detail="adults_only")
    if student.improve_opt_in_at is None:
        raise HTTPException(status_code=403, detail="not_opted_in")
    session.add(
        ImproveEventRow(
            day=now_utc().date(), family=family, helped=helped, correct=correct, gap=gap
        )
    )
    session.flush()


__all__ = ["record_event", "set_opt_in", "status"]
