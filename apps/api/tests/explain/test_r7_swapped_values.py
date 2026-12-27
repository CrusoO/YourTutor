"""Review round 4, finding 3 (and 9): swapped values never pass the second solve.

When the answer line names each value (x = 4 and y = 6; the larger is 12; Asha gets 40) the second
solve's values must pair with those names, else nothing is shown. The set rule is only for a line
that gives its values no names (roots, "x = 2 or x = 3").
"""

from __future__ import annotations

import pytest

from app.explain.answer_second import SecondValue, agrees
from tests.explain.test_r7_index_laws import build


def vals(*pairs: tuple[float, str]) -> list[SecondValue]:
    return [SecondValue(value=v, unit="", label=label) for v, label in pairs]


XY_Q = "Solve x + y = 10 and x - y = 2. Find x and y."  # x = 6, y = 4
ASHA_Q = "Asha and Ravi share 100 rupees and Asha gets 20 more than Ravi. Find each share."
BOX_Q = "A box has a perimeter of 26 cm and its length is 3 cm more than its breadth. Find them."
RING_Q = "A ring has a width of 3 cm and an outer radius of 8 cm. Find its inner and outer radius."
PAIR_Q = "Two numbers add to 20 and differ by 4. Find the larger and the smaller."

# (question, wrong line, values shown in it, right line, values shown in it, second solve's values)
CASES = {
    "xy": (XY_Q, "x = 4 and y = 6", ["4", "6"], "x = 6 and y = 4", ["6", "4"], (6, 4)),
    "asha": (
        ASHA_Q,
        "Asha gets 40 and Ravi gets 60.",
        ["40", "60"],
        "Asha gets 60 and Ravi gets 40.",
        ["60", "40"],
        (60, 40),
    ),
    "box": (
        BOX_Q,
        "The length is 5 and the breadth is 8.",
        ["5", "8"],
        "The length is 8 and the breadth is 5.",
        ["8", "5"],
        (8, 5),
    ),
    "ring": (
        RING_Q,
        "The inner radius is 8 and the outer radius is 5.",
        ["8", "5"],
        "The inner radius is 5 and the outer radius is 8.",
        ["5", "8"],
        (5, 8),
    ),
    "pair": (
        PAIR_Q,
        "The larger is 8 and the smaller is 12.",
        ["8", "12"],
        "The larger is 12 and the smaller is 8.",
        ["12", "8"],
        (12, 8),
    ),
}
# what the second solve may call its values: nothing, invented words, or the question's names
LABELS = {
    "xy": [("", ""), ("value of x", "value of y"), ("first", "second"), ("x", "y"), ("X", "Y")],
    "asha": [("", ""), ("share one", "share two"), ("first", "second"), ("asha", "ravi")],
    "box": [("", ""), ("one side", "other side"), ("length", "breadth")],
    "ring": [("", ""), ("small", "large"), ("inner", "outer")],
    "pair": [("", ""), ("bigger one", "other"), ("larger", "smaller")],
}
NAMED = {"xy": ("x", "y"), "asha": ("asha", "ravi"), "box": ("length", "breadth"),
         "ring": ("inner", "outer"), "pair": ("larger", "smaller")}  # fmt: skip


def _solved(case: str, labels: tuple[str, str], order: str) -> list[SecondValue]:
    first, second = CASES[case][5]
    rows = [(first, labels[0]), (second, labels[1])]
    if order == "ascending":
        rows.sort(key=lambda r: r[0])
    return vals(*rows)


@pytest.mark.parametrize("order", ["question", "ascending"])
@pytest.mark.parametrize("case", list(CASES))
def test_a_swapped_answer_is_never_agreed_whatever_the_labels(case: str, order: str) -> None:
    question, wrong, wrong_shown, *_ = CASES[case]
    for labels in LABELS[case]:
        solved = _solved(case, labels, order)
        assert not agrees(wrong_shown, solved, answer=wrong, question=question), (labels, order)


