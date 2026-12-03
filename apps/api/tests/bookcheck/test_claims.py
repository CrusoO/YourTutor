"""Our own fact layer: short claims in our words, checked against invented book text."""

from __future__ import annotations

import json
from pathlib import Path

from app.bookcheck.check import run_check
from app.bookcheck.items import load_claims, load_items
from app.bookcheck.overlap import run_overlap
from app.bookcheck.settings import Settings
from app.bookcheck.store import read_jsonl
from tests.bookcheck.conftest import write_book

PAGES = [
    "Chapter 1 Motion\n1.1 Speed and velocity\n"
    "In 1665 a careful watcher named Quillon examined a slice of bark and saw small chambers.\n"
    "Speed is the distance travelled in each unit of time and it is measured in metres per second.",
]


def write_facts(content: Path, claims: list[tuple[str, str]]) -> None:
    folder = content / "cbse" / "9" / "physics" / "facts"
    folder.mkdir(parents=True, exist_ok=True)
    lines = ["chapter: motion\n", "facts:\n"]
    for fact_id, claim in claims:
        lines += [
            f"  - id: {fact_id}\n",
            "    topic: speed_and_velocity\n",
            f"    claim: {json.dumps(claim)}\n",
        ]
    (folder / "motion.yaml").write_text("".join(lines), encoding="utf-8", newline="\n")


def verdicts(settings: Settings) -> dict[str, dict]:
    rows = read_jsonl(settings.out_dir / "findings" / "9-physics.jsonl")
    return {r["item_id"]: r for r in rows}


def test_claims_are_loaded_as_facts(content: Path) -> None:
    write_facts(content, [("f1", "Speed is distance travelled in each unit of time.")])
    claims = load_claims(content, 9, "physics")
    assert [(c.id, c.kind, c.topic) for c in claims] == [("f1", "fact", "speed_and_velocity")]
    assert load_items(content, 9, "physics", "claims")[0].id == "f1"
    assert load_items(content, 9, "physics", "drafts") == []  # claims never leak into other sets


def test_a_claim_the_book_supports_agrees(settings: Settings, content: Path) -> None:
    write_book(settings, PAGES)
    write_facts(
        content,
        [
            ("ok-year", "Quillon examined a slice of bark in 1665 and saw small chambers."),
            ("ok-text", "Speed tells how much distance is covered in each unit of time."),
        ],
    )
    counts = run_check(settings, content, 9, "physics", "claims")
    assert counts is not None and counts["agree"] == 2
    assert verdicts(settings)["ok-year"]["kind"] == "fact"


def test_a_wrong_year_is_a_conflict_not_a_pass(settings: Settings, content: Path) -> None:
    write_book(settings, PAGES)
    write_facts(
        content, [("bad-year", "Quillon examined a slice of bark in 1675 and saw chambers.")]
    )
    run_check(settings, content, 9, "physics", "claims")
    row = verdicts(settings)["bad-year"]
    assert row["verdict"] == "possible_conflict"
    assert "number_not_in_book" in row["reasons"]


def test_a_claim_the_book_does_not_carry_is_not_found(settings: Settings, content: Path) -> None:
    write_book(settings, PAGES)
    write_facts(content, [("odd", "Volcanic glaciers produce purple lightning every autumn.")])
    run_check(settings, content, 9, "physics", "claims")
    assert verdicts(settings)["odd"]["verdict"] == "not_found"


def test_a_claim_copied_from_the_book_is_caught_by_the_copy_detector(
    settings: Settings, content: Path
) -> None:
    write_book(settings, PAGES)
    copied = (
        "Speed is the distance travelled in each unit of time "
        "and it is measured in metres per second"
    )
    write_facts(
        content, [("copy", copied), ("own", "Speed tells how far something goes every second.")]
    )
    result = run_overlap(settings, content, [(9, "physics")], n=8)
    assert result["flagged_items"] == ["copy"]
