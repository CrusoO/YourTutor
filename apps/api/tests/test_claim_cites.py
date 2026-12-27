"""The claim-id lint: the real repo is clean, and each rule fires on a small broken copy."""

from __future__ import annotations

from pathlib import Path

import pytest
import yaml

from app.content import cites

REAL = Path(__file__).parents[3] / "content"


def _write(path: Path, data: dict) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(yaml.safe_dump(data, sort_keys=False), encoding="utf-8")


@pytest.fixture
def tiny(tmp_path: Path) -> Path:
    root = tmp_path / "content"
    _write(
        root / "cbse/10/physics/facts/light.yaml",
        {
            "chapter": "light",
            "facts": [
                {"id": "phy10-light-a", "topic": "t", "claim": "Claim a."},
                {"id": "phy10-light-b", "topic": "t", "claim": "Claim b."},
            ],
        },
    )
    _write(
        root / "cbse/10/physics/items/authored/light/x.01.yaml",
        {"id": "A.10.physics.light.x.01"},
    )
    src = tmp_path / "replies.ts"
    src.write_text('const R = { "JV.A.ONE": "text" };', encoding="utf-8")
    _write(
        root / "cites/cbse/10/physics/light.yaml",
        {
            "class": 10,
            "subject": "physics",
            "chapter": "light",
            "misconception_source": "replies.ts",
            "cites": [
                {"ref": "item:A.10.physics.light.x.01", "claims": ["phy10-light-a"]},
                {"ref": "misconception:JV.A.ONE", "claims": ["phy10-light-b"]},
            ],
        },
    )
    return root


def test_real_repo_is_clean() -> None:
    report = cites.run(REAL)
    assert report.errors == []
    assert report.facts > 2900 and report.refs >= 34


def test_tiny_is_clean(tiny: Path) -> None:
    assert cites.run(tiny).errors == []


def _edit(tiny: Path, fn) -> list[str]:  # noqa: ANN001
    p = tiny / "cites/cbse/10/physics/light.yaml"
    data = yaml.safe_load(p.read_text(encoding="utf-8"))
    fn(data)
    _write(p, data)
    return cites.run(tiny).errors


def test_unknown_claim(tiny: Path) -> None:
    errs = _edit(tiny, lambda d: d["cites"][0].update(claims=["phy10-light-zzz"]))
    assert any("phy10-light-zzz" in e for e in errs)


def test_item_without_cite(tiny: Path) -> None:
    errs = _edit(tiny, lambda d: d["cites"].pop(0))
    assert any("cites no claim" in e and "x.01" in e for e in errs)


def test_reply_without_cite(tiny: Path) -> None:
    errs = _edit(tiny, lambda d: d["cites"].pop(1))
    assert any("JV.A.ONE" in e for e in errs)


def test_unknown_item_and_empty_claims(tiny: Path) -> None:
    errs = _edit(tiny, lambda d: d["cites"].append({"ref": "item:nope", "claims": []}))
    assert any("not an item" in e for e in errs)
    assert any("nope cites no claim" in e for e in errs)


def test_duplicate_fact_id_across_files(tiny: Path) -> None:
    _write(
        tiny / "cbse/10/physics/facts/other.yaml",
        {"chapter": "other", "facts": [{"id": "phy10-light-a", "topic": "t", "claim": "Again."}]},
    )
    assert any("also used in" in e for e in cites.run(tiny).errors)


def test_fact_id_must_match_class_and_subject(tiny: Path) -> None:
    _write(
        tiny / "cbse/10/physics/facts/odd.yaml",
        {"chapter": "odd", "facts": [{"id": "bio9-odd-a", "topic": "t", "claim": "x"}]},
    )
    assert any("does not match class 10 physics" in e for e in cites.run(tiny).errors)
