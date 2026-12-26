"""Migration 0044 is idempotent, reversible, and agrees with the model."""

from __future__ import annotations

import importlib.util
from pathlib import Path

import sqlalchemy as sa
from alembic.migration import MigrationContext
from alembic.operations import Operations

from app.db.models import AnswerReportRow

PATH = Path(__file__).resolve().parents[2] / "migrations" / "versions" / "0044_answer_reports.py"


def _load():
    spec = importlib.util.spec_from_file_location("m0044", PATH)
    assert spec and spec.loader
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


def _run(engine: sa.engine.Engine, step: str) -> None:
    with engine.begin() as conn, Operations.context(MigrationContext.configure(conn)):
        getattr(_load(), step)()


def test_upgrade_downgrade_upgrade_on_sqlite() -> None:
    engine = sa.create_engine("sqlite://")
    _run(engine, "upgrade")
    _run(engine, "upgrade")  # idempotent
    names = {c["name"] for c in sa.inspect(engine).get_columns("answer_reports")}
    assert names == {c.key for c in AnswerReportRow.__table__.columns} == {"id", "day", "reason"}
    _run(engine, "downgrade")
    _run(engine, "downgrade")
    assert "answer_reports" not in sa.inspect(engine).get_table_names()


def test_the_revision_chain_follows_0043() -> None:
    module = _load()
    assert module.down_revision == "0043_improve_events"
