"""Migration 0043 is idempotent, reversible, and agrees with the model."""

from __future__ import annotations

import importlib.util
from pathlib import Path

import sqlalchemy as sa
from alembic.migration import MigrationContext
from alembic.operations import Operations

from app.db.models import ImproveEventRow

PATH = Path(__file__).resolve().parents[2] / "migrations" / "versions" / "0043_improve_events.py"


def _load():
    spec = importlib.util.spec_from_file_location("m0043", PATH)
    assert spec and spec.loader
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


def _run(engine: sa.engine.Engine, step: str) -> None:
    with engine.begin() as conn, Operations.context(MigrationContext.configure(conn)):
        getattr(_load(), step)()


def _students(engine: sa.engine.Engine) -> None:
    with engine.begin() as conn:
        conn.execute(sa.text("create table students (id integer primary key)"))


def test_upgrade_downgrade_upgrade_on_sqlite() -> None:
    engine = sa.create_engine("sqlite://")
    _students(engine)
    _run(engine, "upgrade")
    _run(engine, "upgrade")  # idempotent
    names = {c["name"] for c in sa.inspect(engine).get_columns("improve_events")}
    assert names == {c.key for c in ImproveEventRow.__table__.columns}
    assert "improve_opt_in_at" in {c["name"] for c in sa.inspect(engine).get_columns("students")}
    _run(engine, "downgrade")
    _run(engine, "downgrade")
    assert "improve_events" not in sa.inspect(engine).get_table_names()
    assert "improve_opt_in_at" not in {
        c["name"] for c in sa.inspect(engine).get_columns("students")
    }
