"""Report a mistake: the day and a reason code, no identity and no text (ADR 0006).

Creates `answer_reports` (day, reason). Idempotent on SQLite and Postgres.

Revision ID: 0044_answer_reports
Revises: 0043_improve_events
Create Date: 2026-12-23
"""

from __future__ import annotations

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

revision: str = "0044_answer_reports"
down_revision: str | None = "0043_improve_events"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None

TABLE = "answer_reports"


def _has_table() -> bool:
    return TABLE in sa.inspect(op.get_bind()).get_table_names()


def upgrade() -> None:
    if not _has_table():
        op.create_table(
            TABLE,
            sa.Column("id", sa.Integer(), primary_key=True, autoincrement=True),
            sa.Column("day", sa.Date(), nullable=False),
            sa.Column("reason", sa.String(24), nullable=False),
        )
        op.create_index("ix_answer_reports_day", TABLE, ["day"])


def downgrade() -> None:
    if _has_table():
        op.drop_index("ix_answer_reports_day", table_name=TABLE)
        op.drop_table(TABLE)
