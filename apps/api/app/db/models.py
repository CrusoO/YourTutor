from __future__ import annotations

import uuid
from datetime import date, datetime

from sqlalchemy import (
    JSON,
    Boolean,
    Date,
    DateTime,
    Float,
    ForeignKey,
    Index,
    Integer,
    LargeBinary,
    SmallInteger,
    String,
    Text,
    UniqueConstraint,
    Uuid,
)
from sqlalchemy.orm import DeclarativeBase, Mapped, mapped_column, relationship

from app.db.types import TextArray


class Base(DeclarativeBase):
    pass


JSONType = JSON


class SkillRow(Base):
    __tablename__ = "skills"

    id: Mapped[str] = mapped_column(String, primary_key=True)
    title: Mapped[dict] = mapped_column(JSONType)
    grade_band: Mapped[list] = mapped_column(JSONType)
    subject: Mapped[str] = mapped_column(String)
    prerequisites: Mapped[list] = mapped_column(JSONType)
    related: Mapped[list] = mapped_column(JSONType)
    misconceptions: Mapped[list] = mapped_column(JSONType)
    bkt: Mapped[dict] = mapped_column(JSONType)
    status: Mapped[str] = mapped_column(String)


class ItemRow(Base):
    __tablename__ = "items"

    id: Mapped[str] = mapped_column(String, primary_key=True)
    skill_ids: Mapped[list] = mapped_column(JSONType)
    primary_skill: Mapped[str] = mapped_column(String, index=True)
    difficulty: Mapped[float] = mapped_column(Float)
    type: Mapped[str] = mapped_column(String)
    pool: Mapped[str] = mapped_column(String, index=True)
    role: Mapped[str] = mapped_column(String, default="procedure")
    stem: Mapped[dict] = mapped_column(JSONType)
    verify: Mapped[dict | str | None] = mapped_column(JSONType, nullable=True)
    options: Mapped[list] = mapped_column(JSONType, default=list)
    answer: Mapped[dict] = mapped_column(JSONType)
    solution_steps: Mapped[list] = mapped_column(JSONType)
    hints: Mapped[list] = mapped_column(JSONType)
    prediction_prompt: Mapped[dict] = mapped_column(JSONType)
    misconception_rules: Mapped[list] = mapped_column(JSONType)
    slip_patterns: Mapped[list] = mapped_column(JSONType, default=list)
    prereq_signatures: Mapped[list] = mapped_column(JSONType, default=list)
    intermediate_values: Mapped[list] = mapped_column(JSONType, default=list)
    min_plausible_ms: Mapped[int | None] = mapped_column(Integer, nullable=True)
    step_hints: Mapped[list] = mapped_column(JSONType, default=list)
    hint_restate: Mapped[dict | None] = mapped_column(JSONType, nullable=True)
    status: Mapped[str] = mapped_column(String, index=True)
    reviewed_by: Mapped[str | None] = mapped_column(String, nullable=True)
    content_hash: Mapped[str | None] = mapped_column(String, nullable=True)
    template_id: Mapped[str | None] = mapped_column(String, nullable=True, index=True)
    generator_version: Mapped[str | None] = mapped_column(String, nullable=True)
    template_hash: Mapped[str | None] = mapped_column(String, nullable=True)
    tier: Mapped[str | None] = mapped_column(String(1), nullable=True)
    provenance: Mapped[dict | None] = mapped_column(JSONType, nullable=True)
    # Factory verification (migration 0035). The record backs a tier A/B; suspension switches an
    # item off whatever its tier or status.
    verification: Mapped[dict | None] = mapped_column(JSONType, nullable=True)
    certificate_hash: Mapped[str | None] = mapped_column(String, nullable=True)
    suspended_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    suspension_reason: Mapped[str | None] = mapped_column(String, nullable=True)


class MisconceptionRow(Base):
    __tablename__ = "misconceptions"

    id: Mapped[str] = mapped_column(String, primary_key=True)
    title: Mapped[dict] = mapped_column(JSONType)
    explanation: Mapped[dict] = mapped_column(JSONType)
    remedial_skill: Mapped[str] = mapped_column(String)
    status: Mapped[str] = mapped_column(String)


class MisconceptionHitRow(Base):
    __tablename__ = "misconception_hits"

    id: Mapped[uuid.UUID] = mapped_column(Uuid, primary_key=True, default=uuid.uuid4)
    student_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("students.id", ondelete="CASCADE"), index=True
    )
    misconception_id: Mapped[str] = mapped_column(
        ForeignKey("misconceptions.id", ondelete="RESTRICT")
    )
    item_id: Mapped[str] = mapped_column(ForeignKey("items.id", ondelete="RESTRICT"), index=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True))


class OverlayRow(Base):
    __tablename__ = "overlays"

    id: Mapped[str] = mapped_column(String, primary_key=True)
    curriculum_id: Mapped[str] = mapped_column(String)
    grade: Mapped[int] = mapped_column(Integer)
    chapter: Mapped[str] = mapped_column(String)
    skill_ids: Mapped[list] = mapped_column(JSONType)
    live: Mapped[bool] = mapped_column(Boolean, default=False)
    # section key -> skill ids (keys resolve against `sections` of every chapter using this overlay)
    section_map: Mapped[dict] = mapped_column(JSONType, default=dict)


class GlossaryTermRow(Base):
    __tablename__ = "glossary_terms"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    language: Mapped[str] = mapped_column(String)
    term: Mapped[str] = mapped_column(String)
    translation: Mapped[str] = mapped_column(String)


