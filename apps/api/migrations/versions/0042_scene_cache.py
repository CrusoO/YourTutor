"""Shared scene cache: one checked scene per normalised question, no learner data.

Creates `scene_cache` (key_hash primary key, the normalised key text, locale, prompt version, model
id, the validated scene JSON, hit_count, created_at, last_hit_at). Idempotent on SQLite and
Postgres: upgrade creates the table only if absent; downgrade drops it only if present.

Revision ID: 0042_scene_cache
Revises: 0041_review_template_key
Create Date: 2026-11-30
"""

from __future__ import annotations

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

revision: str = "0042_scene_cache"
down_revision: str | None = "0041_review_template_key"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None

TABLE = "scene_cache"


def _exists() -> bool:
    return TABLE in sa.inspect(op.get_bind()).get_table_names()


def upgrade() -> None:
    if _exists():
        return
    op.create_table(
        TABLE,
        sa.Column("key_hash", sa.String(64), primary_key=True),
        sa.Column("key_text", sa.String(600), nullable=False),
        sa.Column("locale", sa.String(16), nullable=False),
        sa.Column("prompt_version", sa.String(32), nullable=False),
        sa.Column("model_id", sa.String(120), nullable=False),
        sa.Column("provenance", sa.String(16), nullable=False),
        sa.Column("scene_json", sa.JSON(), nullable=False),
        sa.Column("hit_count", sa.Integer(), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("last_hit_at", sa.DateTime(timezone=True), nullable=True),
    )


def downgrade() -> None:
    if _exists():
        op.drop_table(TABLE)
