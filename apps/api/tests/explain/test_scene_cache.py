"""The shared scene cache: key normalisation, miss then hit, budget, staleness, privacy.

Only fake models are used: no test here calls a live model.
"""

from __future__ import annotations

import json
from datetime import timedelta
from typing import Any

import pytest
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.auth.security import now_utc
from app.budget import llm_budget
from app.config import settings
from app.db.models import SceneCacheRow
from app.explain import scene_cache as sc
from app.explain import service_scene as ss
from app.explain.service import ExplainProvider, Gate
from app.llm.provider import FakeProvider
from tests.explain.test_scene import _comparison, _process, _structure, _timeline

OPEN = Gate(enabled=True, allowed=True)


@pytest.mark.parametrize(
    ("raw", "expected"),
    [
        ("How does rain form", "how does rain form"),
        ("  How   does RAIN form?? ", "how does rain form"),
        ("Please explain photosynthesis", "photosynthesis"),
        ("Can you please explain photosynthesis, please?", "photosynthesis"),
        ("Could you tell me about the water cycle", "the water cycle"),
        ("How does a rainbow work?", "rainbow"),
        ("how do vaccines work", "vaccines"),
        ("Explain: the heart!", "the heart"),
        ("x+1 = 2", "x+1 = 2"),
        ("पानी का चक्र?", "पानी का चक्र"),
        ("???", ""),
    ],
)
def test_normalise_question_table(raw: str, expected: str) -> None:
    assert sc.normalise_question(raw) == expected


def test_normalise_is_idempotent() -> None:
    once = sc.normalise_question("Can you please explain how does a rainbow work?")
    assert sc.normalise_question(once) == once


def test_keys_differ_by_locale_scope_and_version() -> None:
    base = sc.key_text("rain", "en", "scene/v1", True)
    assert sc.key_text("Rain!", "en", "scene/v1", True) == base
    assert sc.key_text("rain", "hi", "scene/v1", True) != base
    assert sc.key_text("rain", "en", "scene/v1", False) != base
    assert sc.key_text("rain", "en", "scene/v2", True) != base
    assert sc.key_hash(base) != sc.key_hash(sc.key_text("rain", "hi", "scene/v1", True))


@pytest.mark.parametrize("make", [_process, _structure, _comparison, _timeline])
def test_a_cleaned_scene_passes_revalidation(make: Any) -> None:
    scene = ss.clean_scene(make())
    assert scene is not None and ss.revalidate_scene(scene)


def test_a_tampered_scene_fails_revalidation() -> None:
    scene = ss.clean_scene(_process())
    assert scene is not None
    scene["stages"][0]["label"] = "x" * 99
    assert not ss.revalidate_scene(scene)
    assert not ss.revalidate_scene({"concept": "process"})


@pytest.fixture
def store(db: Session) -> sc.SceneStore:
    return sc.SceneStore(db, 90, ss.revalidate_scene)


def _real(monkeypatch: pytest.MonkeyPatch, reply: str) -> list[int]:
    calls: list[int] = []

    class Counting(ExplainProvider):
        def complete(self, prompt: Any, model: str) -> Any:
            calls.append(1)
            return FakeProvider([reply]).complete(prompt, model)

    monkeypatch.setattr(ss, "ExplainProvider", Counting)
    monkeypatch.setattr(settings, "anthropic_api_key", "k")
    monkeypatch.setattr(settings, "llm_story_model", "")
    monkeypatch.setattr(settings, "llm_model_strong", "anthropic/claude-haiku-5-5")
    return calls


def test_miss_then_hit_calls_the_model_once(
    monkeypatch: pytest.MonkeyPatch, store: sc.SceneStore, db: Session
) -> None:
    calls = _real(monkeypatch, json.dumps(_process()))
    first = ss.build_scene("How does rain form", "en", OPEN, store=store)
    again = ss.build_scene("please explain  how does RAIN form?", "en", OPEN, store=store)
    assert first["kind"] == "scene" and "cached" not in first
    assert again["kind"] == "scene" and again["cached"] is True
    assert again["scene"] == first["scene"]
    assert len(calls) == 1
    row = db.scalars(select(SceneCacheRow)).one()
    assert row.hit_count == 1 and row.provenance == "model"
    assert row.model_id == "anthropic/claude-haiku-5-5" and row.prompt_version == ss.PROMPT_VERSION