class LocaleRow(Base):
    __tablename__ = "locales"

    code: Mapped[str] = mapped_column(String, primary_key=True)
    name: Mapped[str] = mapped_column(String)
    script: Mapped[str] = mapped_column(String)
    status: Mapped[str] = mapped_column(String)
    fallback_chain: Mapped[list] = mapped_column(JSONType)


class CurriculumRow(Base):
    __tablename__ = "curricula"

    id: Mapped[str] = mapped_column(String, primary_key=True)
    default_timezone: Mapped[str] = mapped_column(String)
    jurisdiction_profile: Mapped[str] = mapped_column(String)
    legacy_board: Mapped[str | None] = mapped_column(String, nullable=True)


class BookRow(Base):
    __tablename__ = "books"

    id: Mapped[str] = mapped_column(String, primary_key=True)
    curriculum_id: Mapped[str] = mapped_column(ForeignKey("curricula.id"))
    grade: Mapped[int] = mapped_column(Integer)
    default_chapter_id: Mapped[str] = mapped_column(String)


class SectionRow(Base):
    __tablename__ = "sections"

    id: Mapped[str] = mapped_column(String, primary_key=True)
    chapter_id: Mapped[str] = mapped_column(ForeignKey("chapters.id"))
    order: Mapped[int] = mapped_column(Integer)
    titles: Mapped[dict] = mapped_column(JSONType)
    page_start: Mapped[int | None] = mapped_column(Integer, nullable=True)
    page_end: Mapped[int | None] = mapped_column(Integer, nullable=True)


class ChapterRow(Base):
    __tablename__ = "chapters"

    id: Mapped[str] = mapped_column(String, primary_key=True)
    book_id: Mapped[str] = mapped_column(ForeignKey("books.id"))
    overlay_id: Mapped[str] = mapped_column(String)
    chapter_key: Mapped[str] = mapped_column(String)
    titles: Mapped[dict] = mapped_column(JSONType, default=dict)
    position: Mapped[int] = mapped_column(Integer, default=0)


class CheckpointFormRow(Base):
    __tablename__ = "checkpoint_forms"

    id: Mapped[str] = mapped_column(String, primary_key=True)
    checkpoint_id: Mapped[str] = mapped_column(String)
    form_a: Mapped[list] = mapped_column(JSONType)
    form_b: Mapped[list] = mapped_column(JSONType)
    match_map: Mapped[dict] = mapped_column(JSONType)


class LessonRow(Base):
    __tablename__ = "lessons"

    id: Mapped[str] = mapped_column(String, primary_key=True)
    skill_id: Mapped[str] = mapped_column(String, unique=True, index=True)
    title: Mapped[dict] = mapped_column(JSONType)
    source_ref: Mapped[str] = mapped_column(String)
    status: Mapped[str] = mapped_column(String)
    beats: Mapped[list] = mapped_column(JSONType)


class PassageRow(Base):
    """Grounded source text for Ask. Only licensed text is ever loaded (ARCHITECTURE 12.2)."""

    __tablename__ = "passages"

    id: Mapped[str] = mapped_column(String, primary_key=True)
    curriculum_id: Mapped[str] = mapped_column(String, index=True)
    book_id: Mapped[str] = mapped_column(String, index=True)
    chapter_id: Mapped[str] = mapped_column(String, index=True)
    section_id: Mapped[str] = mapped_column(String, index=True)
    page: Mapped[int | None] = mapped_column(Integer, nullable=True)
    locale: Mapped[str] = mapped_column(String)
    text: Mapped[str] = mapped_column(String)
    skill_ids: Mapped[list] = mapped_column(JSONType, default=list)
    embedding: Mapped[list] = mapped_column(JSONType, default=list)
    source_type: Mapped[str] = mapped_column(String)
    licence_status: Mapped[str] = mapped_column(String)
    source_ref: Mapped[str | None] = mapped_column(String, nullable=True)
    reviewer: Mapped[str | None] = mapped_column(String, nullable=True)
    content_hash: Mapped[str] = mapped_column(String)
    edition_year: Mapped[int | None] = mapped_column(Integer, nullable=True)
    status: Mapped[str] = mapped_column(String)


class ContentGapRow(Base):
    """A question Ask could not answer from approved passages. The text is kept only when the
    student's guardian granted `free_text`; otherwise just a hash."""

    __tablename__ = "content_gaps"

    id: Mapped[uuid.UUID] = mapped_column(Uuid, primary_key=True, default=uuid.uuid4)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True))
    context_key: Mapped[dict] = mapped_column(JSONType)
    question_hash: Mapped[str] = mapped_column(String, index=True)
    question_text: Mapped[str | None] = mapped_column(String, nullable=True)
    skill_id: Mapped[str | None] = mapped_column(String, nullable=True)
    tier: Mapped[str | None] = mapped_column(String, nullable=True)
    reason: Mapped[str] = mapped_column(String)


class SceneRow(Base):
    __tablename__ = "scenes"

    id: Mapped[str] = mapped_column(String, primary_key=True)
    lesson_id: Mapped[str] = mapped_column(
        String, ForeignKey("lessons.id", ondelete="CASCADE"), index=True
    )
    skill_id: Mapped[str] = mapped_column(String, index=True)
    source_ref: Mapped[str] = mapped_column(String)
    body: Mapped[dict] = mapped_column(JSONType)
    size_bytes: Mapped[int] = mapped_column(Integer)
    duration_s: Mapped[float] = mapped_column(Float)
    kb_per_minute: Mapped[float] = mapped_column(Float)


