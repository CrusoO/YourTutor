# ruff: noqa: E501
"""Class 9 biology models that a closed rule decides.

OSMOSIS: five cells, each in its own beaker; the rule is the one the book states (water goes from the
region with more water to the region with less, so a cell in a weaker solution swells, in a stronger
one shrinks, in an equal one stays). KINGDOM: five described organisms sorted by the five kingdom
classification, using the features the book gives for each kingdom. Both stems are made of invented
quantities and invented organisms, so no source-backed fact is needed beyond the rule itself, and
the learner counts how many of five fall in one group. Method A applies the rule by comparison or by
a decision tree; Method B reaches the same count another way (water concentration, or matching each
kingdom's list of required features).
"""

from __future__ import annotations

import random
from collections.abc import Mapping
from fractions import Fraction
from typing import Any

from app.factory.lanes.biology.common import CHAPTERS, Model, number_answer, numeric_draft, plural

# ------------------------------------------------------------------ OSMOSIS

MISC_CELL: dict[str, tuple[str, str]] = {
    "DIRECTION_REVERSED": (
        "Swaps the cells that swell with the cells that shrink",
        "You may have turned the direction of water movement round. Water goes towards the stronger solution.",
    ),
    "EQUAL_INCLUDED": (
        "Counts the cells in an equal solution as well",
        "You may have counted the cells where the strengths match. Nothing moves overall there.",
    ),
    "ALL_FIVE": (
        "Gives all five cells",
        "You may have counted every cell. Each beaker has to be compared with the cell on its own.",
    ),
    "COUNTS_THE_REST": (
        "Counts all the other cells instead",
        "You may have counted the cells that do not match the question. Count the ones that do.",
    ),
    "COUNTS_THE_MOVING": (
        "Counts the cells that do change",
        "You may have counted the cells whose size changes. The question asks about the ones that stay the same.",
    ),
    "ONE_TOO_FEW": (
        "Counts one cell too few",
        "You may have missed one of the beakers. Check every beaker against the cell.",
    ),
    "ONE_TOO_MANY": (
        "Counts one cell too many",
        "You may have counted a beaker that does not fit. Check each one against the rule.",
    ),
    "WRONG_GROUP": (
        "Counts the swelling or shrinking cells",
        "You may have counted cells that swell or shrink. The question asks about a different group.",
    ),
}
POOL = ("2", "3", "4", "5", "6")
PATTERNS: dict[str, tuple[int, ...]] = {
    "p1": (-2, -1, 0, 1, 2), "p2": (-1, -1, 0, 1, 3), "p3": (-3, 0, 0, 2, 4), "p4": (-1, 0, 1, 2, 2),
    "p5": (-2, -2, 0, 1, 1), "p6": (0, 0, 1, 2, 3), "p7": (-3, -1, 0, 0, 1), "p8": (-1, 1, 1, 2, 3),
}  # fmt: skip


def _osmosis(params: Mapping[str, str]) -> Any:
    inside, pat, ask = int(params["inside"]), params["pat"], params["ask"]
    outside = [inside + d for d in PATTERNS[pat]]
    if min(outside) < 0:
        return "a_solution_would_have_negative_strength"
    sw = sum(o < inside for o in outside)
    sh = sum(o > inside for o in outside)
    same = len(outside) - sw - sh
    key = {"swell": sw, "shrink": sh, "same": same}[ask]
    names = "PQRST"
    listing = "; ".join(
        f"{names[i]} is in a solution of strength {o}" for i, o in enumerate(outside)
    )
    question = {
        "swell": "How many of the five cells take in water and swell?",
        "shrink": "How many of the five cells lose water and shrink?",
        "same": "How many of the five cells show no overall movement of water?",
    }[ask]
    stem = (
        f"Five plant cells P, Q, R, S and T each have salt solution of strength {inside} inside them. "
        f"Each cell is put in its own beaker of salt solution, and a bigger number means a stronger solution. {listing}. {question}"
    )
    if ask == "swell":
        wrongs = [
            ("DIRECTION_REVERSED", sh),
            ("EQUAL_INCLUDED", sw + same),
            ("ALL_FIVE", 5),
            ("COUNTS_THE_REST", 5 - sw),
            ("ONE_TOO_FEW", sw - 1),
            ("ONE_TOO_MANY", sw + 1),
        ]
    elif ask == "shrink":
        wrongs = [
            ("DIRECTION_REVERSED", sw),
            ("EQUAL_INCLUDED", sh + same),
            ("ALL_FIVE", 5),
            ("COUNTS_THE_REST", 5 - sh),
            ("ONE_TOO_FEW", sh - 1),
            ("ONE_TOO_MANY", sh + 1),
        ]
    else:
        wrongs = [
            ("COUNTS_THE_MOVING", sw + sh),
            ("WRONG_GROUP", sw),
            ("WRONG_GROUP", sh),
            ("ALL_FIVE", 5),
            ("ONE_TOO_FEW", same - 1),
            ("ONE_TOO_MANY", same + 1),
        ]
    steps = [
        f"Compare the strength outside each cell with the strength inside, which is {inside}.",
        f"A weaker solution outside means water goes in and the cell swells. A stronger one means the cell shrinks. An equal one means no overall movement. That gives {sw} swelling, {sh} shrinking and {same} unchanged.",
        f"So {plural(key, 'cell')} {'swell' if ask == 'swell' else 'shrink' if ask == 'shrink' else 'show no overall movement'}.".replace(
            "1 cells", "1 cell"
        ),
    ]
    hints = [
        "Water crosses the membrane from where it is more plentiful to where it is less plentiful.",
        "A weaker solution holds more water. Compare the strength in each beaker with the strength inside the cells.",
        "Go through the beakers one at a time and keep a tally for the group the question asks about.",
    ]
    bio = {
        "model": "CELL.OSMOSIS",
        "variant": ask,
        "inside": inside,
        "outside": outside,
        "ask": ask,
    }
    return numeric_draft(
        variant=ask, bio=bio, coeff=Fraction(1), const=Fraction(key), value=Fraction(key),
        unit="cells", stem=stem, hints=hints, steps=steps,
        wrongs=[(n, Fraction(v)) for n, v in wrongs], difficulty=0.4, role="apply",
        prediction="Before you count, will most of the cells swell, shrink or stay the same?",
        features=["osmosis_direction"],
    )  # fmt: skip


