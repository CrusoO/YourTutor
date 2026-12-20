"""Help improve Brownie: an adult's opt-in time and anonymous practice outcomes.

Adds `students.improve_opt_in_at` and creates `improve_events` (day, family, helped, correct, gap;
no learner, device or session id). Idempotent on SQLite and Postgres: upgrade adds each only if
absent; downgrade removes each only if present.

Revision ID: 0043_improve_events
Revises: 0042_scene_cache
Create Date: 2026-12-18
"""

from __future__ import annotations

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

revision: str = "0043_improve_events"
down_revision: str | None = "0042_scene_cache"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None

TABLE = "improve_events"


def _has_table() -> bool:
    return TABLE in sa.inspect(op.get_bind()).get_table_names()


def _has_column() -> bool:
    columns = sa.inspect(op.get_bind()).get_columns("students")
    return any(c["name"] == "improve_opt_in_at" for c in columns)


def upgrade() -> None:
    if not _has_column():
        with op.batch_alter_table("students") as batch:
            batch.add_column(
                sa.Column("improve_opt_in_at", sa.DateTime(timezone=True), nullable=True)
            )
    if not _has_table():
        op.create_table(
            TABLE,
            sa.Column("id", sa.Integer(), primary_key=True, autoincrement=True),
            sa.Column("day", sa.Date(), nullable=False),
            sa.Column("family", sa.String(40), nullable=False),
            sa.Column("helped", sa.Boolean(), nullable=False),
            sa.Column("correct", sa.Boolean(), nullable=False),
            sa.Column("gap", sa.String(60), nullable=True),
        )
        op.create_index("ix_improve_events_day", TABLE, ["day"])


def downgrade() -> None:
    if _has_table():
        op.drop_index("ix_improve_events_day", table_name=TABLE)
        op.drop_table(TABLE)
    if _has_column():
        with op.batch_alter_table("students") as batch:
            batch.drop_column("improve_opt_in_at")