class WidgetRow(Base):
    __tablename__ = "widgets"

    id: Mapped[str] = mapped_column(String, primary_key=True)
    lesson_id: Mapped[str] = mapped_column(
        String, ForeignKey("lessons.id", ondelete="CASCADE"), index=True
    )
    type: Mapped[str] = mapped_column(String)
    body: Mapped[dict] = mapped_column(JSONType)


class UserRow(Base):
    __tablename__ = "users"

    id: Mapped[uuid.UUID] = mapped_column(Uuid, primary_key=True, default=uuid.uuid4)
    role: Mapped[str] = mapped_column(String)
    email: Mapped[str] = mapped_column(String, unique=True)
    locale: Mapped[str] = mapped_column(String, ForeignKey("locales.code"), default="en")
    site_id: Mapped[str | None] = mapped_column(String, nullable=True, index=True)  # staff only
    # E.164 phone number for phone sign-in. A phone-only account has a made-up `.invalid` email.
    phone: Mapped[str | None] = mapped_column(String, nullable=True, unique=True, index=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True))
    # Set by an admin to block this account at once (used for invited reviewers; migration 0039).
    suspended_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)

    students: Mapped[list[StudentRow]] = relationship(back_populates="parent")
    classes: Mapped[list[ClassRow]] = relationship(back_populates="teacher")


class StudentRow(Base):
    __tablename__ = "students"

    id: Mapped[uuid.UUID] = mapped_column(Uuid, primary_key=True, default=uuid.uuid4)
    parent_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"))
    display_name: Mapped[str] = mapped_column(String)
    grade: Mapped[int] = mapped_column(Integer)
    board: Mapped[str] = mapped_column(String)
    curriculum_id: Mapped[str] = mapped_column(ForeignKey("curricula.id"))
    book_id: Mapped[str] = mapped_column(ForeignKey("books.id"))
    context_key: Mapped[dict | None] = mapped_column(JSONType, nullable=True)
    home_language: Mapped[str] = mapped_column(String, ForeignKey("locales.code"))
    exam_language: Mapped[str] = mapped_column(String, ForeignKey("locales.code"))
    exam_date: Mapped[date | None] = mapped_column(Date, nullable=True)
    current_chapter_id: Mapped[str | None] = mapped_column(String, nullable=True)
    pin_hash: Mapped[str | None] = mapped_column(String, nullable=True)
    pin_failed_attempts: Mapped[int] = mapped_column(Integer, default=0)
    pin_locked_until: Mapped[datetime | None] = mapped_column(
        DateTime(timezone=True), nullable=True
    )
    timezone: Mapped[str] = mapped_column(String)
    family_code: Mapped[str | None] = mapped_column(String, nullable=True, index=True)
    site_id: Mapped[str | None] = mapped_column(String, nullable=True, index=True)  # staff-set
    onboarding: Mapped[dict | None] = mapped_column(
        JSONType, nullable=True
    )  # warm-up offer answers
    # The age answer, kept as little as possible: whether the learner is 18 or over (None: not
    # asked yet) and, only when a birth year was the input, that year. learner_is_adult reads it.
    is_adult: Mapped[bool | None] = mapped_column(Boolean, nullable=True)
    birth_year: Mapped[int | None] = mapped_column(Integer, nullable=True)
    # An adult's own choice to send anonymous practice outcomes ("Help improve Brownie"). The time
    # they said yes; None: off. Never set for a learner who is not recorded as an adult.
    improve_opt_in_at: Mapped[datetime | None] = mapped_column(
        DateTime(timezone=True), nullable=True
    )
    username: Mapped[str | None] = mapped_column(
        String, nullable=True, unique=True, index=True
    )  # short login, made by the guardian side
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True))

    parent: Mapped[UserRow] = relationship(back_populates="students")
    consents: Mapped[list[ConsentRow]] = relationship(back_populates="student")


class ConsentRow(Base):
    __tablename__ = "consents"

    id: Mapped[uuid.UUID] = mapped_column(Uuid, primary_key=True, default=uuid.uuid4)
    student_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("students.id", ondelete="CASCADE"))
    parent_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"))
    version: Mapped[str] = mapped_column(String)
    scopes: Mapped[list[str]] = mapped_column(TextArray)
    granted_at: Mapped[datetime] = mapped_column(DateTime(timezone=True))
    revoked_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    paper_ref: Mapped[str | None] = mapped_column(String, nullable=True)
    # scope -> {version, lang, sha256: {audience: hash}} of the wording shown (None: no text yet)
    text_manifest: Mapped[dict | None] = mapped_column(JSONType, nullable=True)
    # how the guardian was checked
    method: Mapped[str | None] = mapped_column(String, nullable=True)
    verified_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)

    student: Mapped[StudentRow] = relationship(back_populates="consents")


