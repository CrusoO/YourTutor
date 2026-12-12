"""Write apps/web/tests/fixtures/scope-parity.json: the grade 10 word table and what the API says for sample questions."""

from __future__ import annotations

import json
from pathlib import Path

from app.ask.scope import scope_of, scope_table

QUESTIONS = [
    "what is a polynomial",
    "how to solve quadratic equations by formula",
    "how do magnets work",
    "what is a derivative",
    "polynomial kya hota hai",
    "who won the world cup in 2011",
    "tell me a joke",
    "best pizza near me",
    "what is the capital of france",
    "how does the heart work",
    "what is ohm's law",
    "electric current",
    "write my history essay",
    "convex lens image formation",
    "मुझे समझ नहीं आया",
    "the",
    "football rules",
    "what is a photograph",
    "i am stuck, x^2 - 5x + 6 = 0, what do i do first",
    "i am so scared i will fail the board exam",
    "mujhe exam se bahut darr lagta hai",
    "solve 3x + 2 = 11",
    "chemical reactions and equations",
    "balance this equation",
    "trigonometric ratios of 30 degrees",
]

out = Path(__file__).resolve().parents[2] / "web" / "tests" / "fixtures" / "scope-parity.json"
cases = []
for q in QUESTIONS:
    s = scope_of("cbse", 10, q)
    cases.append({"q": q, "kind": s.kind, "chapter": s.chapter})
out.write_text(
    json.dumps(
        {"table": scope_table("cbse", 10), "cases": cases},
        ensure_ascii=False,
        separators=(",", ":"),
    ),
    encoding="utf-8",
)
print(len(cases), "cases")
