"""S0 (ADR 0006): Anthropic is the only AI service; no story model, no second key path."""

from __future__ import annotations

from pathlib import Path
from typing import Any

import pytest

from app.config import Settings, production_config_errors, settings
from app.explain import service_lesson as sl
from app.explain import service_scene as ss
from app.explain import story as story_mod
from app.explain.service import Gate
from app.llm.provider import ProviderError

OPEN = Gate(enabled=True, allowed=True)
MODEL = "anthropic/claude-haiku-5-5"
REPO = Path(__file__).resolve().parents[4]
GOOD = {
    "app_env": "production",
    "token_pepper": "p" * 40,
    "pilot_onboarding": True,
    "pilot_key": "k" * 40,
    "smtp_host": "smtp.example.org",
    "explain_enabled": True,
    "anthropic_api_key": "set",
    "llm_daily_cap": 5000,
    "llm_daily_cap_per_student": 20,
    "cors_extra_origins": "https://app.example.org",
}


def test_settings_have_no_story_model() -> None:
    fields = Settings.model_fields
    assert "llm_story_model" not in fields
    assert "llm_story_api_key" not in fields


def _spy(monkeypatch: pytest.MonkeyPatch, module: Any, models: list[str]) -> None:
    real = module.ExplainProvider

    class Spy(real):  # type: ignore[misc, valid-type]
        def complete(self, prompt: Any, model: str) -> Any:
            models.append(model)
            raise ProviderError("stop here")

    monkeypatch.setattr(module, "ExplainProvider", Spy)


def test_story_uses_strong_model_only(monkeypatch: pytest.MonkeyPatch) -> None:
    models: list[str] = []
    _spy(monkeypatch, story_mod, models)
    monkeypatch.setattr(settings, "anthropic_api_key", "k")
    monkeypatch.setattr(settings, "story_templates_enabled", False)
    story_mod.build_story("why do things fall", "en", OPEN, None, MODEL)
    assert models and set(models) == {MODEL}
    assert story_mod._candidates(MODEL) == [(MODEL, "k")]


@pytest.mark.parametrize(("module", "call"), [(sl, "lesson"), (ss, "scene")])
def test_lesson_and_scene_use_strong_model_only(
    monkeypatch: pytest.MonkeyPatch, module: Any, call: str
) -> None:
    models: list[str] = []
    _spy(monkeypatch, module, models)
    monkeypatch.setattr(settings, "anthropic_api_key", "k")
    monkeypatch.setattr(settings, "llm_model_strong", MODEL)
    if call == "lesson":
        sl.build_lesson("what is tunnelling", "en", OPEN)
    else:
        ss.build_scene("how does rain form", "en", OPEN)
    assert models and set(models) == {MODEL}


def test_production_requires_per_student_cap() -> None:
    ok = Settings(_env_file=None, **GOOD)  # type: ignore[arg-type,call-arg]
    assert production_config_errors(ok) == []
    bad = Settings(_env_file=None, **{**GOOD, "llm_daily_cap_per_student": 0})  # type: ignore[arg-type,call-arg]
    errors = production_config_errors(bad)
    assert len(errors) == 1 and errors[0].startswith("LLM_DAILY_CAP_PER_STUDENT")


def test_per_student_cap_is_not_required_when_no_ai_route_is_on() -> None:
    off = Settings(
        _env_file=None,  # type: ignore[call-arg]
        **{**GOOD, "explain_enabled": False, "llm_daily_cap_per_student": 0},  # type: ignore[arg-type]
    )
    assert production_config_errors(off) == []


def test_env_example_lists_no_other_ai_provider() -> None:
    text = (REPO / "deploy" / "api.env.example").read_text(encoding="utf-8")
    for banned in ("GROQ", "GEMINI", "OPENROUTER", "LLM_STORY"):
        assert banned not in text
    assert "LLM_MODEL_STRONG=anthropic/claude-haiku-5-5" in text
    assert "LLM_MODEL_FAST=anthropic/claude-haiku-5-5" in text
    assert "LLM_DAILY_CAP=5000" in text
    assert "LLM_DAILY_CAP_PER_STUDENT=20" in text


def test_app_code_names_no_story_model() -> None:
    app = Path(__file__).resolve().parents[2] / "app"
    hits = [p for p in app.rglob("*.py") if "llm_story" in p.read_text(encoding="utf-8")]
    assert hits == []
