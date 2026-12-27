"""Review round 4, finding 2: plain correct sentences around a slot are kept.

A slot with a unit may be followed by any ordinary word; only a scale word, a digit, a sign or
another slot after it changes the value. `~` stays a sign (it also means "not"); `\u2248` is allowed
only as "approximately" before a slot.
"""

from __future__ import annotations

import pytest

from app.explain.answer_check import check_spec
from app.explain.answer_spec import AnswerSpec

OHM = (
    "A 12 V battery drives a 8 ohm resistor. Find the current.",
    [{"say": "Use the law.", "calc": "12 V / 8 ohm", "value_slot": "v1", "unit": "A"}],
)
SHIRT = (
    "A shirt costs Rs 800 and has a 25% discount. Find the sale price.",
    [
        {
            "say": "Take off.",
            "calc": "800 rupees * (1 - 25 / 100)",
            "value_slot": "v1",
            "unit": "rupees",
        }
    ],
)
TRIP = (
    "Sam walks 6 km in 2 h. Find the average speed.",
    [{"say": "Divide.", "calc": "6 km / 2 h", "value_slot": "v1", "unit": "km/h"}],
)
PASS = (
    "In a class of 40 students, 30 passed. What percent passed?",
    [{"say": "Divide.", "calc": "30 / 40 * 100", "value_slot": "v1", "unit": "%"}],
)
MACHINE = (
    "A machine does 30 J of work from 40 J of energy. Find the efficiency.",
    [{"say": "Divide.", "calc": "30 J / 40 J * 100", "value_slot": "v1", "unit": "%"}],
)
HINDI = (
    "एक कार 100 km 2 h में चलती है। चाल निकालो।",
    [{"say": "भाग दो।", "calc": "100 km / 2 h", "value_slot": "v1", "unit": "km/h"}],
)
AREA = (
    "A square has side 6 cm. Find its area.",
    [{"say": "Square it.", "calc": "6 cm * 6 cm", "value_slot": "v1", "unit": "cm^2"}],
)
CHEM = (
    "How many moles are in 36 g of water? Use M_H2O = 18 g/mol.",
    [{"say": "Divide.", "calc": "36 g / (2 * M_H + M_O)", "value_slot": "v1", "unit": "mol"}],
)
DICE = (
    "A bag has 3 red and 5 blue balls. Find the chance of red.",
    [{"say": "Divide.", "calc": "3 / (3 + 5)", "value_slot": "v1"}],
)
ALGEBRA = (
    "Solve 2x + 3 = 13.",
    [{"say": "Subtract and divide.", "calc": "(13 - 3) / 2", "value_slot": "v1"}],
)

