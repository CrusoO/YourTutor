"""Review round 3, findings 2 and 5: the second solve compares by label, else as a set."""

from __future__ import annotations

import json
from typing import Any

import pytest

from app.explain import answer_second
from app.explain.answer_second import SecondValue, agrees, parse_second

PAIR_Q = "Two numbers add to 20 and differ by 4. Find the larger and the smaller."
ANSWER = "The smaller is 12 and the larger is 8."  # wrong way round
RIGHT = "The smaller is 8 and the larger is 12."


def _vals(*pairs: tuple[float, str]) -> list[SecondValue]:
    return [SecondValue(value=v, unit="", label=label) for v, label in pairs]


def test_a_label_pairs_a_value_with_the_word_beside_it() -> None:
    solved = _vals((12, "larger"), (8, "smaller"))
    assert not agrees(["12", "8"], solved, answer=ANSWER, question=PAIR_Q)
    assert agrees(["8", "12"], solved, answer=RIGHT, question=PAIR_Q)


def test_the_labels_beat_the_position_when_the_second_solve_lists_the_other_way() -> None:
    solved = _vals((8, "smaller"), (12, "larger"))  # smallest first
    assert agrees(["8", "12"], solved, answer=RIGHT, question=PAIR_Q)
    assert not agrees(["12", "8"], solved, answer=ANSWER, question=PAIR_Q)


def test_a_label_written_after_the_value_is_found() -> None:
    solved = _vals((12, "larger"), (8, "smaller"))
    assert agrees(
        ["12", "8"], solved, answer="12 is the larger, 8 is the smaller.", question=PAIR_Q
    )
    assert not agrees(
        ["8", "12"], solved, answer="8 is the larger, 12 is the smaller.", question=PAIR_Q
    )


def test_without_labels_an_ordered_question_still_checks_the_position() -> None:
    solved = _vals((12, ""), (8, ""))
    assert agrees(["12", "8"], solved, answer=RIGHT, question=PAIR_Q)
    assert not agrees(["8", "12"], solved, answer=RIGHT, question=PAIR_Q)


def test_a_label_the_answer_line_does_not_use_falls_back_to_the_position_rule() -> None:
    solved = _vals((12, "bigger one"), (8, "other"))
    assert agrees(["12", "8"], solved, answer="We get 12 and 8.", question=PAIR_Q)
    assert not agrees(["8", "12"], solved, answer="We get 8 and 12.", question=PAIR_Q)


@pytest.mark.parametrize("order", [[3, 2], [2, 3]])
def test_roots_in_either_order_agree_when_the_question_names_no_order(order: list[int]) -> None:
    question = "Solve x^2 - 5x + 6 = 0"
    solved = _vals(*[(v, "") for v in order])
    assert agrees(["2", "3"], solved, answer="x = 2 or x = 3.", question=question)
    assert agrees(["3", "2"], solved, answer="x = 3 or x = 2.", question=question)


def test_a_set_still_needs_the_same_values() -> None:
    solved = _vals((3, ""), (4, ""))
    assert not agrees(["2", "3"], solved, answer="x = 2 or x = 3.", question="Solve x^2 = 5x - 6")


@pytest.mark.parametrize(
    "question",
    [
        "Find the larger root",
        "Which is the older sister's age and the younger's?",
        "Find the first and second terms",
        "Find the maximum and the minimum",
        "Which is greater, and which is less?",
    ],
)
def test_ordering_words_in_the_question_turn_the_set_rule_off(question: str) -> None:
    solved = _vals((3, ""), (2, ""))
    assert not agrees(["2", "3"], solved, answer="We get 2 and 3.", question=question)
    assert agrees(["3", "2"], solved, answer="We get 3 and 2.", question=question)


def test_the_label_is_in_the_schema_and_the_prompt_is_version_two() -> None:
    item = answer_second.SECOND_SCHEMA["properties"]["values"]["items"]
    assert "label" in item["properties"] and "label" in item["required"]
    assert answer_second.PROMPT_VERSION == "answer_check/v2"
    assert answer_second.PROMPT_FILE.name == "answer_check.v2.md"
    text = answer_second.PROMPT_FILE.read_text(encoding="utf-8")
    assert "smallest to largest" in text and "label" in text


def test_the_label_is_bounded_and_optional() -> None:
    solved = parse_second(json.dumps({"values": [{"value": 1, "unit": ""}], "can_solve": True}))
    assert solved is not None and solved.values[0].label == ""
    too_long = {"values": [{"value": 1, "unit": "", "label": "x" * 200}], "can_solve": True}
    assert parse_second(json.dumps(too_long)) is None


def test_the_dev_fake_returns_labels() -> None:
    from app.llm.dev_fake import canned_second

    values: list[dict[str, Any]] = canned_second("two resistors of 4 ohm and 6 ohm")["values"]
    assert values and all(v["label"] for v in values)


def test_the_first_prompt_asks_for_ascending_order_and_names() -> None:
    from app.explain import service_answer

    text = service_answer.PROMPT_FILE.read_text(encoding="utf-8")
    assert "smallest to largest" in text
    assert service_answer.PROMPT_VERSION == "answer/v3"


@pytest.mark.parametrize("text", ["[" * 5000, '{"values": ' + "[" * 5000, "{" * 5000])
def test_a_deeply_nested_reply_is_unreadable_not_a_crash(text: str) -> None:
    assert parse_second(text) is None
