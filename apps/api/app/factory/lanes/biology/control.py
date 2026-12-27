# ruff: noqa: E501
"""Control and coordination: follow a signal along a printed pathway, and count the parts it reaches.

The stem prints the order of the five parts, so the learner needs only the bookkeeping: a signal
passes along the parts in order and stops at the damaged one. Facts that need a source (names of
brain parts, hormone jobs, plant hormones) are deliberately not here. Method A counts with a closed
form; Method B walks the signal along the list part by part and stops where it meets the damage.
"""

from __future__ import annotations

from collections.abc import Mapping
from fractions import Fraction
from typing import Any

from app.factory.lanes.biology.common import CHAPTERS, Model, number_answer, numeric_draft, plural

CH = CHAPTERS["CTRL"]

MISC: dict[str, tuple[str, str]] = {
    "LEAVES_OUT_DAMAGED_PART": (
        "Counts one part too few",
        "You may have left out the damaged part, or stopped counting one part early. Count exactly the parts the question asks about.",
    ),
    "COUNTS_PAST_DAMAGE": (
        "Counts one part too many",
        "You may have counted one part past the damage. A signal cannot pass a part that is damaged.",
    ),
    "OTHER_SIDE_OF_DAMAGE": (
        "Counts the parts on the other side of the damage",
        "You may have counted the parts after the damage where the parts before it were asked for, or the other way round.",
    ),
    "WHOLE_PATH": (
        "Gives the number of parts in the whole path",
        "You may have counted every part. The damage stops the signal part of the way along.",
    ),
}

PATHS: dict[str, list[str]] = {
    "reflex": ["receptor", "sensory neuron", "spinal cord", "motor neuron", "effector"],
    "voluntary": ["receptor", "sensory neuron", "brain", "motor neuron", "effector"],
}
CONTEXTS: dict[str, tuple[str, str]] = {
    # key: (the event, the name of the pathway)
    "reflex:pan": ("A person touches a hot pan and pulls the hand away at once.", "reflex arc"),
    "reflex:thorn": ("A person steps on a thorn and lifts the foot at once.", "reflex arc"),
    "reflex:flame": (
        "A person brushes a candle flame and jerks the finger back at once.",
        "reflex arc",
    ),
    "voluntary:page": (
        "A student sees the end of a page and decides to turn it.",
        "pathway of a voluntary action",
    ),
    "voluntary:pencil": (
        "A student sees a pencil on the desk and decides to pick it up.",
        "pathway of a voluntary action",
    ),
    "voluntary:door": (
        "A person hears a knock and decides to open the door.",
        "pathway of a voluntary action",
    ),
}
ASKS = ("reached", "blocked", "passed_on")


def _count(path: str, cut: int, ask: str) -> int:
    n = len(PATHS[path])
    return {"reached": cut, "blocked": n - cut, "passed_on": cut - 1}[ask]


