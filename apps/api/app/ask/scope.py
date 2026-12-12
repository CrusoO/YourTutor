"""Is a question the book could not answer still part of the student's syllabus?

A deterministic check, with no model: it matches the words of a question against the chapter and topic titles of the
student's class (`content/syllabus/cbse/<class>/<subject>.yaml`). It only decides how Ask should answer when no approved
passage was found, so a student is told the truth:

  in_syllabus   a chapter title of their class names it, but no reviewed answer exists yet (a content gap for reviewers)
  maybe         only topic or outcome wording matches, so no chapter is named (it may be a content gap)
  off_syllabus  nothing in their class matches: the reply says it could not be matched, not that it is outside the syllabus
  unknown       no syllabus for this board or class, or nothing readable to match (never guess "off syllabus")

Also here: `is_help_seeking`, for "i dont get it" style messages, which are not questions about content and must not be
logged as content gaps.
"""

from __future__ import annotations

import re
from dataclasses import dataclass
from functools import cache
from pathlib import Path

import yaml

from app.authoring.syllabus import SyllabusMap, map_path
from app.registries.paths import content_root

SUBJECTS = ("maths", "physics", "chemistry", "biology", "science")
MAX_CHAPTER_SPREAD = (
    4  # a word in more chapters than this is too common to say what a question is about
)
MIN_WORD = 3

# Words that appear in titles but say nothing about the topic.
GENERIC = frozenset(
    """
    about above after again also another because before being below between both could does doing down during each
    every first from give given have having here into just like make many more most much must need next only other over
    same should show some such than that their them then there these they this those through under until upon using very
    what when where which while whom will with without would your word words world real life number numbers value values
    find finding problem problems type types basic general simple write apply applications application relation
    relations properties property introduction chapter exercise question questions answer answers explain define
    describe long short good best case cases form forms term terms study name names part parts system systems
    the and are was who how why can you for our out any all its one two get got let say see use way new own off did yes may
    has had him her his she not but nor yet per via too now off let put set run ran
    """.split()
)

HELP_PHRASES = (
    "i dont get it",
    "i don't get it",
    "dont get it",
    "don't get it",
    "i dont understand",
    "i don't understand",
    "i do not understand",
    "dont understand",
    "don't understand",
    "not understand",
    "i am confused",
    "i'm confused",
    "im confused",
    "confused",
    "i am stuck",
    "i'm stuck",
    "im stuck",
    "stuck",
    "explain simpler",
    "explain it simpler",
    "explain again",
    "explain it again",
    "say it again",
    "too hard",
    "too difficult",
    "help me",
    "help",
    "i need help",
    "no idea",
    "i have no idea",
    "how do i solve this",
    "how to solve this",
    "how do i do this",
    "what do i do",
    "samajh nahi",
    "samajh nahi aaya",
    "samajh nahi aa raha",
    "samajh nahi aata",
    "समझ नहीं आया",
    "समझ नहीं आ रहा",
    "मदद",
)

# Text that looks like a maths problem, or says how the learner feels, is never called "off syllabus": a scared
# student or a student with an equation the tutor cannot parse must not be told it is not in their books.
MATHY = re.compile(r"[=^]|\d\s*[a-z]\b|\b[a-z]\s*\d|\d\s*[-+*/]\s*\d", re.IGNORECASE)
FEELING = (
    "scared",
    "afraid",
    "fear",
    "anxious",
    "anxiety",
    "worried",
    "worry",
    "stress",
    "stressed",
    "tension",
    "nervous",
    "panic",
    "cry",
    "crying",
    "sad",
    "hopeless",
    "fail",
    "failing",
    "darr",
    "dar",
    "ghabra",
    "pareshan",
    "tired",
    "alone",
)

_WORD = re.compile(r"[\w']+", re.UNICODE)


@dataclass(frozen=True)
class Scope:
    kind: str  # in_syllabus | maybe | off_syllabus | unknown
    chapter: str = ""
    subject: str = ""


def _words(text: str) -> list[str]:
    return [re.sub(r"('s|’s)$", "", w.lower()) for w in _WORD.findall(text)]