class ConsentEventRow(Base):
    """Append-only audit of consent changes, hash-chained per student. No IP, no free text.

    No foreign keys on purpose: the trail must outlive the account it describes.
    """

    __tablename__ = "consent_events"

    id: Mapped[uuid.UUID] = mapped_column(Uuid, primary_key=True, default=uuid.uuid4)
    at: Mapped[datetime] = mapped_column(DateTime(timezone=True))
    student_id: Mapped[uuid.UUID | None] = mapped_column(Uuid, nullable=True, index=True)
    guardian_user_id: Mapped[uuid.UUID | None] = mapped_column(Uuid, nullable=True)
    scope: Mapped[str] = mapped_column(String)
    action: Mapped[str] = mapped_column(String)
    text_sha256: Mapped[str | None] = mapped_column(String, nullable=True)
    method: Mapped[str | None] = mapped_column(String, nullable=True)
    actor_kind: Mapped[str] = mapped_column(String)
    prev_hash: Mapped[str] = mapped_column(String)
    row_hash: Mapped[str] = mapped_column(String)


class AgreementRow(Base):
    """One person's role agreement: which items they ticked. A change adds a row and closes the
    previous one, as ConsentRow does, so the history of what was agreed and when is kept."""

    __tablename__ = "agreement_acceptances"

    id: Mapped[uuid.UUID] = mapped_column(Uuid, primary_key=True, default=uuid.uuid4)
    user_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("users.id", ondelete="CASCADE"), index=True
    )
    role: Mapped[str] = mapped_column(String)  # guardian, teacher or adult
    version: Mapped[str] = mapped_column(String)
    items: Mapped[list[str]] = mapped_column(TextArray)
    granted_at: Mapped[datetime] = mapped_column(DateTime(timezone=True))
    revoked_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)


class GuardianApprovalRow(Base):
    """A limited-mode child profile waiting for a guardian. The only personal data held about the
    child until approval is the nickname here; the guardian's contact is kept only to send the
    link. The row is deleted when the guardian approves or declines, or when it expires."""

    __tablename__ = "guardian_approvals"

    id: Mapped[uuid.UUID] = mapped_column(Uuid, primary_key=True, default=uuid.uuid4)
    student_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("students.id", ondelete="CASCADE"), unique=True, index=True
    )
    token_hash: Mapped[str] = mapped_column(String, unique=True, index=True)
    nickname: Mapped[str] = mapped_column(String)
    contact: Mapped[str] = mapped_column(String)
    contact_kind: Mapped[str] = mapped_column(String)  # email or phone
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True))
    expires_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), index=True)


class ClassRow(Base):
    __tablename__ = "classes"

    id: Mapped[uuid.UUID] = mapped_column(Uuid, primary_key=True, default=uuid.uuid4)
    teacher_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"))
    name: Mapped[str] = mapped_column(String)
    curriculum_id: Mapped[str] = mapped_column(String)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True))
    # Join code (app/classes): only a keyed hash is stored, so the code can be shown once, never
    # read back. NULL means joining is off.
    join_code_hash: Mapped[str | None] = mapped_column(
        String, nullable=True, unique=True, index=True
    )
    join_code_expires_at: Mapped[datetime | None] = mapped_column(
        DateTime(timezone=True), nullable=True
    )
    join_code_updated_at: Mapped[datetime | None] = mapped_column(
        DateTime(timezone=True), nullable=True
    )

    teacher: Mapped[UserRow] = relationship(back_populates="classes")
    memberships: Mapped[list[ClassMembershipRow]] = relationship(back_populates="klass")


class ClassMembershipRow(Base):
    __tablename__ = "class_memberships"

    class_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("classes.id", ondelete="CASCADE"), primary_key=True
    )
    student_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("students.id", ondelete="CASCADE"), primary_key=True
    )
    # "active": the teacher may see the student (still needs teacher_share). "pending": a join by
    # code that waits for the guardian; nothing is shared and the student is not listed.
    status: Mapped[str] = mapped_column(String, default="active", server_default="active")
    label: Mapped[str | None] = mapped_column(String, nullable=True)  # what the student chose
    requested_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)

    klass: Mapped[ClassRow] = relationship(back_populates="memberships")


class OtpChallengeRow(Base):
    __tablename__ = "otp_challenges"

    id: Mapped[uuid.UUID] = mapped_column(Uuid, primary_key=True, default=uuid.uuid4)
    email: Mapped[str] = mapped_column(String, index=True)
    code_hash: Mapped[str] = mapped_column(String)
    ip: Mapped[str] = mapped_column(String)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True))
    expires_at: Mapped[datetime] = mapped_column(DateTime(timezone=True))
    attempts: Mapped[int] = mapped_column(Integer, default=0)
    consumed_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)


class RateEventRow(Base):
    __tablename__ = "rate_events"

    id: Mapped[uuid.UUID] = mapped_column(Uuid, primary_key=True, default=uuid.uuid4)
    bucket: Mapped[str] = mapped_column(String, index=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), index=True)


class AuthSessionRow(Base):
    __tablename__ = "auth_sessions"

    id: Mapped[uuid.UUID] = mapped_column(Uuid, primary_key=True, default=uuid.uuid4)
    token_hash: Mapped[str] = mapped_column(String, unique=True)
    role: Mapped[str] = mapped_column(String)
    user_id: Mapped[uuid.UUID | None] = mapped_column(
        ForeignKey("users.id", ondelete="CASCADE"), nullable=True
    )
    student_id: Mapped[uuid.UUID | None] = mapped_column(
        ForeignKey("students.id", ondelete="CASCADE"), nullable=True
    )
    checkpoint_id: Mapped[str | None] = mapped_column(String, nullable=True)
    checkpoint_form: Mapped[str | None] = mapped_column(String, nullable=True)
    expires_at: Mapped[datetime] = mapped_column(DateTime(timezone=True))
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True))


