from __future__ import annotations

from dataclasses import dataclass, field

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.content.validator import load_bundle, validate_bundle, validate_path
from app.db.models import SectionRow
from app.registries.loaders import (
    BookSpec,
    ChapterSpec,
    CurriculumSpec,
    SectionSpec,
    load_all_curricula,
)
from app.registries.sections import section_map_errors
from tests.legacy_content import LEGACY_CONTENT_ROOT


@dataclass
class _Overlay:
    id: str
    skill_ids: list[str]
    section_map: dict[str, list[str]] = field(default_factory=dict)
    curriculum_id: str = "C"


def _curriculum(keys: tuple[str, ...], overlay_id: str = "OV") -> dict[str, CurriculumSpec]:
    sections = tuple(
        SectionSpec(
            key=key,
            id=f"CH.{key}",
            order=index + 1,
            titles={"en": key},
            page_start=None,
            page_end=None,
        )
        for index, key in enumerate(keys)
    )
    chapter = ChapterSpec(id="CH", overlay_id=overlay_id, chapter_key="k", sections=sections)
    book = BookSpec(id="B", grade=9, default_chapter_id="CH", chapters=(chapter,))
    spec = CurriculumSpec(
        id="C",
        default_timezone="UTC",
        jurisdiction_profile="default_strict",
        legacy_board=None,
        books=(book,),
    )
    return {"C": spec}


COMING_SOON_CHAPTER = "bhutan_class9_quadratics"
# A chapter with named sections from the book's contents, not the three placeholders.
REAL_SECTIONS_CHAPTER = "cbse.10.maths.ch02"
# Class 10 and 12 lane chapters: names only (no section list or page range yet)
LANE_CHAPTERS = {
    "cbse.10.maths.quadratic",
    "cbse.10.maths.ap",
    "cbse.10.maths.trig_applications",
    "cbse.10.physics.electricity",
    "cbse.10.physics.light",
    "cbse.10.biology.heredity",
    "cbse.10.biology.environment",
    "cbse.10.biology.reproduction",
    "cbse.10.biology.life_processes",
    "cbse.10.biology.control_and_coordination",
    "cbse.10.chemistry.reactions",
    "cbse.10.chemistry.acids_bases_salts",
    "cbse.10.chemistry.metals_nonmetals",
    "cbse.10.chemistry.carbon_compounds",
    "cbse.12.physics.electric_charges_fields",
    "cbse.12.physics.electrostatic_potential_capacitance",
    "cbse.12.physics.current_electricity",
    "cbse.12.physics.moving_charges_magnetism",
    "cbse.12.physics.magnetism_matter",
    "cbse.12.physics.electromagnetic_induction",
    "cbse.12.physics.alternating_current",
    "cbse.12.physics.electromagnetic_waves",
    "cbse.12.physics.ray_optics",
    "cbse.12.physics.wave_optics",
    "cbse.12.physics.dual_nature",
    "cbse.12.physics.atoms",
    "cbse.12.physics.nuclei",
    "cbse.12.physics.semiconductor_electronics",
    "cbse.12.maths.relations_functions",
    "cbse.12.maths.inverse_trig",
    "cbse.12.maths.matrices",
    "cbse.12.maths.determinants",
    "cbse.12.maths.continuity_differentiability",
    "cbse.12.maths.applications_derivatives",
    "cbse.12.maths.integrals",
    "cbse.12.maths.applications_integrals",
    "cbse.12.maths.differential_equations",
    "cbse.12.maths.vectors",
    "cbse.12.maths.three_d_geometry",
    "cbse.12.maths.linear_programming",
    "cbse.12.maths.probability",
}


def _seeded_section_count() -> int:
    return sum(
        len(chapter.sections)
        for spec in load_all_curricula().values()
        for book in spec.books
        for chapter in book.chapters
    )


def test_seed_curricula_have_three_placeholder_sections_each() -> None:
    for spec in load_all_curricula().values():
        for book in spec.books:
            for chapter in book.chapters:
                if chapter.id == COMING_SOON_CHAPTER:  # S1b placeholder: no content, no sections
                    assert chapter.sections == ()
                    continue
                if chapter.id in LANE_CHAPTERS:
                    assert chapter.sections == ()  # the overlay's section_map is {} to match
                    continue
                if chapter.id == REAL_SECTIONS_CHAPTER:
                    assert chapter.sections, "a real chapter lists its sections"
                    assert [s.order for s in chapter.sections] == list(
                        range(1, len(chapter.sections) + 1)
                    )
                    assert all(s.id == f"{chapter.id}.{s.key}" for s in chapter.sections)
                    continue
                assert [s.key for s in chapter.sections] == ["s1", "s2", "s3"]
                assert chapter.sections[0].id == f"{chapter.id}.s1"
                assert chapter.sections[0].titles["en"] == "Section 1"


def test_seed_content_validates_with_section_maps() -> None:
    report = validate_path(LEGACY_CONTENT_ROOT)
    assert not [e for e in report.errors if "section" in e], report.errors
    assert report.bundle is not None
    overlay = next(o for o in report.bundle.overlays if o.id == "bhutan_class9")
    assert sorted(overlay.section_map) == ["s1", "s2", "s3"]
    assert [s for skills in overlay.section_map.values() for s in skills] == overlay.skill_ids


def test_valid_section_map_has_no_errors() -> None:
    overlay = _Overlay("OV", ["A", "B"], {"s1": ["A"], "s2": ["B"]})
    assert section_map_errors([overlay], _curriculum(("s1", "s2"))) == []


def test_unknown_section_key_is_an_error() -> None:
    overlay = _Overlay("OV", ["A"], {"s1": ["A"], "s9": ["A"]})
    errors = section_map_errors([overlay], _curriculum(("s1",)))
    assert any("'s9'" in e and "no section" in e for e in errors)


def test_unknown_skill_in_section_map_is_an_error() -> None:
    overlay = _Overlay("OV", ["A"], {"s1": ["A", "Z"]})
    errors = section_map_errors([overlay], _curriculum(("s1",)))
    assert any("skill Z" in e for e in errors)


def test_section_without_mapping_is_an_error() -> None:
    overlay = _Overlay("OV", ["A"], {"s1": ["A"]})
    errors = section_map_errors([overlay], _curriculum(("s1", "s2")))
    assert any("'s2'" in e and "missing" in e for e in errors)


def test_sections_seeded_in_db(db: Session) -> None:
    rows = db.scalars(select(SectionRow)).all()
    assert len(rows) == _seeded_section_count()
    row = db.get(SectionRow, "bhutan_class9.s2")
    assert row is not None
    assert row.chapter_id == "bhutan_class9"
    assert row.order == 2
    assert row.titles == {"en": "Section 2"}


def test_validator_reports_broken_section_map_in_real_bundle() -> None:
    root = LEGACY_CONTENT_ROOT
    bundle = load_bundle(root)
    overlay = next(o for o in bundle.overlays if o.id == "bhutan_class9")
    overlay.section_map["s9"] = ["MATH.NOT.REAL"]
    report = validate_bundle(bundle, load_all_curricula())
    assert any("'s9'" in e for e in report.errors)
    assert any("MATH.NOT.REAL" in e for e in report.errors)
