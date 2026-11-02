from __future__ import annotations

from collections.abc import Generator
from urllib.parse import quote

from fastapi import HTTPException
from sqlalchemy import create_engine
from sqlalchemy.orm import Session, sessionmaker

from app.config import settings


def database_url(override: str | None = None) -> str:
    if override:
        return override
    # Escaped so a password with "@", ":", "/" or "#" (a managed database may issue one) cannot
    # be read as part of the host.
    user = quote(settings.postgres_user, safe="")
    password = quote(settings.postgres_password, safe="")
    return (
        f"postgresql+psycopg://{user}:{password}"
        f"@{settings.postgres_host}:{settings.postgres_port}/{settings.postgres_db}"
    )


def make_engine(url: str | None = None):
    return create_engine(database_url(url), future=True)


def session_factory(url: str | None = None) -> sessionmaker[Session]:
    return sessionmaker(bind=make_engine(url), autoflush=False, autocommit=False, future=True)


def get_session(url: str | None = None) -> Generator[Session, None, None]:
    factory = session_factory(url)
    session = factory()
    try:
        yield session
        session.commit()
    except HTTPException:
        session.commit()
        raise
    except Exception:
        session.rollback()
        raise
    finally:
        session.close()


def get_db() -> Generator[Session, None, None]:
    yield from get_session()