def solve_osmosis_a(bio: Mapping[str, Any]) -> dict[str, Any]:
    inside, outside = int(bio["inside"]), [int(o) for o in bio["outside"]]
    n = {
        "swell": sum(o < inside for o in outside),
        "shrink": sum(o > inside for o in outside),
        "same": sum(o == inside for o in outside),
    }[bio["ask"]]
    return number_answer(Fraction(n), "cells")


def solve_osmosis_b(bio: Mapping[str, Any]) -> dict[str, Any]:
    inside_water = 100 - int(bio["inside"])  # a stronger solution holds less water
    tally = {"swell": 0, "shrink": 0, "same": 0}
    for o in bio["outside"]:
        net_in = (
            100 - int(o)
        ) - inside_water  # more water outside than inside: net movement inward
        tally["swell" if net_in > 0 else "shrink" if net_in < 0 else "same"] += 1
    return number_answer(Fraction(tally[bio["ask"]]), "cells")


# ------------------------------------------------------------------ KINGDOMS

MISC_DIV: dict[str, tuple[str, str]] = {
    "COUNTS_NEAREST_KINGDOM": (
        "Counts the kingdom that looks most like the one asked about",
        "You may have counted the neighbouring kingdom. Check every feature, not only the first one.",
    ),
    "LEAVES_OUT_ONE": (
        "Leaves out one organism that belongs",
        "You may have missed an organism that fits every feature of the kingdom.",
    ),
    "COUNTS_ONE_EXTRA": (
        "Adds one organism that does not belong",
        "You may have counted an organism that fails one of the features of the kingdom.",
    ),
    "COUNTS_ALL_FIVE": (
        "Gives all five organisms",
        "You may have counted every organism. Each one belongs to exactly one kingdom.",
    ),
}
KINGDOMS = ("Monera", "Protista", "Fungi", "Plantae", "Animalia")
NEAREST = {
    "Monera": "Protista",
    "Protista": "Monera",
    "Fungi": "Plantae",
    "Plantae": "Fungi",
    "Animalia": "Plantae",
}
FOOD = {
    "own": "makes its own food by photosynthesis",
    "absorb": "absorbs food from dead or living matter",
    "other": "takes in food from other organisms",
}
# profile: (cells, nucleus, wall, food)
Profile = tuple[str, str, str, str]


def _tree(p: Profile) -> str | None:
    """Method A: the decision tree, from the first question down. None where the book gives no rule."""
    cells, nucleus, wall, food = p
    if nucleus == "no":
        return "Monera" if cells == "single" else None
    if wall == "yes" and food == "absorb":
        return "Fungi"
    if cells == "single":
        return "Protista" if wall == "no" else None
    if wall == "yes" and food == "own":
        return "Plantae"
    if wall == "no" and food == "other":
        return "Animalia"
    return None


REQUIRED: dict[str, dict[str, tuple[str, ...]]] = {
    "Monera": {"cells": ("single",), "nucleus": ("no",)},
    "Protista": {"cells": ("single",), "nucleus": ("yes",), "wall": ("no",)},
    "Fungi": {"nucleus": ("yes",), "wall": ("yes",), "food": ("absorb",)},
    "Plantae": {"cells": ("many",), "nucleus": ("yes",), "wall": ("yes",), "food": ("own",)},
    "Animalia": {"cells": ("many",), "nucleus": ("yes",), "wall": ("no",), "food": ("other",)},
}


def _matches(p: Profile, kingdom: str) -> bool:
    """Method B: does the organism have every feature the kingdom requires?"""
    have = dict(zip(("cells", "nucleus", "wall", "food"), p, strict=True))
    return all(have[k] in allowed for k, allowed in REQUIRED[kingdom].items())


