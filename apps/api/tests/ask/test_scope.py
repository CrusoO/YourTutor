"""When no approved passage answers a question, Ask says why truthfully (apps/api/app/ask/scope.py)."""

from __future__ import annotations

import pytest

from app.ask.scope import Scope, is_help_seeking, scope_of


@pytest.mark.parametrize(
    ("grade", "question", "chapter"),
    [
        (10, "what is a polynomial", "Polynomials"),
        (10, "how to solve quadratic equations by formula", "Quadratic equations"),
        (10, "how do magnets work", "Magnetic effects of electric current"),
        (10, "polynomial kya hota hai", "Polynomials"),
        (12, "what is a derivative", "Applications of derivatives"),
    ],
)
def test_a_chapter_title_word_names_the_chapter(grade: int, question: str, chapter: str) -> None:
    scope = scope_of("cbse", grade, question)
    assert scope.kind == "in_syllabus" and scope.chapter.startswith(chapter[:12])


@pytest.mark.parametrize(
    "question",
    [
        "who won the world cup in 2011",
        "write my history essay on the french revolution",
        "best pizza near me",
        "tell me a joke",
        "what is the capital of france",
        "what is a photograph",
    ],
)
def test_nothing_in_the_class_matches_everyday_questions(question: str) -> None:
    assert scope_of("cbse", 10, question).kind == "off_syllabus"


@pytest.mark.parametrize("question", ["how does the heart work", "what is ohm's law"])
def test_a_weak_match_names_no_chapter(question: str) -> None:
    scope = scope_of("cbse", 10, question)
    assert scope.kind == "maybe" and scope.chapter == ""


def test_it_never_claims_off_syllabus_when_it_cannot_tell() -> None:
    assert scope_of("bhutan", 9, "what is a polynomial") == Scope(
        "unknown"
    )  # no map for this board
    assert scope_of("cbse", 10, "मुझे समझ नहीं आया").kind == "unknown"  # nothing readable to match
    assert scope_of("cbse", 7, "what is a polynomial").kind == "unknown"  # no map for this class


@pytest.mark.parametrize(
    "text",
    [
        "i dont get it",
        "I don't understand",
        "explain simpler",
        "im stuck",
        "help me",
        "samajh nahi aaya",
        "मुझे समझ नहीं आया",
    ],
)
def test_help_phrases_are_recognised(text: str) -> None:
    assert is_help_seeking(text)


@pytest.mark.parametrize(
    "text",
    [
        "what is a polynomial",
        "stuck on question 3",  # a number: a real question about a real item
        "i am stuck because the whole chapter about the light and the way it bends makes no sense at all to me",
        "",
    ],
)
def test_real_questions_are_not_help_phrases(text: str) -> None:
    assert not is_help_seeking(text)


def test_the_device_table_carries_every_word_the_server_matches_on() -> None:
    from app.ask.scope import scope_table

    t = scope_table("cbse", 10)
    assert t["words"] and "polyno" in t["words"] and t["spread"] >= 1
    assert scope_table("bhutan", 9)["words"] == {}


@pytest.mark.parametrize(
    "text",
    [
        "i am stuck, x^2 - 5x + 6 = 0, what do i do first",  # an equation the tutor may not parse is still the learner's problem
        "solve 3x + 2 = 11",
        "i am so scared i will fail the board exam",  # a feeling is never "not in your books"
        "mujhe exam se bahut darr lagta hai",
    ],
)
def test_a_problem_or_a_feeling_is_never_called_off_syllabus(text: str) -> None:
    assert scope_of("cbse", 10, text).kind == "unknown"
