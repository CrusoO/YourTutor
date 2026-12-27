"""Review round 3, finding 1: the words and signs around a slot are an allow-list.

A slot may sit only where nothing around it can change the number it shows. Every sentence that
holds a slot (answer line, step, follow-up, check question) goes through the same test.
"""

from __future__ import annotations

from typing import Any

import pytest

from app.explain.answer_check import check_spec
from app.explain.answer_spec import AnswerSpec

LENS = "An object is 20 cm from a lens of focal length 12 cm. Find the image distance."
LENS_STEP = {
    "say": "Use the lens formula.",
    "calc": "1 / (1 / 12 cm - 1 / 20 cm)",
    "value_slot": "v1",
    "unit": "cm",
}
BOX = "A box has 6 rows of 4 pens. How many pens?"
BOX_STEP = {"say": "Multiply.", "calc": "6 * 4", "value_slot": "v1", "unit": None}
RECT = "A rectangle is 6 cm by 4 cm. Find its area and perimeter."
RECT_STEPS = [
    {"say": "Area.", "calc": "6 cm * 4 cm", "value_slot": "v1", "unit": "cm^2"},
    {"say": "Perimeter.", "calc": "2 * (6 cm + 4 cm)", "value_slot": "v2", "unit": "cm"},
]
COIN = "A coin was tossed 200 times and heads came up 112 times. Probability of heads?"
COIN_STEP = {"say": "Divide.", "calc": "112 / 200 * 100", "value_slot": "v1", "unit": ""}


def _spec(answer: str, steps: list[dict[str, Any]], **over: Any) -> AnswerSpec:
    base: dict[str, Any] = {"nudge": "What do you know?", "answer": answer, "steps": steps}
    return AnswerSpec.model_validate(base | over)


def _shown(question: str, steps: list[dict[str, Any]], answer: str) -> bool:
    checked = check_spec(_spec(answer, steps), question)
    return checked is not None and bool(checked.answer) and not checked.numbers_unchecked


def _lens(a: str) -> bool:
    return _shown(LENS, [LENS_STEP], a)


GOOD_LENS = [
    "The image distance is {v1}.",
    "v = {v1}.",
    "v = {v1} cm.",
    "So v = {v1}, which is on the other side.",
    "The image forms ({v1}) from the lens.",
    'The answer is "{v1}".',
    "Answer: {v1}",
    "Answer - {v1}",
    "The answer \u2013 {v1} from the lens \u2013 is real.",
    "The image is {v1} away from the lens.",
    "The image is {v1} from the lens, on the far side.",
    "The image is {v1} from the lens (real and inverted).",
    "It is {v1} because the lens formula says so.",
    "The distance is {v1}, and the image is real.",
    "The distance is {v1}; the image is real.",
    "Distance (in cm): {v1}",
    "When u is 20 cm, v = {v1}.",
    "(a) v = {v1}",
    "$v = {v1}$",
    "**{v1}** is the image distance.",
    "The image distance is **{v1}**.",
    "Image distance = {v1}.",
    "v={v1}",
    "प्रतिबिंब की दूरी {v1} है।",
    "दूरी = {v1}।",
    "इसलिए v = {v1} और प्रतिबिंब वास्तविक है।",
    "उत्तर: {v1}",
    "प्रतिबिंब लेंस से {v1} की दूरी पर बनता है।",
]
GOOD_BOX = [
    "There are {v1} pens in the box.",
    "So the box holds {v1} pens.",
    "Total = {v1}.",
    "6 \u00d7 4 = {v1}.",
    "6 rows of 4 pens is {v1} pens.",
    "You multiply 6 times 4 to get {v1}.",
    "The product of 6 and 4 is {v1}.",
    "n = {v1}.",
    "There are {v1} pens (6 \u00d7 4).",
    "The total is {v1}; each row has 4 pens.",
    "बॉक्स में {v1} पेन हैं।",
    "The pen count is {v1} and each row has 4 pens.",
    "The number of times to count is {v1}.",
]
GOOD_RECT = [
    "The area is {v1} and the perimeter is {v2}.",
    "A = {v1} or P = {v2}.",
    "The area is {v1}, the perimeter is {v2}.",
    "Area: {v1}; perimeter: {v2}.",
    "The area is {v1} but the perimeter is {v2}.",
    "(area {v1}, perimeter {v2})",
    "The ratio of area to perimeter is {v1} to {v2}.",
    "क्षेत्रफल {v1} है और परिमाप {v2} है।",
]
GOOD_PERCENT = [
    "As a percentage, it is {v1}%.",
    "The chance of heads is {v1}.",
    "Heads came up in {v1} of the tosses.",
]


@pytest.mark.parametrize("answer", GOOD_LENS)
def test_plain_good_sentences_pass_with_a_unit(answer: str) -> None:
    assert _lens(answer), answer


@pytest.mark.parametrize("answer", GOOD_BOX)
def test_plain_good_sentences_pass_without_a_unit(answer: str) -> None:
    assert _shown(BOX, [BOX_STEP], answer), answer


@pytest.mark.parametrize("answer", GOOD_RECT)
def test_plain_good_sentences_pass_with_two_slots(answer: str) -> None:
    assert _shown(RECT, RECT_STEPS, answer), answer


