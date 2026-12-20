from __future__ import annotations

from typing import Any

from fastapi import APIRouter, Response
from pydantic import BaseModel, ConfigDict, Field, StrictBool

from app.auth.deps import ActorDep, DbSession
from app.improve import service

router = APIRouter(tags=["improve"])


class OptIn(BaseModel):
    model_config = ConfigDict(extra="forbid")

    on: StrictBool


class EventIn(BaseModel):
    """Structured fields only. A pattern, not free text: nothing a person typed can fit here."""

    model_config = ConfigDict(extra="forbid")

    family: str = Field(pattern=r"^[a-z0-9][a-z0-9_.-]{0,39}$")
    helped: StrictBool
    correct: StrictBool
    gap: str | None = Field(default=None, pattern=r"^[A-Za-z0-9][A-Za-z0-9_.-]{0,59}$")


@router.get("/students/me/improve")
def get_improve(db: DbSession, actor: ActorDep) -> dict[str, Any]:
    return service.status(db, actor)


@router.put("/students/me/improve")
def put_improve(body: OptIn, db: DbSession, actor: ActorDep) -> dict[str, Any]:
    return service.set_opt_in(db, actor, body.on)


@router.post("/improve/events", status_code=204)
def post_event(body: EventIn, db: DbSession, actor: ActorDep) -> Response:
    service.record_event(db, actor, body.family, body.helped, body.correct, body.gap)
    return Response(status_code=204)