def _arc(params: Mapping[str, str]) -> Any:
    q, cut, ask = params["q"], int(params["cut"]), params["ask"]
    path = q.split(":")[0]
    parts = PATHS[path]
    n = len(parts)
    event, name = CONTEXTS[q]
    damaged = parts[cut - 1]
    value = _count(path, cut, ask)
    order = ", ".join(parts)
    lead = f"{event} The signal follows the {name}: {order}, in that order. Only the {damaged} is damaged, so it cannot pass the signal on."
    if ask == "reached":
        stem = f"{lead} How many of the five parts receive the signal, counting the damaged part?"
        wrongs = [
            ("LEAVES_OUT_DAMAGED_PART", value - 1), ("COUNTS_PAST_DAMAGE", value + 1),
            ("OTHER_SIDE_OF_DAMAGE", n - cut), ("WHOLE_PATH", n),
        ]  # fmt: skip
        steps = [
            f"The parts in order are {order}.",
            f"The signal moves along them until it meets the damaged {damaged}, which is part number {cut}.",
            f"It reaches parts 1 to {cut}, so {plural(value, 'part')} receive the signal.",
        ]
        pred = "Will the signal reach more than half of the five parts, or fewer?"
    elif ask == "blocked":
        stem = f"{lead} How many of the five parts never receive the signal?"
        wrongs = [
            ("LEAVES_OUT_DAMAGED_PART", value - 1), ("COUNTS_PAST_DAMAGE", value + 1),
            ("OTHER_SIDE_OF_DAMAGE", cut), ("WHOLE_PATH", n),
        ]  # fmt: skip
        steps = [
            f"The parts in order are {order}.",
            f"The signal stops at the damaged {damaged}, which is part number {cut}, so it never goes past it.",
            f"The parts after it are numbers {cut + 1} to {n}, so {plural(value, 'part')} never receive the signal.",
        ]
        pred = "Will the damage be near the start of the path or the end, and so will many parts be cut off?"
    else:
        stem = f"{lead} How many parts pass the signal on to the next part?"
        wrongs = [
            ("LEAVES_OUT_DAMAGED_PART", value - 1), ("COUNTS_PAST_DAMAGE", value + 1),
            ("OTHER_SIDE_OF_DAMAGE", n - cut), ("WHOLE_PATH", n),
        ]  # fmt: skip
        steps = [
            f"The parts in order are {order}.",
            f"Only the parts before the damaged {damaged} can pass the signal on, because the damaged part is number {cut}.",
            f"That is parts 1 to {cut - 1}, so {plural(value, 'part')} pass the signal on.",
        ]
        pred = "Does the damaged part itself pass the signal on?"
    hints = [
        "Think about the signal as a message passed from one part to the next, always in the printed order.",
        "Find the damaged part in the list and number the parts from the start of the path.",
        "The signal cannot skip over a damaged part. Count only the parts the question asks about.",
    ]
    bio = {
        "model": "CTRL.REFLEX_ARC", "variant": ask, "path": path, "parts": parts,
        "damaged": damaged, "ask": ask,
    }  # fmt: skip
    return numeric_draft(
        variant=ask, bio=bio, coeff=Fraction(1), const=Fraction(value), value=Fraction(value),
        unit="parts", stem=stem, hints=hints, steps=steps,
        wrongs=[(n_, Fraction(v)) for n_, v in wrongs], difficulty=0.35 + 0.05 * cut,
        role="apply", prediction=pred, features=["ordered_path"],
    )  # fmt: skip


def solve_arc_a(bio: Mapping[str, Any]) -> dict[str, Any]:
    n = len(bio["parts"])
    cut = list(bio["parts"]).index(bio["damaged"]) + 1
    value = {"reached": cut, "blocked": n - cut, "passed_on": cut - 1}[bio["ask"]]
    return number_answer(Fraction(value), "parts")


def solve_arc_b(bio: Mapping[str, Any]) -> dict[str, Any]:
    received: list[str] = []
    passed: list[str] = []
    for part in bio["parts"]:  # walk the signal one part at a time
        received.append(part)
        if part == bio["damaged"]:
            break
        passed.append(part)
    blocked = [p for p in bio["parts"] if p not in received]
    value = {"reached": len(received), "blocked": len(blocked), "passed_on": len(passed)}[
        bio["ask"]
    ]
    return number_answer(Fraction(value), "parts")


CTRL_MODELS: dict[str, Model] = {
    m.id: m
    for m in (
        Model(
            "CTRL.REFLEX_ARC", "BIO.CTRL.REFLEX_ARC", CH,
            "Follow a signal along a printed pathway and count the parts it reaches",
            "path_position_closed_form", "signal_walk", "bio.path_closed_form", "bio.path_walk",
            {"q": tuple(CONTEXTS), "cut": ("2", "3", "4"), "ask": ASKS},
            _arc, solve_arc_a, solve_arc_b,
        ),
    )
}  # fmt: skip