class SessionRow(Base):
    __tablename__ = "sessions"

    id: Mapped[uuid.UUID] = mapped_column(Uuid, primary_key=True, default=uuid.uuid4)
    student_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("students.id", ondelete="CASCADE"))
    started_at: Mapped[datetime] = mapped_column(DateTime(timezone=True))
    ended_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    ended_reason: Mapped[str | None] = mapped_column(String, nullable=True)
    resumable: Mapped[bool] = mapped_column(Boolean, default=False)
    type: Mapped[str] = mapped_column(String)
    active_ms: Mapped[int] = mapped_column(Integer, default=0)
    last_active_at: Mapped[datetime] = mapped_column(DateTime(timezone=True))
    plan: Mapped[dict] = mapped_column(JSONType, default=dict)
    llm_called: Mapped[bool] = mapped_column(Boolean, default=False)


class EventRow(Base):
    __tablename__ = "events"

    id: Mapped[uuid.UUID] = mapped_column(Uuid, primary_key=True, default=uuid.uuid4)
    client_event_id: Mapped[uuid.UUID | None] = mapped_column(Uuid, unique=True, nullable=True)
    session_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("sessions.id", ondelete="CASCADE"))
    item_id: Mapped[str | None] = mapped_column(String, nullable=True)
    event_type: Mapped[str] = mapped_column(String)
    payload: Mapped[dict] = mapped_column(JSONType)
    correct: Mapped[bool | None] = mapped_column(Boolean, nullable=True)
    hint_level: Mapped[int | None] = mapped_column(Integer, nullable=True)
    latency_ms: Mapped[int | None] = mapped_column(Integer, nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True))
    state_before: Mapped[str | None] = mapped_column(String, nullable=True)
    state_after: Mapped[str | None] = mapped_column(String, nullable=True)
    rule_id: Mapped[str | None] = mapped_column(String, nullable=True)


class StudyParticipantRow(Base):
    __tablename__ = "study_participants"

    id: Mapped[uuid.UUID] = mapped_column(Uuid, primary_key=True, default=uuid.uuid4)
    student_id: Mapped[uuid.UUID | None] = mapped_column(
        ForeignKey("students.id", ondelete="SET NULL"), nullable=True
    )
    site_id: Mapped[str] = mapped_column(String, index=True)
    pseudonymous_code: Mapped[str] = mapped_column(String, unique=True)
    group: Mapped[str] = mapped_column(String)
    consent_id: Mapped[uuid.UUID | None] = mapped_column(
        ForeignKey("consents.id", ondelete="SET NULL"), nullable=True
    )
    assigned_at: Mapped[datetime] = mapped_column(DateTime(timezone=True))
    assignment_method: Mapped[str] = mapped_column(String, default="random")
    assignment_seed: Mapped[str] = mapped_column(String)
    pretest_form: Mapped[str] = mapped_column(String)
    posttest_form: Mapped[str | None] = mapped_column(String, nullable=True)
    household_id: Mapped[str | None] = mapped_column(String, nullable=True, index=True)


class CheckpointResultRow(Base):
    __tablename__ = "checkpoint_results"

    id: Mapped[uuid.UUID] = mapped_column(Uuid, primary_key=True, default=uuid.uuid4)
    student_id: Mapped[uuid.UUID | None] = mapped_column(
        ForeignKey("students.id", ondelete="SET NULL"), nullable=True
    )
    participant_id: Mapped[uuid.UUID | None] = mapped_column(
        ForeignKey("study_participants.id", ondelete="SET NULL"), nullable=True
    )
    checkpoint_id: Mapped[str] = mapped_column(String, index=True)
    form: Mapped[str] = mapped_column(String)
    score: Mapped[float] = mapped_column(Float)
    per_skill: Mapped[dict] = mapped_column(JSONType)
    occasion: Mapped[str] = mapped_column(String)
    taken_at: Mapped[datetime] = mapped_column(DateTime(timezone=True))


class CheckpointTokenRow(Base):
    __tablename__ = "checkpoint_tokens"

    id: Mapped[uuid.UUID] = mapped_column(Uuid, primary_key=True, default=uuid.uuid4)
    checkpoint_id: Mapped[str] = mapped_column(String)
    form: Mapped[str] = mapped_column(String)
    token_hash: Mapped[str] = mapped_column(String, unique=True)
    consent_id: Mapped[uuid.UUID | None] = mapped_column(
        ForeignKey("consents.id", ondelete="SET NULL"), nullable=True
    )
    participant_id: Mapped[uuid.UUID | None] = mapped_column(
        ForeignKey("study_participants.id", ondelete="SET NULL"), nullable=True
    )
    expires_at: Mapped[datetime] = mapped_column(DateTime(timezone=True))
    issued_at: Mapped[datetime] = mapped_column(DateTime(timezone=True))
    occasion: Mapped[str | None] = mapped_column(String, nullable=True)
    used_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)


class PaperEntryRow(Base):
    __tablename__ = "paper_entries"

    id: Mapped[uuid.UUID] = mapped_column(Uuid, primary_key=True, default=uuid.uuid4)
    participant_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("study_participants.id", ondelete="CASCADE")
    )
    checkpoint_id: Mapped[str] = mapped_column(String)
    form: Mapped[str] = mapped_column(String)
    occasion: Mapped[str] = mapped_column(String)
    entry_pass: Mapped[int] = mapped_column(Integer)
    answers: Mapped[list] = mapped_column(JSONType)
    mismatches: Mapped[list] = mapped_column(JSONType, default=list)
    score: Mapped[float | None] = mapped_column(Float, nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True))


