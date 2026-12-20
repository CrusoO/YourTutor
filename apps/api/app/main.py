from __future__ import annotations

import asyncio
import logging
import uuid
from collections.abc import AsyncIterator
from contextlib import asynccontextmanager

from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from starlette.types import ASGIApp, Receive, Scope, Send

from app.actions.router import router as actions_router
from app.auth.admin import router as admin_router
from app.auth.agreements_router import router as agreements_router
from app.auth.router import router as auth_router
from app.classes.router import router as classes_router
from app.config import (
    production_config_errors,
    production_flag_errors,
    production_secret_errors,
    reviewers_only_errors,
    settings,
)
from app.content_review.router import router as content_review_router
from app.dev.router import router as dev_router
from app.doubt.router import router as doubt_router
from app.explain.router import router as explain_router
from app.groups.router import router as groups_router
from app.health import database_ready, ping_redis
from app.helplines import unverified_helplines
from app.improve.router import router as improve_router
from app.metrics.router import router as metrics_router
from app.notebook.router import router as notebook_router
from app.offline.router import router as offline_router
from app.practice.router import router as practice_router
from app.proxy import (
    client_ip,
    header_ignored_from_loopback,
    note_ignored_header,
    trusted_networks,
)
from app.ratelimit import limiter, session_key
from app.records.router import router as records_router
from app.registries.startup import validate_startup_config
from app.research.router import router as research_router
from app.video_jobs.router import router as video_jobs_router
from app.voice.router import router as voice_router

logger = logging.getLogger("yourtutor.access")


@asynccontextmanager
async def lifespan(_: FastAPI) -> AsyncIterator[None]:
    validate_startup_config()  # unknown JURISDICTION_PROFILE etc. stops startup
    trusted_networks()  # a bad TRUSTED_PROXIES entry stops startup
    misconfigured = reviewers_only_errors(settings)
    if misconfigured:
        raise RuntimeError(f"Refusing to start: {'; '.join(misconfigured)}.")
    unsafe = production_flag_errors(settings)
    if unsafe:
        raise RuntimeError(
            f"Refusing to start: APP_ENV=production but {', '.join(unsafe)} "
            "is on. These switches are for local development only; turn them off."
        )
    default_secrets = production_secret_errors(settings)
    if default_secrets:
        raise RuntimeError(
            f"Refusing to start: APP_ENV=production but {', '.join(default_secrets)} still has "
            "its development default. Set a real value in the environment."
        )
    # Production refuses to start while any shown helpline is unverified (config/helplines.yaml).
    unsafe_config = production_config_errors(settings, unverified_helplines=unverified_helplines)
    if unsafe_config:
        raise RuntimeError(
            f"Refusing to start: APP_ENV=production but {'; '.join(unsafe_config)}. "
            "Set real values in the environment."
        )
    check_database_schema()
    yield


def check_database_schema() -> None:
    """Stop a production start on a database that is behind; shout about it anywhere else."""
    from app.db.schema_check import check_schema
    from app.db.session import make_engine

    engine = make_engine()
    try:
        check_schema(
            engine,
            production=settings.app_env.lower() == "production",
            auto_migrate=settings.auto_migrate,
        )
    finally:
        engine.dispose()


_LOCAL_ORIGINS = (
    "http://localhost:3000",
    "http://127.0.0.1:3000",
    "http://localhost:3001",
    "http://127.0.0.1:3001",
)


def allowed_origins(extra: str, *, production: bool = False) -> list[str]:
    """Local origins plus explicit extras (e.g. a PC's LAN address for phone preview).

    In production the local origins are left out: only the listed extras are allowed.
    """
    origins = [] if production else list(_LOCAL_ORIGINS)
    for raw in extra.split(","):
        origin = raw.strip()
        if not origin:
            continue
        if "*" in origin:
            raise ValueError("CORS_EXTRA_ORIGINS: a wildcard origin is not allowed")
        origins.append(origin)
    return origins


# REVIEWERS_ONLY: the only paths still served. Exact paths, plus /staff/review and below. The
# list is REVIEWER_PATHS (app/auth/deps.py) minus /auth/request-otp (no email is sent) plus the
# health routes. Interactive docs and /openapi.json are not listed, so they are closed too.
REVIEWERS_ONLY_EXACT = (
    "/health",
    "/ready",
    "/auth/me",
    "/auth/options",
    "/auth/verify-otp",
    "/agreements/me",
    "/agreements/reviewer",
)
REVIEWERS_ONLY_PREFIX = "/staff/review"


def reviewers_only_allows(path: str) -> bool:
    if path in REVIEWERS_ONLY_EXACT or path == REVIEWERS_ONLY_PREFIX:
        return True
    return path.startswith(REVIEWERS_ONLY_PREFIX + "/")


API_PREFIX = "/api"