@pytest.mark.parametrize("answer", GOOD_PERCENT)
def test_plain_good_sentences_pass_with_a_percent_slot(answer: str) -> None:
    assert _shown(COIN, [COIN_STEP], answer), answer


def test_the_table_of_good_sentences_is_big_enough() -> None:
    assert len(GOOD_LENS + GOOD_BOX + GOOD_RECT + GOOD_PERCENT) >= 40


BAD = [
    "v = - {v1}.",
    "v = \u2013{v1}.",
    "v = \u2212 {v1}.",
    "v = \u2014 {v1}.",
    "It is \u2010{v1}.",
    "It is \ufe63{v1}.",
    "It is \uff0d{v1}.",
    "It is -({v1}).",
    "It is minus ({v1}).",
    "It is *minus* {v1}.",
    "It is **-**{v1}.",
    "It is one over {v1}.",
    "It is 1 / {v1}.",
    "It is \u221a {v1}.",
    "It is \u221a({v1}).",
    "It is ln({v1}).",
    "It is log {v1}.",
    "It is sqrt({v1}).",
    "It is 20,{v1}.",
    "It is 6 {v1}.",
    "It is 20\u200b{v1}.",
    "It is {v1}\u200b0.",
    "It is ({v1}) squared.",
    "It is ({v1})^2.",
    "It is {v1}-squared.",
    "It is {v1}, squared.",
    "It is {v1} halved.",
    "It is {v1} doubled.",
    "It is {v1} \u00d7 20.",
    "It is {v1} x 10.",
    "It is {v1} * 20.",
    "It is {v1} \u00f7 6.",
    "It is {v1} over 12.",
    "It is {v1} multiplied by 20.",
    "It is {v1} divided by 20.",
    "It is {v1} + 20 cm.",
    "It is {v1} - 12 cm.",
    "It is 20 cm + {v1}.",
    "It is 20 cm minus {v1}.",
    "It is {v1} plus 20 cm.",
    "It is {v1} to the power 20.",
    "It is {v1} raised to 20.",
    "It is {v1} factorial.",
    "It is {v1} lac.",
    "It is {v1} lakhs.",
    "It is {v1} crore.",
    "It is {v1} million.",
    "It is {v1} thousand.",
    "It is {v1} {v1}.",
    "It is {v1}:{v1}.",
    "It is {v1}/{v1}.",
    "It is 6 \u00d7 {v1}.",
    "It is 6/{v1}.",
    "It is twice {v1}.",
    "It is half of {v1}.",
    "It is half as much as {v1}.",
    "It is the square of {v1}.",
    "It is +{v1}.",
    "It is \u00b1{v1}.",
    "It is ~{v1}.",
    "It is |{v1}| below zero.",
    "It is {v1}%.",
    "It is {v1}.5.",
    "It is {v1},000.",
    "It is {v1}\u00b2.",
    "दूरी ऋणात्मक {v1} है।",
    "दूरी माइनस {v1} है।",
    "दूरी ऋण {v1} है।",
    "दूरी {v1} लाख है।",
    "दूरी {v1} करोड़ है।",
    "दूरी {v1} का आधा है।",
    "दूरी {v1} का दोगुना है।",
    "दूरी {v1} गुना है।",
    "It is minus {v1} lakh.",
    "It is aadha {v1}.",
]


@pytest.mark.parametrize("answer", BAD)
def test_a_slot_in_a_bad_place_drops_the_answer_line(answer: str) -> None:
    checked = check_spec(_spec(answer, [LENS_STEP]), LENS)
    assert checked is not None
    assert checked.answer == "" and checked.numbers_unchecked, answer


BAD_BOX = [
    "It is {v1} per cent.",
    "It is {v1} times 6.",
    "It is {v1} to the power of 6.",
    "It is {v1} score.",
    "It is {v1} gross.",
    "It is {v1} dozen.",
    "It is {v1} mn.",
    "It is {v1} \u00b7 6.",
    "It is 6 plus {v1}.",
    "It is six times {v1}.",
    "It is {v1} by 6.",
]


@pytest.mark.parametrize("answer", BAD_BOX)
def test_a_slot_without_a_unit_is_held_to_the_same_rule(answer: str) -> None:
    checked = check_spec(_spec(answer, [BOX_STEP]), BOX)
    assert checked is not None
    assert checked.answer == "" and checked.numbers_unchecked, answer


@pytest.mark.parametrize("sentence", ["It is -({v1}).", "It is {v1} \u00d7 20.", "v = \u2013{v1}."])
@pytest.mark.parametrize("where", ["step", "follow_up", "check_question"])
def test_the_other_sentences_use_the_same_allow_list(sentence: str, where: str) -> None:
    extra: dict[str, Any] = {}
    steps = [LENS_STEP]
    if where == "step":
        steps = [LENS_STEP, {"say": sentence}]
    elif where == "follow_up":
        extra = {"follow_ups": [sentence, "Why does v come out like this?"]}
    else:
        extra = {"check_question": sentence}
    checked = check_spec(_spec("The image distance is {v1}.", steps, **extra), LENS)
    assert checked is not None and checked.answer == "The image distance is 30 cm."
    left = [
        *(s.say for s in checked.steps[1:]),
        *(f for f in checked.follow_ups if f != "Why does v come out like this?"),
        checked.check_question or "",
    ]
    assert [t for t in left if t] == []
