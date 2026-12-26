"""S8 (ADR 0006): machine-checked content is served without a person, under SERVE_TIER_A_UNREVIEWED.

The label `machine-checked-facts` is an honest factory label at tier A. Tier B still needs a real
reviewer, and an item that changed after its stamp is never served.
"""

from __future__ import annotations

from app.content.labels import FACTORY_LABEL_TEXT
from app.content.schema import Item, VerificationRecord
from app.content.signatures import item_content_hash
from app.content.verification import (
    FORBIDDEN_LABELS,
    HONEST_LABELS,
    LABEL_TIER,
    MACHINE_CHECKED,
    record_errors,
)
from tests.content.test_factory_gate import BASE_ITEM, make_record, row, serve

LABEL = "machine-checked-facts"


def _record(**over):
    item = Item.model_validate(BASE_ITEM)
    return make_record(item_content_hash(item), label=LABEL, tier="A", **over)


def test_the_label_is_honest_tier_a_and_has_wording() -> None:
    assert MACHINE_CHECKED == LABEL
    assert LABEL in HONEST_LABELS and LABEL not in FORBIDDEN_LABELS
    assert LABEL_TIER[LABEL] == "A"
    assert FACTORY_LABEL_TEXT[LABEL]
    assert VerificationRecord.model_validate(_record()).label == LABEL


def test_the_record_must_say_tier_a() -> None:
    assert record_errors(_record()) == []
    bad = make_record("h", label=LABEL, tier="B")
    assert "tier does not match the label" in record_errors(bad)


def test_switch_on_serves_and_switch_off_blocks() -> None:
    good = row(verification=_record())
    from app.content.gate import row_is_servable

    assert row_is_servable(good, allow_draft=False, serve_tier_a_unreviewed=True) is True
    assert row_is_servable(good, allow_draft=False, serve_tier_a_unreviewed=False) is False


def test_a_changed_item_is_not_served() -> None:
    from app.content.gate import row_is_servable

    changed = row(verification=_record(), stem={"en": "A different question?"})
    assert row_is_servable(changed, allow_draft=False, serve_tier_a_unreviewed=True) is False


def test_tier_b_still_needs_a_real_reviewer() -> None:
    assert serve(tier="B", tier_backed=True) is False
    assert serve(tier="B", tier_backed=True, reviewed_by="teacher") is True