def _valid_profiles() -> list[Profile]:
    out: list[Profile] = []
    for c in ("single", "many"):
        for n in ("yes", "no"):
            for w in ("yes", "no"):
                for f in FOOD:
                    p = (c, n, w, f)
                    if _tree(p) is not None and sum(_matches(p, k) for k in KINGDOMS) == 1:
                        out.append(p)
    return out


PROFILES = _valid_profiles()


def _sets() -> dict[str, tuple[int, ...]]:
    rng = random.Random(9)
    seen: set[tuple[int, ...]] = set()
    out: dict[str, tuple[int, ...]] = {}
    while len(out) < 40:
        pick = tuple(rng.randrange(len(PROFILES)) for _ in range(5))
        if pick not in seen:
            seen.add(pick)
            out[f"s{len(out)}"] = pick
    return out


SETS = _sets()


def _describe(p: Profile) -> str:
    cells, nucleus, wall, food = p
    return (
        f"{'a single cell' if cells == 'single' else 'many cells'}, "
        f"{'has a nucleus' if nucleus == 'yes' else 'has no nucleus'}, "
        f"{'has a cell wall' if wall == 'yes' else 'has no cell wall'}, {FOOD[food]}"
    )


def _kingdom(params: Mapping[str, str]) -> Any:
    organisms = [PROFILES[i] for i in SETS[params["set"]]]
    ask = params["kingdom"]
    counts = {k: sum(_tree(p) == k for p in organisms) for k in KINGDOMS}
    key = counts[ask]
    if key < 1 or key > 4:
        return "the_kingdom_is_missing_or_everything"
    names = "PQRST"
    listing = " ".join(f"{names[i]} has {_describe(p)}." for i, p in enumerate(organisms))
    stem = f"Five organisms are described. {listing} Using the five kingdom classification, how many of them belong to the kingdom {ask}?"
    wrongs = [
        ("COUNTS_NEAREST_KINGDOM", counts[NEAREST[ask]]),
        ("LEAVES_OUT_ONE", key - 1),
        ("COUNTS_ONE_EXTRA", key + 1),
        ("COUNTS_ALL_FIVE", 5),
    ]
    steps = [
        "Decide for each organism whether it has a nucleus, how many cells it has, whether it has a cell wall and how it gets food.",
        f"Match each organism with the kingdom whose features it has. The tally for {ask} is {key}.",
        f"So {plural(key, 'organism')} belong to {ask}.",
    ]
    hints = [
        "Each kingdom is picked out by a few features, so first ask which features the kingdom in the question must have.",
        "Check each organism against those features one at a time, starting with whether it has a nucleus and how many cells it has.",
        "Go through the organisms in order and keep a tally of the ones that fit every feature of the kingdom.",
    ]
    bio = {
        "model": "DIV.KINGDOM",
        "variant": ask,
        "organisms": [list(p) for p in organisms],
        "ask": ask,
    }
    return numeric_draft(
        variant=ask, bio=bio, coeff=Fraction(1), const=Fraction(key), value=Fraction(key),
        unit="organisms", stem=stem, hints=hints, steps=steps,
        wrongs=[(n, Fraction(v)) for n, v in wrongs], difficulty=0.5, role="apply",
        prediction="Before you count, how many of the five do you expect to be in this kingdom?",
        features=["five_kingdoms"],
    )  # fmt: skip


def solve_kingdom_a(bio: Mapping[str, Any]) -> dict[str, Any]:
    n = sum(_tree(tuple(p)) == bio["ask"] for p in bio["organisms"])  # type: ignore[arg-type]
    return number_answer(Fraction(n), "organisms")


def solve_kingdom_b(bio: Mapping[str, Any]) -> dict[str, Any]:
    n = sum(_matches(tuple(p), bio["ask"]) for p in bio["organisms"])  # type: ignore[arg-type]
    return number_answer(Fraction(n), "organisms")


GRADE9_MODELS: dict[str, Model] = {
    m.id: m
    for m in (
        Model(
            "CELL.OSMOSIS", "BIO.CELL.OSMOSIS", CHAPTERS["CELL"],
            "Say which way water moves into or out of a cell from the strength of the solutions",
            "strength_comparison", "water_concentration_flow", "bio.osmosis_compare", "bio.osmosis_flow",
            {"inside": POOL, "pat": tuple(PATTERNS), "ask": ("swell", "shrink", "same")},
            _osmosis, solve_osmosis_a, solve_osmosis_b,
        ),
        Model(
            "DIV.KINGDOM", "BIO.DIV.KINGDOM", CHAPTERS["DIV"],
            "Sort organisms into the five kingdoms from their features",
            "decision_tree", "required_feature_match", "bio.kingdom_tree", "bio.kingdom_features",
            {"set": tuple(SETS), "kingdom": KINGDOMS},
            _kingdom, solve_kingdom_a, solve_kingdom_b,
        ),
    )
}  # fmt: skip
