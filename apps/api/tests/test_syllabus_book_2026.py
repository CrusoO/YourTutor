"""The 2026 textbook chapter map: hidden and renamed chapters (nothing is renamed or deleted)."""

from __future__ import annotations

from pathlib import Path

from app.content.syllabus import all_maps

CONTENT = Path(__file__).resolve().parents[3] / "content"


def _maps():
    return all_maps(CONTENT)


def test_every_map_still_loads_and_flags_are_counted():
    maps = _maps()
    hidden = [(m.class_, m.subject, c.key) for m in maps for c in m.chapters if not c.board_path]
    renamed = [(m.class_, m.subject, c.key) for m in maps for c in m.chapters if c.book_2026]
    assert len(hidden) == 27
    assert len(renamed) == 25


def test_a_renamed_chapter_names_a_real_facts_file_of_the_same_class_and_subject():
    for smap in _maps():
        for chapter in smap.chapters:
            if chapter.book_2026:
                facts = CONTENT / "cbse" / str(smap.class_) / smap.subject / "facts"
                assert (facts / f"{chapter.book_2026}.yaml").is_file(), (
                    smap.class_,
                    smap.subject,
                    chapter.key,
                )


def test_a_chapter_is_never_both_hidden_and_renamed():
    for smap in _maps():
        for chapter in smap.chapters:
            assert not (not chapter.board_path and chapter.book_2026)


def test_hiding_a_chapter_keeps_its_item_files():
    for smap in _maps():
        for chapter in smap.chapters:
            if not chapter.board_path:
                folder = CONTENT / "cbse" / str(smap.class_) / smap.subject / "items" / "authored"
                assert (folder / chapter.key).is_dir(), (smap.class_, smap.subject, chapter.key)