class MasteryRow(Base):
    __tablename__ = "mastery"

    student_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("students.id", ondelete="CASCADE"), primary_key=True
    )
    skill_id: Mapped[str] = mapped_column(String, primary_key=True)
    p_known: Mapped[float] = mapped_column(Float)
    attempts: Mapped[int] = mapped_column(Integer, default=0)
    unhinted_correct: Mapped[int] = mapped_column(Integer, default=0)
    hinted_correct: Mapped[int] = mapped_column(Integer, default=0)
    last_updated: Mapped[datetime] = mapped_column(DateTime(timezone=True))
    ladder_level: Mapped[int] = mapped_column(Integer, default=0)
    ladder_evidence: Mapped[dict] = mapped_column(JSONType, default=dict)  # level -> event ids
    flags: Mapped[dict] = mapped_column(JSONType, default=dict)
    ladder_memory: Mapped[dict] = mapped_column(JSONType, default=dict)  # incremental state


class LoopBRecordRow(Base):
    """Loop B's stored state per learner: version for compare-and-set, plus the data blob."""

    __tablename__ = "loop_b_records"

    student_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("students.id", ondelete="CASCADE"), primary_key=True
    )
    version: Mapped[int] = mapped_column(Integer)
    data: Mapped[dict] = mapped_column(JSONType)
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True))


class LearnerMethodCountRow(Base):
    """Sealed method and error counts per (student, skill). Counts only; see app.learner.profile.

    `payload` is AES-256-GCM (nonce || ciphertext || tag) with the student, skill and schema as
    associated data. `updated_week` is a plain column so retention needs no decryption.
    """

    __tablename__ = "learner_method_counts"

    student_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("students.id", ondelete="CASCADE"), primary_key=True
    )
    skill_id: Mapped[str] = mapped_column(String, primary_key=True)
    key_id: Mapped[int] = mapped_column(SmallInteger)
    payload: Mapped[bytes] = mapped_column(LargeBinary)
    schema_v: Mapped[int] = mapped_column(SmallInteger)
    updated_week: Mapped[int] = mapped_column(Integer, index=True)


class NotebookEntryRow(Base):
    """One wrong first answer waiting to come back (mistake notebook, slice 1).

    Ids and times only. It never holds the learner's typed answer or any free text (ADR 0005).
    `anchor_at` is what the return days are counted from: the miss, or the last wrong return.
    """

    __tablename__ = "notebook_entries"
    __table_args__ = (UniqueConstraint("student_id", "item_id", name="uq_notebook_student_item"),)

    id: Mapped[uuid.UUID] = mapped_column(Uuid, primary_key=True, default=uuid.uuid4)
    student_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("students.id", ondelete="CASCADE"), index=True
    )
    item_id: Mapped[str] = mapped_column(String)
    skill_id: Mapped[str] = mapped_column(String)
    misconception_id: Mapped[str | None] = mapped_column(String, nullable=True)
    stage: Mapped[int] = mapped_column(SmallInteger, default=0)
    state: Mapped[str] = mapped_column(String, default="open")
    anchor_at: Mapped[datetime] = mapped_column(DateTime(timezone=True))
    due_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True))
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True))


class LoopBSnapshotRow(Base):
    """One versioned snapshot per Loop B write, naming the graph, parameter and policy versions."""

    __tablename__ = "loop_b_snapshots"
    __table_args__ = (UniqueConstraint("student_id", "record_version", name="uq_loop_b_snapshot"),)

    id: Mapped[uuid.UUID] = mapped_column(Uuid, primary_key=True, default=uuid.uuid4)
    student_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("students.id", ondelete="CASCADE"), index=True
    )
    session_id: Mapped[str] = mapped_column(String)
    watermark: Mapped[int] = mapped_column(Integer)
    record_version: Mapped[int] = mapped_column(Integer)
    versions: Mapped[dict] = mapped_column(JSONType)
    payload: Mapped[dict] = mapped_column(JSONType)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True))


class GroupLessonRow(Base):
    """A lesson a teacher or manager generated once, checked, and shared by a link.

    The blocks are fixed, so every participant meets the same questions and their results can be
    counted together (a lesson written afresh for each person could not be). Nothing here names a
    learner.
    """

    __tablename__ = "group_lessons"

    id: Mapped[uuid.UUID] = mapped_column(Uuid, primary_key=True, default=uuid.uuid4)
    owner_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("users.id", ondelete="CASCADE"), index=True
    )
    code: Mapped[str] = mapped_column(String(16), unique=True, index=True)
    prompt: Mapped[str] = mapped_column(String(300))
    language: Mapped[str] = mapped_column(String(8))
    blocks: Mapped[list] = mapped_column(JSONType)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True))
    closed_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)


class GroupResultRow(Base):
    """One participant's first-try results for a group lesson, sent only when they chose to.

    `participant` is a keyed hash of the guest and the group: it stops one person answering twice
    and cannot be traced back to them, nor matched across groups. No name, account or address is
    kept.
    """

    __tablename__ = "group_results"
    __table_args__ = (UniqueConstraint("group_id", "participant", name="uq_group_participant"),)

    id: Mapped[uuid.UUID] = mapped_column(Uuid, primary_key=True, default=uuid.uuid4)
    group_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("group_lessons.id", ondelete="CASCADE"), index=True
    )
    participant: Mapped[str] = mapped_column(String(64))
    submitted_at: Mapped[datetime] = mapped_column(DateTime(timezone=True))
    items: Mapped[list] = mapped_column(JSONType)