@pytest.mark.parametrize("case", list(CASES))
def test_the_right_pairing_is_agreed_when_the_second_solve_names_the_values(case: str) -> None:
    question, _, _, right, right_shown, _ = CASES[case]
    for order in ("question", "ascending"):
        solved = _solved(case, NAMED[case], order)
        assert agrees(right_shown, solved, answer=right, question=question), order


@pytest.mark.parametrize("case", list(CASES))
def test_the_right_pairing_is_agreed_without_labels_when_the_order_is_the_questions(
    case: str,
) -> None:
    question, _, _, right, right_shown, _ = CASES[case]
    first, second = CASES[case][5]
    if first < second:  # the question's order is also the smallest-first default: no proof
        return
    solved = vals((first, ""), (second, ""))
    assert agrees(right_shown, solved, answer=right, question=question)


def test_a_right_answer_with_no_labels_and_an_ascending_list_is_held_back() -> None:
    # documented limit: an ascending list may be the default or the question's order
    solved = vals((4, ""), (6, ""))
    assert not agrees(
        ["4", "6"], solved, answer="x = 4 and y = 6", question="Find x and y: x + y = 10, y - x = 2"
    )


@pytest.mark.parametrize("order", [[3, 2], [2, 3]])
@pytest.mark.parametrize(
    "answer",
    ["x = 2 or x = 3.", "The roots are 2 and 3.", "The roots of the equation are 2 and 3."],
)
def test_roots_are_a_set_when_the_line_names_no_value(order: list[int], answer: str) -> None:
    for labels in (("", ""), ("first", "second"), ("second", "first")):
        solved = vals((order[0], labels[0]), (order[1], labels[1]))
        assert agrees(["2", "3"], solved, answer=answer, question="Solve x^2 - 5x + 6 = 0")


def test_a_list_in_either_order_passes_when_the_line_has_no_names() -> None:
    solved = vals((8, ""), (12, ""))
    assert agrees(["12", "8"], solved, answer="We get 12 and 8.", question="Find two numbers.")


@pytest.mark.parametrize(
    "question",
    [
        "A ball reaches a maximum height. Find the height and the time.",
        "Find the speed after the first hour and the distance.",
        "Find the final speed and the time.",
        "Solve x^2 - 5x + 6 = 0 and give the minimum value of the roots.",
    ],
)
def test_one_incidental_order_word_does_not_force_a_position_check(question: str) -> None:
    solved = vals((8, ""), (12, ""))
    assert agrees(["12", "8"], solved, answer="We get 12 and 8.", question=question)


@pytest.mark.parametrize(
    "question",
    ["Find the first and second terms", "Find the maximum and the minimum", "Find the larger"],
)
def test_order_words_that_qualify_the_requested_values_still_force_it(question: str) -> None:
    solved = vals((3, ""), (2, ""))
    assert not agrees(["2", "3"], solved, answer="We get 2 and 3.", question=question)
    assert agrees(["3", "2"], solved, answer="We get 3 and 2.", question=question)


# end to end through build_answer: the slots are filled by our code, the second solve is a fake
STEPS = (
    ("Add.", "(10 + 2) / 2", "v1", ""),
    ("Subtract.", "(10 - 2) / 2", "v2", ""),
)


@pytest.mark.parametrize("labels", [("", ""), ("value of x", "value of y"), ("first", "second")])
@pytest.mark.parametrize("order", ["question", "ascending"])
def test_swapped_x_and_y_is_not_shown_end_to_end(labels: tuple[str, str], order: str) -> None:
    rows = [(6.0, labels[0]), (4.0, labels[1])]  # the truth: x = 6, y = 4
    if order == "ascending":
        rows.sort()
    values = tuple((v, "", label) for v, label in rows)
    shown = build(XY_Q, "x = {v2} and y = {v1}.", STEPS, values)
    assert not shown.get("answer")
    assert shown.get("numbers_unchecked") is True


def test_right_x_and_y_is_shown_end_to_end_when_the_second_solve_names_them() -> None:
    shown = build(XY_Q, "x = {v1} and y = {v2}.", STEPS, ((6, "", "x"), (4, "", "y")))
    assert shown["answer"] == "x = 6 and y = 4."