GOOD = {
    "ohm": (
        OHM,
        [
            "{v1} flows through the resistor.",
            "The current is {v1} through the resistor.",
            "The current is {v1} by the law of Ohm.",
            "The current is {v1} using the formula.",
            "The current is {v1} here.",
            "The current is {v1} under these conditions.",
            "The current equals {v1} after you divide.",
            "It draws {v1} until the battery runs down.",
            "I \u2248 {v1}",
            "The current is \u2248 {v1}.",
        ],
    ),
    "money": (
        SHIRT,
        [
            "You pay {v1} after the discount.",
            "The shirt now costs {v1} instead of Rs 800.",
            "The sale price is {v1} once the 25% discount comes off.",
        ],
    ),
    "trip": (
        TRIP,
        ["Its average speed is {v1} over the trip.", "Its average speed is {v1} during the trip."],
    ),
    "machine": (MACHINE, ["The machine is {v1} efficient."]),
    "percent": (PASS, ["{v1} passed."]),
    "hindi": (
        HINDI,
        [
            "चाल {v1} निकलती है।",
            "चाल {v1} आती है।",
            "चाल {v1} हुई।",
            "भाग देने पर {v1} मिलता है।",
        ],
    ),
    # 40 more plain sentences
    "area": (
        AREA,
        [
            "The area is {v1} in total.",
            "The square covers {v1} of the page.",
            "You get {v1} when you multiply the sides.",
            "The floor needs {v1} of tiles.",
            "Its area works out to {v1} for this side.",
            "The tile covers {v1} of the floor.",
            "Painting it would take {v1} of paint cover.",
            "The result is {v1}, so the square is small.",
        ],
    ),
    "trip2": (
        TRIP,
        [
            "Sam moves at {v1} on the whole walk.",
            "The speed is {v1}, which is a steady pace.",
            "Sam keeps {v1} until the end.",
            "He covers the distance at {v1} from start to finish.",
            "At {v1} the walk feels easy.",
        ],
    ),
    "ohm2": (
        OHM,
        [
            "The battery pushes {v1} round the loop.",
            "The wire carries {v1} when the switch is closed.",
            "So the resistor passes {v1} in steady use.",
            "You find {v1} when you apply the law.",
            "Use Ohm's law to see that it is {v1}.",
        ],
    ),
    "money2": (
        SHIRT,
        [
            "The final price is {v1} at the till.",
            "A shopper pays {v1} for it.",
            "The tag shows Rs 800 but you pay {v1}.",
            "The discount leaves {v1} to pay.",
        ],
    ),
    "chem": (
        CHEM,
        [
            "The sample holds {v1} of water.",
            "The amount is {v1} for this mass.",
            "You get {v1} when you divide by the molar mass.",
            "There is {v1} of molecules in the glass.",
            "The glass holds {v1} when it is full.",
            "The chemist records {v1} in the notebook.",
            "Water of this mass is {v1} exactly.",
        ],
    ),
    "dice": (
        DICE,
        [
            "The chance is {v1} for a red ball.",
            "Red comes up with probability {v1} on each draw.",
            "A red ball is drawn with chance {v1} on a fair draw.",
            "So the chance of red is {v1}.",
        ],
    ),
    "algebra": (
        ALGEBRA,
        [
            "So x is {v1}.",
            "The solution is x = {v1}.",
            "That gives {v1} for x.",
            "You find x equal to {v1} after both steps.",
        ],
    ),
    "percent2": (
        PASS,
        [
            "The pass rate is {v1} of the class.",
            "{v1} of the class passed the test.",
            "About {v1} cleared the test.",
        ],
    ),
}


def _kept(setup: tuple[str, list[dict[str, str]]], sentence: str) -> bool:
    question, steps = setup
    spec = AnswerSpec.model_validate({"nudge": "What first?", "answer": sentence, "steps": steps})
    checked = check_spec(spec, question)
    return bool(checked and checked.answer)


CASES = [(name, s) for name, (setup, sents) in GOOD.items() for s in sents]


@pytest.mark.parametrize(("name", "sentence"), CASES)
def test_a_plain_good_sentence_is_kept(name: str, sentence: str) -> None:
    assert _kept(GOOD[name][0], sentence), sentence


# "each" and "every" after a value make it a rate or a share: dropped on purpose
RATE_WORDS = [
    ("ohm", "The resistor passes {v1} each time."),
    ("dice", "A red ball is drawn with chance {v1} every time."),
]


@pytest.mark.parametrize(("name", "sentence"), RATE_WORDS)
def test_each_and_every_after_a_value_stay_refused(name: str, sentence: str) -> None:
    setup = {"ohm": OHM, "dice": DICE}[name]
    assert not _kept(setup, sentence)


BAD = [
    ("trip", "Its speed is {v1} over 12."),
    ("trip", "Its speed is {v1} over twelve."),
    ("trip", "Its speed is {v1} over a hundred."),
    ("trip", "Its speed is {v1} over {v1}."),
    ("ohm", "The current is {v1} and a half."),
    ("ohm", "The current is {v1} but negative."),
    ("ohm", "The current is {v1} squared."),
    ("ohm", "The current is {v1} times 6."),
    ("ohm", "The current is {v1} by 12."),
    ("ohm", "The current is {v1} into 12."),
    ("ohm", "The current is ~{v1}."),
    ("ohm", "The current is - \u2248 {v1}."),
    ("ohm", "The current is -\u2248 {v1}."),
    ("ohm", "The current is {v1} doubled."),
    ("ohm", "The current is {v1} lakh."),
    ("ohm", "The current is {v1}, and a half."),
    ("ohm", "The current is {v1} x 3."),
    ("ohm", "The current is {v1} 5."),
    ("ohm", "The current is {v1}{v1}."),
    ("ohm", "The current is twice {v1}."),
]


@pytest.mark.parametrize(("name", "sentence"), BAD)
def test_a_sentence_that_changes_the_value_is_still_refused(name: str, sentence: str) -> None:
    setup = {"trip": TRIP, "ohm": OHM}[name]
    assert not _kept(setup, sentence), sentence
