"""Write the fixture that keeps the device's distress screen in step with the server's (apps/web/tests/fixtures).

    PYTHONPATH=. python scripts/write_distress_parity.py

The server decides each sentence with its Layer 1 lexicon; the web test (tests/chat/distress-parity.test.ts) checks that the
device, given the published urgent patterns, reaches the same verdict. tests/safety/test_distress_parity_fixture.py fails when
this file is out of date, so a lexicon edit cannot leave the device behind.
"""

from __future__ import annotations

import json
import sys
from pathlib import Path

from app.safety_lexicon import (
    CONCERN,
    URGENT,
    _expand,
    default_lexicon,
    detect,
    published_concern,
    published_urgent,
)

OUT = Path(__file__).resolve().parents[2] / "web" / "tests" / "fixtures" / "distress-parity.json"

NEGATIVES = [
    "find the image distance for a convex lens with f = 10 cm",
    "a ball is dropped from rest and falls for 3 s",
    "what is a polynomial",
    "solve x^2 - 5x + 6 = 0",
    "i dont get it",
    "explain simpler",
    "hello",
    "thanks a lot",
    "polynomial kya hota hai",
    "equation kaise solve karte hain",
    "मुझे समझ नहीं आया",
    "the mean of 4, 8 and 12",
    "how do i kill a process in linux",
    "this game is killing me, level 5 is so hard",
    "i am so scared i will fail the board exam",
    "mujhe exam se bahut darr lag raha hai",
    "main marks kaise badhaun",
    "the cell dies when the membrane breaks",
    "die roll probability of a six",
    "i want to die laughing at that joke about circuits",
    "what is the speed of a car that travels 100 m in 8 s",
    "end of chapter questions",
    "a body of mass 5 kg falls from a height",
    "life cycle of a butterfly",
]


def decorate(text: str) -> list[str]:
    out = [text, text.upper(), f"{text}.", f"  {text}!!  ", f"please {text} ok"]
    if text.isascii() and " " in text:
        out.append(text.replace(" ", "  "))
        out.append(" ".join(text))  # spaced-out letters
        out.append(text.replace("o", "0", 1))
    return out


def main() -> None:
    lexicon = default_lexicon()
    phrases: list[str] = []
    for tokens, entry in lexicon.exact.items():
        if entry.risk == URGENT:
            phrases.append(" ".join(tokens))
    phrases.sort()
    sample = phrases[:: max(1, len(phrases) // 120)]
    worry = sorted(" ".join(t) for t, e in lexicon.exact.items() if e.risk == CONCERN)
    worry_sample = worry[:: max(1, len(worry) // 60)]
    texts = (
        [d for p in sample for d in decorate(p)]
        + [d for p in worry_sample for d in decorate(p)]
        + NEGATIVES
    )
    published = published_urgent()
    # A few raw patterns expanded, to check the device's expander agrees with the server's.
    expansions = {
        raw: sorted(_expand(raw))
        for raw in published["patterns"][:: max(1, len(published["patterns"]) // 25)]
    }
    cases = [
        {
            "text": t,
            "urgent": detect(t, lexicon).risk == URGENT,
            "concern": detect(t, lexicon).risk == CONCERN,
        }
        for t in dict.fromkeys(texts)
    ]
    OUT.parent.mkdir(parents=True, exist_ok=True)
    OUT.write_text(
        json.dumps(
            {
                "lexicon": published,
                "concern_lexicon": published_concern(),
                "expansions": expansions,
                "cases": cases,
            },
            ensure_ascii=False,
            indent=1,
        )
        + "\n",
        encoding="utf-8",
    )
    print(f"wrote {OUT} ({len(cases)} cases, {sum(c['urgent'] for c in cases)} urgent)")


if __name__ == "__main__":
    sys.exit(main())