def is_help_seeking(text: str) -> bool:
    """A short message that says the student is lost, not what they are lost on. No digits, ten words at most."""
    if re.search(r"\d", text):
        return False
    words = _words(text)
    if not words or len(words) > 10:
        return False
    for phrase in HELP_PHRASES:
        p = _words(phrase)
        if p and any(words[i : i + len(p)] == p for i in range(len(words) - len(p) + 1)):
            return True
    return False


def _stem(word: str) -> str:
    for suffix in ("ies", "es", "s"):
        if word.endswith(suffix) and len(word) - len(suffix) >= MIN_WORD:
            return word[: -len(suffix)] + ("y" if suffix == "ies" else "")
    return word


def _keywords(text: str) -> set[str]:
    out: set[str] = set()
    for w in _words(text):
        if not w.isascii() or "'" in w or len(w) < MIN_WORD or w in GENERIC:
            continue
        stem = _stem(w)
        if stem not in GENERIC:
            out.add(
                stem[:6] if len(stem) >= 7 else stem
            )  # magnet / magnetic, derivative / derivatives meet at one key
    return out


@cache
def _index(grade: int, root: str) -> tuple[dict[str, set[tuple[str, str, bool]]], int]:
    """word -> {(subject, chapter title, in the chapter title itself)} for one class, and how many maps were read."""
    index: dict[str, set[tuple[str, str, bool]]] = {}
    maps = 0
    for subject in SUBJECTS:
        path = map_path(Path(root), grade, subject)
        if not path.is_file():
            continue
        try:
            smap = SyllabusMap.model_validate(yaml.safe_load(path.read_text(encoding="utf-8")))
        except Exception:  # a bad map must never break Ask: treat the class as unknown
            continue
        maps += 1
        for chapter in smap.chapters:
            in_title = _keywords(chapter.title)
            weak = set().union(
                *(_keywords(t.title) | _keywords(" ".join(t.outcomes)) for t in chapter.topics)
            )
            for word in weak | in_title:
                index.setdefault(word, set()).add((subject, chapter.title, word in in_title))
    return index, maps


def scope_of(curriculum_id: str, grade: int, text: str, root: Path | None = None) -> Scope:
    if curriculum_id != "cbse":
        return Scope("unknown")
    index, maps = _index(grade, str(root or content_root()))
    if not maps:
        return Scope("unknown")
    if MATHY.search(text) or set(_words(text)) & set(FEELING):
        return Scope("unknown")
    words = _keywords(text)
    if not words:
        return Scope(
            "unknown"
        )  # nothing readable (for example Devanagari only): do not say it is off syllabus
    votes: dict[tuple[str, str], int] = {}
    strong: dict[tuple[str, str], int] = {}
    for word in words:
        homes = index.get(word, set())
        # A word in a chapter title always says what the question is about; a word only in topic titles must be rare.
        rare = len({c for _, c, _ in homes}) <= MAX_CHAPTER_SPREAD
        for subject, chapter, in_title in homes:
            if in_title or rare:
                votes[(subject, chapter)] = votes.get((subject, chapter), 0) + (
                    2 if in_title else 1
                )
                if in_title:
                    strong[(subject, chapter)] = strong.get((subject, chapter), 0) + 1
    if not votes:
        return Scope("off_syllabus")
    if strong:
        subject, chapter = max(sorted(strong), key=lambda h: (strong[h], votes[h]))
        return Scope("in_syllabus", chapter=chapter, subject=subject)
    return Scope("maybe")


def scope_table(curriculum_id: str, grade: int, root: Path | None = None) -> dict:
    """The same word table `scope_of` reads, for the device to use itself, so typed text never has to leave it.

    words: key -> [[subject, chapter, 1 if the word is in the chapter title else 0], ...]
    """
    if curriculum_id != "cbse":
        return {"words": {}, "generic": [], "spread": MAX_CHAPTER_SPREAD}
    index, maps = _index(grade, str(root or content_root()))
    if not maps:
        return {"words": {}, "generic": [], "spread": MAX_CHAPTER_SPREAD}
    words = {w: sorted([s, c, int(t)] for s, c, t in homes) for w, homes in sorted(index.items())}
    return {
        "words": words,
        "generic": sorted(GENERIC),
        "spread": MAX_CHAPTER_SPREAD,
        "min_word": MIN_WORD,
        "mathy": MATHY.pattern,
        "feeling": list(FEELING),
    }