def test_a_hit_does_not_charge_the_budget(
    monkeypatch: pytest.MonkeyPatch, store: sc.SceneStore
) -> None:
    _real(monkeypatch, json.dumps(_process()))
    llm_budget.reset()
    monkeypatch.setattr(settings, "llm_daily_cap", 5)

    def charge() -> bool:
        return llm_budget.charge(settings.llm_daily_cap)

    ss.build_scene("rain", "en", OPEN, store=store, charge=charge)
    assert llm_budget.used() == 1
    for _ in range(3):
        out = ss.build_scene("Rain?", "en", OPEN, store=store, charge=charge)
        assert out["cached"] is True
    assert llm_budget.used() == 1
    llm_budget.reset()


def test_a_spent_budget_stops_a_miss_but_not_a_hit(
    monkeypatch: pytest.MonkeyPatch, store: sc.SceneStore
) -> None:
    calls = _real(monkeypatch, json.dumps(_process()))
    ss.build_scene("rain", "en", OPEN, store=store)
    out = ss.build_scene("clouds", "en", OPEN, store=store, charge=lambda: False)
    assert out == {"kind": "unavailable", "reason": "daily_limit"}
    assert ss.build_scene("rain", "en", OPEN, store=store, charge=lambda: False)["cached"]
    assert len(calls) == 1


def test_consent_still_applies_before_the_cache(
    monkeypatch: pytest.MonkeyPatch, store: sc.SceneStore
) -> None:
    _real(monkeypatch, json.dumps(_process()))
    ss.build_scene("rain", "en", OPEN, store=store)
    no = ss.build_scene("rain", "en", Gate(enabled=True, allowed=False), store=store)
    assert no == {"kind": "unavailable", "reason": "consent"}


def test_an_entry_that_fails_the_checks_is_discarded_and_regenerated(
    monkeypatch: pytest.MonkeyPatch, store: sc.SceneStore, db: Session
) -> None:
    calls = _real(monkeypatch, json.dumps(_process()))
    ss.build_scene("rain", "en", OPEN, store=store)
    row = db.scalars(select(SceneCacheRow)).one()
    bad = dict(row.scene_json)
    bad["title"] = "x" * 80
    row.scene_json = bad
    db.commit()
    out = ss.build_scene("rain", "en", OPEN, store=store)
    assert out["kind"] == "scene" and "cached" not in out
    assert len(calls) == 2
    assert db.scalars(select(SceneCacheRow)).one().scene_json["title"] == "How rain forms"


def test_an_entry_older_than_the_limit_is_discarded(
    monkeypatch: pytest.MonkeyPatch, store: sc.SceneStore, db: Session
) -> None:
    calls = _real(monkeypatch, json.dumps(_process()))
    ss.build_scene("rain", "en", OPEN, store=store)
    row = db.scalars(select(SceneCacheRow)).one()
    row.created_at = now_utc() - timedelta(days=91)
    db.commit()
    assert "cached" not in ss.build_scene("rain", "en", OPEN, store=store)
    assert len(calls) == 2


def test_the_same_question_in_another_locale_is_a_separate_entry(
    monkeypatch: pytest.MonkeyPatch, store: sc.SceneStore, db: Session
) -> None:
    calls = _real(monkeypatch, json.dumps(_process()))
    ss.build_scene("rain", "en", OPEN, store=store)
    out = ss.build_scene("rain", "hi", OPEN, store=store)
    assert "cached" not in out and len(calls) == 2
    assert {r.locale for r in db.scalars(select(SceneCacheRow))} == {"en", "hi"}


def test_no_learner_data_or_raw_question_is_stored(
    monkeypatch: pytest.MonkeyPatch, store: sc.SceneStore, db: Session
) -> None:
    _real(monkeypatch, json.dumps(_process()))
    ss.build_scene("Please explain RAIN!!", "en", OPEN, store=store)
    row = db.scalars(select(SceneCacheRow)).one()
    columns = {c.name for c in SceneCacheRow.__table__.columns}
    assert not any("student" in c or "user" in c or "actor" in c for c in columns)
    assert row.key_text == "scene/v1|en|syllabus|rain".replace("syllabus", "open")
    assert "please" not in row.key_text.lower() and "!" not in row.key_text


def test_an_injected_provider_never_touches_the_store(store: sc.SceneStore, db: Session) -> None:
    provider = FakeProvider([json.dumps(_process())])
    out = ss.build_scene("rain", "en", OPEN, provider, "m", store=store)
    assert out["kind"] == "scene"
    assert db.scalars(select(SceneCacheRow)).first() is None