class LessonRecordRow(Base):
    """One lesson's first-try results on a signed-in learner's learning card, kept on request.

    The same small shape the device keeps: a topic, when, and per question right or wrong, how
    sure, and the named idea. No question text and no free text from the learner is stored.
    """

    __tablename__ = "lesson_records"

    id: Mapped[uuid.UUID] = mapped_column(Uuid, primary_key=True, default=uuid.uuid4)
    student_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("students.id", ondelete="CASCADE"), index=True
    )
    topic: Mapped[str] = mapped_column(String(80))
    taken_at: Mapped[datetime] = mapped_column(DateTime(timezone=True))
    items: Mapped[list] = mapped_column(JSONType)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True))


class ContentReviewRow(Base):
    """One staff member's decision on one content item at one content hash.

    With REVIEWER_DESK_ENABLED off a reviewer's later decision on the same hash replaces the earlier
    row in place. With it on every decision is a new row (append-only); the reviewer's standing
    decision is their latest row that is not a `skip`. Two distinct reviewers with a standing
    `approve` on an item's current hash, and nobody with a standing `reject` or `fix`, make it
    approved; the `apply-reviews` command then writes that into the YAML. No student data here.
    """

    __tablename__ = "content_reviews"
    __table_args__ = (Index("ix_content_reviews_lookup", "item_id", "content_hash", "reviewer_id"),)

    id: Mapped[uuid.UUID] = mapped_column(Uuid, primary_key=True, default=uuid.uuid4)
    item_id: Mapped[str] = mapped_column(String(120), index=True)
    content_hash: Mapped[str] = mapped_column(String(64))
    reviewer_id: Mapped[uuid.UUID] = mapped_column(Uuid)
    reviewer_label: Mapped[str] = mapped_column(String(120))
    decision: Mapped[str] = mapped_column(String(10))  # approve | reject | fix | skip
    note: Mapped[str | None] = mapped_column(Text, nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True))
    # Reviewer desk (migration 0039). All null on rows written with the desk off.
    severity: Mapped[str | None] = mapped_column(String(12), nullable=True)
    reason_code: Mapped[str | None] = mapped_column(String(2), nullable=True)
    checks: Mapped[list | None] = mapped_column(JSONType, nullable=True)  # five true/false/null
    fix_notes: Mapped[list | None] = mapped_column(JSONType, nullable=True)
    active_seconds: Mapped[int | None] = mapped_column(Integer, nullable=True)
    # Migration 0041: sha256 of "template_id|template_hash|generator_version" when recorded (server
    # side only). NULL: no template, or a row from before the column existed.
    template_key: Mapped[str | None] = mapped_column(String(64), nullable=True)


class ReviewerCodeIssueRow(Base):
    """Who issued a reviewer sign-in code, for whom, and when. Never holds the code or its hash."""

    __tablename__ = "reviewer_code_issues"

    id: Mapped[uuid.UUID] = mapped_column(Uuid, primary_key=True, default=uuid.uuid4)
    reviewer_id: Mapped[uuid.UUID] = mapped_column(Uuid, index=True)
    issued_by: Mapped[uuid.UUID] = mapped_column(Uuid)
    issued_at: Mapped[datetime] = mapped_column(DateTime(timezone=True))
    expires_at: Mapped[datetime] = mapped_column(DateTime(timezone=True))


class ReviewCardRow(Base):
    __tablename__ = "review_cards"

    student_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("students.id", ondelete="CASCADE"), primary_key=True
    )
    skill_id: Mapped[str] = mapped_column(String, primary_key=True)
    fsrs_state: Mapped[dict] = mapped_column(JSONType)
    due_at: Mapped[datetime] = mapped_column(DateTime(timezone=True))


class TeacherAlertRow(Base):
    """A wheel-spinning (or repeated misconception) alert; only written with `teacher_share`."""

    __tablename__ = "teacher_alerts"

    id: Mapped[uuid.UUID] = mapped_column(Uuid, primary_key=True, default=uuid.uuid4)
    student_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("students.id", ondelete="CASCADE"), index=True
    )
    skill_id: Mapped[str] = mapped_column(String)
    type: Mapped[str] = mapped_column(String)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True))
    resolved_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)


class LlmCallRow(Base):
    """One gateway call. Metadata only: the student's own words are never stored here. The reply
    text is kept only for calls sampled for human review."""

    __tablename__ = "llm_calls"

    id: Mapped[uuid.UUID] = mapped_column(Uuid, primary_key=True, default=uuid.uuid4)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True))
    session_id: Mapped[uuid.UUID | None] = mapped_column(
        ForeignKey("sessions.id", ondelete="SET NULL"), nullable=True, index=True
    )
    purpose: Mapped[str] = mapped_column(String, index=True)
    prompt_version: Mapped[str] = mapped_column(String)
    model: Mapped[str] = mapped_column(String, default="")
    band_id: Mapped[str] = mapped_column(String)
    language: Mapped[str] = mapped_column(String)
    outcome: Mapped[str] = mapped_column(String)  # llm | fallback | skipped
    skip_reason: Mapped[str | None] = mapped_column(String, nullable=True)
    attempts: Mapped[int] = mapped_column(Integer, default=0)
    failure_codes: Mapped[list] = mapped_column(JSONType, default=list)
    latency_ms: Mapped[int] = mapped_column(Integer, default=0)
    tokens_in: Mapped[int] = mapped_column(Integer, default=0)
    tokens_out: Mapped[int] = mapped_column(Integer, default=0)
    sampled: Mapped[bool] = mapped_column(Boolean, default=False, index=True)
    output_text: Mapped[str | None] = mapped_column(String, nullable=True)
    review_status: Mapped[str | None] = mapped_column(String, nullable=True)  # pending | ok | bad


