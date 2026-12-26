"""Claim-id lint: every lesson line and item must rest on one of OUR fact claims.

Reads only our own files (no books, no model, no network). Run it with
`python -m app.content.cites` from apps/api. Exit code 1 means an error.

Files read:
- `content/cbse/<class>/<subject>/facts/<chapter>.yaml` and `.../formulas/<chapter>.yaml`: our
  claims, each with an id.
- `content/cites/**/*.yaml`: which claim ids each item and each misconception reply cites.

Errors: a fact id used twice anywhere, a malformed fact id, a cite of an unknown claim, a duplicate
or unknown ref, an item of the chapter or an optics reply that cites nothing. Info: facts that
nothing cites yet.
"""

from __future__ import annotations

import argparse
import re
import sys
from dataclasses import dataclass, field
from pathlib import Path
from typing import Any

import yaml

ID_PATTERN = re.compile(r"^(?P<prefix>[a-z]{3,4})(?P<cls>\d{1,2})-[a-z0-9]+(?:-[a-z0-9]+)*$")
PREFIX = {"phy": "physics", "chem": "chemistry", "bio": "biology", "math": "maths"}
REPLY_ID = re.compile(r'"(JV\.[A-Z0-9_.]+)"\s*:')


@dataclass
class Report:
    errors: list[str] = field(default_factory=list)
    info: list[str] = field(default_factory=list)
    facts: int = 0
    cited_files: int = 0
    refs: int = 0


def _load(path: Path) -> Any:
    return yaml.safe_load(path.read_text(encoding="utf-8"))


def _repo_root(content_root: Path) -> Path:
    return content_root.parent


def read_facts(content_root: Path, report: Report) -> dict[tuple[int, str, str], dict[str, str]]:
    """All claims, keyed by (class, subject, chapter) -> {id: claim}. Checks ids on the way."""
    seen: dict[str, str] = {}
    out: dict[tuple[int, str, str], dict[str, str]] = {}
    paths = sorted(content_root.glob("cbse/*/*/facts/*.yaml")) + sorted(
        content_root.glob("cbse/*/*/formulas/*.yaml")
    )
    for path in paths:
        cls, subject = int(path.parts[-4]), path.parts[-3]
        data = _load(path) or {}
        claims = out.setdefault((cls, subject, path.stem), {})
        for entry in (data.get("facts") or []) + (data.get("formulas") or []):
            fid = str(entry.get("id", ""))
            where = f"{path.relative_to(content_root)}"
            report.facts += 1
            m = ID_PATTERN.match(fid)
            if not m:
                report.errors.append(f"{where}: fact id {fid!r} is not well formed")
            elif int(m["cls"]) != cls or PREFIX.get(m["prefix"]) != subject:
                report.errors.append(
                    f"{where}: fact id {fid!r} does not match class {cls} {subject}"
                )
            if fid in seen:
                report.errors.append(f"{where}: fact id {fid!r} is also used in {seen[fid]}")
            seen[fid] = where
            if not str(entry.get("claim", "")).strip():
                report.errors.append(f"{where}: fact {fid!r} has no claim text")
            if not str(entry.get("topic", "")).strip():
                report.errors.append(f"{where}: fact {fid!r} has no topic")
            claims[fid] = str(entry.get("claim", ""))
    return out


def item_ids(content_root: Path, cls: int, subject: str, chapter: str) -> set[str]:
    folder = content_root / "cbse" / str(cls) / subject / "items" / "authored" / chapter
    return {str(_load(p)["id"]) for p in folder.glob("*.yaml")}


def reply_ids(source: Path) -> set[str]:
    return set(REPLY_ID.findall(source.read_text(encoding="utf-8")))


def check_cites_file(
    path: Path,
    content_root: Path,
    facts: dict[tuple[int, str, str], dict[str, str]],
    report: Report,
    cited: set[str],
) -> None:
    where = str(path.relative_to(content_root))
    data = _load(path) or {}
    try:
        cls, subject, chapter = int(data["class"]), str(data["subject"]), str(data["chapter"])
    except (KeyError, TypeError, ValueError):
        report.errors.append(f"{where}: needs class, subject and chapter")
        return
    claims = facts.get((cls, subject, chapter))
    if claims is None:
        report.errors.append(f"{where}: no facts file for class {cls} {subject} {chapter}")
        return
    items = item_ids(content_root, cls, subject, chapter)
    source = data.get("misconception_source")
    replies: set[str] = set()
    if source:
        source_path = _repo_root(content_root) / str(source)
        if source_path.is_file():
            replies = reply_ids(source_path)
        else:
            report.errors.append(f"{where}: misconception_source {source!r} is not a file")
    seen: set[str] = set()
    report.cited_files += 1
    for entry in data.get("cites") or []:
        ref = str(entry.get("ref", ""))
        ids = [str(c) for c in entry.get("claims") or []]
        report.refs += 1
        kind, _, name = ref.partition(":")
        if ref in seen:
            report.errors.append(f"{where}: {ref} is listed twice")
        seen.add(ref)
        if kind == "item" and name not in items:
            report.errors.append(f"{where}: {ref} is not an item of {chapter}")
        elif kind == "misconception" and name not in replies:
            report.errors.append(f"{where}: {ref} is not a reply in {source}")
        elif kind not in ("item", "misconception"):
            report.errors.append(f"{where}: ref {ref!r} must start with item: or misconception:")
        if not ids:
            report.errors.append(f"{where}: {ref} cites no claim")
        if len(set(ids)) != len(ids):
            report.errors.append(f"{where}: {ref} cites the same claim twice")
        for cid in ids:
            if cid not in claims:
                report.errors.append(f"{where}: {ref} cites {cid!r}, which is not in {chapter}")
            else:
                cited.add(cid)
    for name in sorted(items):
        if f"item:{name}" not in seen:
            report.errors.append(f"{where}: item {name} cites no claim")
    for name in sorted(replies):
        if f"misconception:{name}" not in seen:
            report.errors.append(f"{where}: reply {name} cites no claim")
    uncited = [c for c in claims if c not in cited]
    if uncited:
        report.info.append(
            f"{where}: {len(uncited)} of {len(claims)} claims are cited by nothing yet"
        )


def run(content_root: Path) -> Report:
    report = Report()
    facts = read_facts(content_root, report)
    cited: set[str] = set()
    for path in sorted((content_root / "cites").glob("**/*.yaml")):
        check_cites_file(path, content_root, facts, report, cited)
    return report


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(prog="python -m app.content.cites", description=__doc__)
    parser.add_argument("--content-root", type=Path, default=Path(__file__).parents[4] / "content")
    args = parser.parse_args(argv)
    report = run(args.content_root)
    for line in report.errors:
        print(f"error {line}")
    for line in report.info:
        print(f"info  {line}")
    print(
        f"claim-id lint: {report.facts} facts, {report.cited_files} cites files, "
        f"{report.refs} refs, "
        f"{len(report.errors)} errors"
    )
    return 1 if report.errors else 0


if __name__ == "__main__":
    sys.exit(main())