def without_api_prefix(path: str) -> str:
    """`/api/health` -> `/health`. The web app calls the API under `/api` on one host; a host that
    hands the function the full path (not the rewritten one) must still reach the same routes."""
    if path == API_PREFIX:
        return "/"
    return path[len(API_PREFIX) :] if path.startswith(API_PREFIX + "/") else path


class StripApiPrefixMiddleware:
    """Outermost layer: remove a leading `/api` from the path before anything else sees it."""

    def __init__(self, app: ASGIApp) -> None:
        self.app = app

    async def __call__(self, scope: Scope, receive: Receive, send: Send) -> None:
        if scope["type"] in ("http", "websocket"):
            stripped = without_api_prefix(scope["path"])
            if stripped != scope["path"]:
                scope = dict(scope)
                scope["path"] = stripped
                if scope.get("raw_path"):
                    scope["raw_path"] = stripped.encode()
        await self.app(scope, receive, send)


class ReviewersOnlyMiddleware:
    """With REVIEWERS_ONLY on, answer 404 for every path outside the allowlist (per request)."""

    def __init__(self, app: ASGIApp) -> None:
        self.app = app

    async def __call__(self, scope: Scope, receive: Receive, send: Send) -> None:
        if (
            settings.reviewers_only
            and scope["type"] in ("http", "websocket")
            and not reviewers_only_allows(scope["path"])
        ):
            logging.getLogger(__name__).warning("reviewers-only: refused path %s", scope["path"])
            if scope["type"] == "http":
                await JSONResponse({"detail": "not available"}, status_code=404)(
                    scope, receive, send
                )
            else:
                await send({"type": "websocket.close", "code": 1008})
            return
        await self.app(scope, receive, send)


app = FastAPI(title="YourTutor API", version="0.2.0", lifespan=lifespan)
app.add_middleware(ReviewersOnlyMiddleware)  # added first, so CORS wraps its 404s
app.add_middleware(
    CORSMiddleware,
    allow_origins=allowed_origins(
        settings.cors_extra_origins, production=settings.app_env.strip().lower() == "production"
    ),
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)
app.add_middleware(StripApiPrefixMiddleware)  # added last, so it runs first
app.include_router(auth_router)
app.include_router(agreements_router)
app.include_router(research_router)
app.include_router(offline_router)
app.include_router(metrics_router)
app.include_router(admin_router)
app.include_router(dev_router)
app.include_router(video_jobs_router)
app.include_router(voice_router)
app.include_router(explain_router)
app.include_router(doubt_router)
app.include_router(practice_router)
app.include_router(notebook_router)
app.include_router(actions_router)
app.include_router(groups_router)
app.include_router(classes_router)
app.include_router(improve_router)
app.include_router(records_router)
app.include_router(content_review_router)


def access_log_line(method: str, path: str, status: int) -> str:
    """Path only — query strings are never logged."""
    return f"{method} {path} {status}"


@app.middleware("http")
async def rate_limit(request: Request, call_next):  # type: ignore[no-untyped-def]
    note_ignored_header(request)
    if settings.rate_limit_enabled and request.method != "OPTIONS":
        wait = limiter.check(
            client_ip(request), request.url.path, session=session_key(request.headers)
        )
        if wait is not None:
            return JSONResponse(
                {"detail": "too many requests"}, status_code=429, headers={"Retry-After": str(wait)}
            )
    return await call_next(request)


@app.middleware("http")
async def access_log_no_query(request: Request, call_next):  # type: ignore[no-untyped-def]
    response = await call_next(request)
    logger.info(access_log_line(request.method, request.url.path, response.status_code))
    return response


@app.exception_handler(Exception)
async def unhandled(request: Request, exc: Exception) -> JSONResponse:
    """Never show a student or guardian a stack trace; the log has it, keyed by the request id."""
    request_id = request.headers.get("x-request-id") or uuid.uuid4().hex[:12]
    logger.error(
        "unhandled error %s on %s %s", request_id, request.method, request.url.path, exc_info=exc
    )
    return JSONResponse(
        {"detail": "something went wrong", "request_id": request_id},
        status_code=500,
        headers={"X-Request-Id": request_id},
    )


@app.get("/health")
def health() -> dict[str, str]:
    return {"status": "ok", "service": "api"}


@app.get("/ready")
async def ready() -> JSONResponse:
    """Ready when the database answers `select 1`; 503 with a plain body when it does not."""
    database = await database_ready()
    redis = await asyncio.to_thread(ping_redis)  # reported only: nothing here needs Redis yet
    body: dict[str, object] = {
        "status": "ok" if database else "unavailable",
        "database": "ok" if database else "down",
        "redis": redis,
        "forwarded_header_ignored": header_ignored_from_loopback(),
    }
    if database:
        body["allow_draft_content"] = settings.allow_draft_content
    return JSONResponse(body, status_code=200 if database else 503)
