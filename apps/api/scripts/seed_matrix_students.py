"""Seed the students the end-to-end matrix signs in as (apps/web/e2e-matrix). Dev only.

    PYTHONPATH=. POSTGRES_DB=yourtutor_preview ALLOW_DRAFT_CONTENT=true python scripts/seed_matrix_students.py

Each student has PIN 1234 and consent for tutoring and free text. Running it again replaces them.
It refuses any database other than a preview or test one, and needs content loaded (python -m app.content load).
"""

from __future__ import annotations

import sys
import uuid
from datetime import UTC, datetime

from sqlalchemy import select

from app.auth import service
from app.auth.actor import Actor
from app.auth.security import hash_pin
from app.config import settings
from app.db.models import OverlayRow, UserRow
from app.db.session import session_factory

PIN = "1234"
# family code, name, grade, board, chapter (None = first overlay of that board)
STUDENTS = [
    ("MX10CBSE", "Aarav", 10, "cbse", "cbse.10.maths.ch02"),
    ("MX09BHUT", "Nima", 9, "bhutan", "bhutan_class9"),
]


def main() -> int:
    if not settings.allow_draft_content:
        print("needs ALLOW_DRAFT_CONTENT=true (dev only)")
        return 2
    db_name = str(getattr(settings, "postgres_db", ""))
    if not (db_name.endswith("_preview") or db_name.endswith("_test")):
        print(f"refusing to seed database {db_name!r}: only *_preview or *_test")
        return 2
    admin = Actor(role="admin")
    with session_factory(None)() as db:
        for code, name, grade, board, chapter in STUDENTS:
            if db.get(OverlayRow, chapter) is None:
                print(f"skip {code}: chapter {chapter} is not loaded in this database")
                continue
            email = f"matrix.{code.lower()}@preview.local"
            old = db.scalar(select(UserRow).where(UserRow.email == email))
            if old is not None:
                service.delete_family(db, admin, old.id)
                db.flush()
            parent = UserRow(
                id=uuid.uuid4(),
                role="parent",
                email=email,
                locale="en",
                created_at=datetime.now(UTC),
            )
            db.add(parent)
            db.flush()
            student = service.create_student(
                db,
                admin,
                display_name=name,
                grade=grade,
                board=board,
                home_language="en",
                exam_language="en",
                parent_id=parent.id,
                current_chapter_id=chapter,
                family_code=code,
            )
            student.pin_hash = hash_pin(PIN)
            service.grant_consent(
                db,
                admin,
                student.id,
                version="preview-v1",
                scopes=["tutoring", "free_text"],
                paper_ref=None,
            )
            db.commit()
            print(f"seeded {code} (grade {grade}, {board}) pin {PIN}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