class SafetyFlagRow(Base):
    """A distress signal from a student's own words. Pauses tutoring until a guardian looks."""

    __tablename__ = "safety_flags"

    id: Mapped[uuid.UUID] = mapped_column(Uuid, primary_key=True, default=uuid.uuid4)
    student_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("students.id", ondelete="CASCADE"), index=True
    )
    kind: Mapped[str] = mapped_column(String)
    source: Mapped[str] = mapped_column(String)  # ask | explain_back
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True))
    acknowledged_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)


class ReportLogRow(Base):
    """One weekly guardian report that was sent, so a rerun of the job never sends it twice."""

    __tablename__ = "report_log"
    __table_args__ = (UniqueConstraint("student_id", "week_key", "channel"),)

    id: Mapped[uuid.UUID] = mapped_column(Uuid, primary_key=True, default=uuid.uuid4)
    student_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("students.id", ondelete="CASCADE"), index=True
    )
    parent_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"))
    week_key: Mapped[str] = mapped_column(String)  # ISO year and week, e.g. 2026-W41
    channel: Mapped[str] = mapped_column(String)
    sent_at: Mapped[datetime] = mapped_column(DateTime(timezone=True))


class ReviewQueueRow(Base):
    __tablename__ = "review_queue"

    id: Mapped[uuid.UUID] = mapped_column(Uuid, primary_key=True, default=uuid.uuid4)
    student_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("students.id", ondelete="CASCADE"))
    status: Mapped[str] = mapped_column(String, default="pending")
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True))


class VideoJobRow(Base):
    __tablename__ = "video_jobs"

    id: Mapped[uuid.UUID] = mapped_column(Uuid, primary_key=True, default=uuid.uuid4)
    student_id: Mapped[uuid.UUID | None] = mapped_column(
        ForeignKey("students.id", ondelete="CASCADE"), nullable=True, index=True
    )
    org_id: Mapped[uuid.UUID | None] = mapped_column(
        ForeignKey("users.id", ondelete="SET NULL"), nullable=True
    )
    node_id: Mapped[str] = mapped_column(String)
    request_json: Mapped[dict] = mapped_column(JSONType)
    idempotency_key: Mapped[str] = mapped_column(String, unique=True)
    status: Mapped[str] = mapped_column(String, default="queued")
    stage: Mapped[str | None] = mapped_column(String, nullable=True)
    error_code: Mapped[str | None] = mapped_column(String, nullable=True)
    events: Mapped[list] = mapped_column(JSONType, default=list)
    result_path: Mapped[str | None] = mapped_column(String, nullable=True)
    lesson_mp4_sha256: Mapped[str | None] = mapped_column(String, nullable=True)
    sources_json_path: Mapped[str | None] = mapped_column(String, nullable=True)
    qa_json_path: Mapped[str | None] = mapped_column(String, nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True))
    started_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    completed_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)


class SceneCacheRow(Base):
    """A shared, checked scene for a normalised question. Holds no learner identity and no raw
    question: `key_text` is the normalised key (topic words, locale, versions) only."""

    __tablename__ = "scene_cache"

    key_hash: Mapped[str] = mapped_column(String(64), primary_key=True)
    key_text: Mapped[str] = mapped_column(String(600))
    locale: Mapped[str] = mapped_column(String(16))
    prompt_version: Mapped[str] = mapped_column(String(32))
    model_id: Mapped[str] = mapped_column(String(120))
    provenance: Mapped[str] = mapped_column(String(16), default="model")
    scene_json: Mapped[dict] = mapped_column(JSONType)
    hit_count: Mapped[int] = mapped_column(Integer, default=0)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True))
    last_hit_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)


class ImproveEventRow(Base):
    """One anonymous practice outcome from an adult who chose to help improve the product.

    There is no learner, class, device or session id here, no text and no time of day: only the
    day, the kind of problem, and whether help was used and the answer was right. Nothing in this
    row can be traced back to a person, which is also why withdrawing later has nothing to delete.
    """

    __tablename__ = "improve_events"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    day: Mapped[date] = mapped_column(Date, index=True)
    family: Mapped[str] = mapped_column(String(40))
    helped: Mapped[bool] = mapped_column(Boolean)
    correct: Mapped[bool] = mapped_column(Boolean)
    gap: Mapped[str | None] = mapped_column(String(60), nullable=True)


class AnswerReportRow(Base):
    """One "Report a mistake" tap on an answer: the day and a reason code, nothing else.

    No learner, session or device id, no question text and no answer text. A report cannot be
    traced to a person, so withdrawing later has nothing to delete (same stance as ImproveEventRow).
    """

    __tablename__ = "answer_reports"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    day: Mapped[date] = mapped_column(Date, index=True)
    reason: Mapped[str] = mapped_column(String(24))
