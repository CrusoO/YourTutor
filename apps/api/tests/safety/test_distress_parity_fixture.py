"""The device's distress screen is tested against a fixture the server writes.

This fails when the fixture is stale.
"""

from __future__ import annotations

import json
from pathlib import Path

from app.safety_lexicon import URGENT, default_lexicon, detect, published_urgent

FIXTURE = (
    Path(__file__).resolve().parents[3] / "web" / "tests" / "fixtures" / "distress-parity.json"
)


def test_the_fixture_matches_the_published_lexicon_and_the_servers_verdicts() -> None:
    data = json.loads(FIXTURE.read_text(encoding="utf-8"))
    assert data["lexicon"] == published_urgent(), "run scripts/write_distress_parity.py"
    lexicon = default_lexicon()
    for case in data["cases"]:
        assert (detect(case["text"], lexicon).risk == URGENT) == case["urgent"], case["text"]
