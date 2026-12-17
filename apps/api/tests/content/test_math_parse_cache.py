"""normalize() runs for every answer checked and every item validated, so it must not re-read
config/notation_profiles.yaml each time, and must still pick up a changed file or config folder."""

from __future__ import annotations

import shutil
from pathlib import Path

import pytest

from app.content import math_parse
from app.registries import loaders
from app.registries.paths import config_dir


@pytest.fixture(autouse=True)
def _fresh_cache():  # noqa: ANN202
    math_parse._profiles_for.cache_clear()
    yield
    math_parse._profiles_for.cache_clear()


def _count_loads(monkeypatch: pytest.MonkeyPatch) -> list[int]:
    calls: list[int] = []
    real = loaders.load_notation_profiles

    def counting(root: Path | None = None):  # noqa: ANN202
        calls.append(1)
        return real(root)

    monkeypatch.setattr(loaders, "load_notation_profiles", counting)
    return calls


def test_the_file_is_read_once_for_many_calls(monkeypatch: pytest.MonkeyPatch) -> None:
    calls = _count_loads(monkeypatch)
    for _ in range(200):
        assert math_parse.normalize("2 × 3") == "2 * 3"
    assert len(calls) == 1


def test_a_changed_file_is_read_again(monkeypatch: pytest.MonkeyPatch, tmp_path: Path) -> None:
    folder = tmp_path / "config"
    shutil.copytree(config_dir(), folder)
    monkeypatch.setenv("CONFIG_DIR", str(folder))
    calls = _count_loads(monkeypatch)
    math_parse.normalize("1 + 1")
    math_parse.normalize("1 + 1")
    assert len(calls) == 1
    path = folder / "notation_profiles.yaml"
    path.write_text(path.read_text(encoding="utf-8") + "\n# edited\n", encoding="utf-8")
    import os

    stat = path.stat()
    os.utime(path, ns=(stat.st_atime_ns, stat.st_mtime_ns + 5_000_000_000))  # a clearly later time
    math_parse.normalize("1 + 1")
    assert len(calls) == 2


def test_a_different_config_folder_is_read_separately(
    monkeypatch: pytest.MonkeyPatch, tmp_path: Path
) -> None:
    calls = _count_loads(monkeypatch)
    math_parse.normalize("1 + 1")
    folder = tmp_path / "other"
    shutil.copytree(config_dir(), folder)
    monkeypatch.setenv("CONFIG_DIR", str(folder))
    math_parse.normalize("1 + 1")
    assert len(calls) == 2
