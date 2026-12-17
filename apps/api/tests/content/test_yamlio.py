"""The fast YAML reader must read exactly what yaml.safe_load reads."""

from __future__ import annotations

from pathlib import Path

import yaml

from app.content import yamlio
from app.registries.paths import repo_root

SAMPLE = """
id: ITEM.1
n: 12
x: 3.5
flag: true
off: no
nothing: null
when: 2026-12-17
text: "Solve: x + 7 = 12"
unicode: "x² − 3 ≥ 0, नमस्ते"
list: [1, 2, {a: b}]
base: &b {k: v}
again: *b
multi: |
  line one
  line two
"""


def test_reads_the_same_as_safe_load() -> None:
    assert yamlio.safe_load(SAMPLE) == yaml.safe_load(SAMPLE)


def test_the_fallback_reads_the_same(monkeypatch) -> None:  # noqa: ANN001
    monkeypatch.setattr(yamlio, "_Loader", yaml.SafeLoader)
    assert yamlio.safe_load(SAMPLE) == yaml.safe_load(SAMPLE)


def test_reads_real_content_files_the_same() -> None:
    files = sorted((repo_root() / "content").rglob("*.yaml"))
    assert files
    for path in files[:: max(1, len(files) // 60)]:  # about 60 files spread across the folder
        text = Path(path).read_text(encoding="utf-8")
        assert yamlio.safe_load(text) == yaml.safe_load(text), path


def test_bad_yaml_still_raises_a_yaml_error() -> None:
    try:
        yamlio.safe_load("a: [1, 2")
    except yaml.YAMLError:
        return
    raise AssertionError("bad YAML was accepted")
