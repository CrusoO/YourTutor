"""The 3D object scene: the shape checker, the act and reveal rules, the repair loop and the
saved-scene re-check. Only fake models are used: no test here calls a live model.
"""

from __future__ import annotations

import copy
import json
import re
from typing import Any

import pytest

from app.explain import service_scene as ss
from app.explain.service import Gate
from app.explain.shape_check import declared_parts, validate_shape
from app.llm.provider import FakeProvider

OPEN = Gate(enabled=True, allowed=True)

HEART_SHAPE: dict[str, Any] = {
    "version": 1,
    "name": "Heart-like organ",
    "root": {
        "kind": "smoothUnion",
        "k": 0.3,
        "children": [
            {
                "kind": "move",
                "by": [0.35, -0.2, 0],
                "child": {
                    "kind": "ellipsoid",
                    "radii": [1.0, 1.35, 0.95],
                    "part": "left-ventricle",
                    "colorRole": "danger",
                },
            },
            {
                "kind": "move",
                "by": [-0.55, -0.1, 0.15],
                "child": {
                    "kind": "ellipsoid",
                    "radii": [0.85, 1.15, 0.8],
                    "part": "right-ventricle",
                    "colorRole": "info",
                },
            },
            {
                "kind": "move",
                "by": [0.55, 0.95, -0.3],
                "child": {"kind": "sphere", "r": 0.5, "part": "left-atrium", "colorRole": "tissue"},
            },
            {
                "kind": "sweep",
                "part": "aorta",
                "colorRole": "warning",
                "points": [[0.1, 0.6, 0, 0.3], [0.1, 1.5, 0, 0.26], [-0.25, 2.0, 0, 0.22]],
            },
        ],
    },
}
PART_IDS = ["left-ventricle", "right-ventricle", "left-atrium", "aorta"]


def _heart(**over: Any) -> dict[str, Any]:
    data: dict[str, Any] = {
        "refuse": False,
        "concept": "object3d",
        "title": "How the heart pumps",
        "shape": copy.deepcopy(HEART_SHAPE),
        "items": [
            {"part": "left-ventricle", "label": "Left ventricle", "meaning": "It pumps blood out."},
            {"part": "right-ventricle", "label": "Right ventricle", "meaning": "To the lungs."},
            {"part": "left-atrium", "label": "Left atrium", "meaning": "It collects blood."},
            {"part": "aorta", "label": "Aorta", "meaning": "The big artery to the body."},
        ],
        "narration": [
            {"say": "The heart is a pump with four main parts.", "reveals": ["left-ventricle"]},
            {
                "say": "The right side sends blood to the lungs.",
                "reveals": ["right-ventricle"],
                "acts": [{"kind": "glow", "part": "right-ventricle", "tone": "info"}],
            },
            {"say": "The atrium collects blood.", "reveals": ["left-atrium"]},
            {
                "say": "Blood leaves through the aorta.",
                "reveals": ["aorta"],
                "acts": [
                    {"kind": "flow", "via": ["left-atrium", "left-ventricle", "aorta"]},
                    {"kind": "pulse", "part": "left-ventricle", "speed": "fast"},
                ],
            },
        ],
    }
    data.update(over)
    return data


def _reasons(data: dict[str, Any]) -> list[str]:
    scene, reasons = ss.check_scene(data)
    assert scene is None
    return reasons


# ── the shape checker ────────────────────────────────────────────────────────


def test_a_good_shape_is_returned_clean_and_its_parts_are_listed_in_order() -> None:
    spec, errors = validate_shape(HEART_SHAPE)
    assert errors == [] and spec is not None
    assert spec["root"]["kind"] == "smoothUnion"
    assert declared_parts(spec) == PART_IDS


@pytest.mark.parametrize(
    ("mutate", "needle"),
    [
        (lambda s: s["root"]["children"][0]["child"].update(kind="blob"), "unknown kind"),
        (lambda s: s["root"]["children"][0]["child"].update(evil=1), 'unknown key "evil"'),
        (lambda s: s["root"]["children"][2]["child"].update(r=99), "outside the allowed range"),
        (lambda s: s["root"]["children"][2]["child"].pop("r"), "radius r must be a number"),
        (lambda s: s["root"]["children"][2]["child"].update(part="Bad Name"), "lower case"),
        (lambda s: s["root"]["children"][2]["child"].update(colorRole="pink"), "must be one of"),
        (lambda s: s.update(version=2), "must be the number 1"),
        (lambda s: s["root"].update(children=[]), "1 to 16 nodes"),
        (lambda s: s["root"]["children"][3].update(points=[[0, 0, 0, 0.2]]), "2 to 24 points"),
        (
            lambda s: s["root"]["children"][3].update(points=[[0, 0, 0, 0.2], [0, 0, 0, 0.2]]),
            "same place",
        ),
    ],
)
def test_a_bad_shape_is_refused_with_a_specific_path_and_reason(mutate: Any, needle: str) -> None:
    shape = copy.deepcopy(HEART_SHAPE)
    mutate(shape)
    spec, errors = validate_shape(shape)
    assert spec is None
    assert any(needle in e and e.startswith("spec") for e in errors), errors


def test_shape_limits_nodes_depth_and_lathe_rules() -> None:
    deep: dict[str, Any] = {"kind": "sphere", "r": 1}
    for _ in range(9):
        deep = {"kind": "move", "by": [0, 0, 0], "child": deep}
    assert any("too deep" in e for e in validate_shape({"version": 1, "root": deep})[1])
    many = {"kind": "union", "children": [{"kind": "sphere", "r": 1}] * 16}
    wide = {"kind": "union", "children": [many] * 5}
    assert any("too many nodes" in e for e in validate_shape({"version": 1, "root": wide})[1])
    bowtie = {"kind": "lathe", "profile": [[0, 0], [1, 1], [1, 0], [0, 1]]}
    assert any("crosses itself" in e for e in validate_shape({"version": 1, "root": bowtie})[1])
    negative = {"kind": "lathe", "profile": [[0, 0], [-1, 1], [1, 2]]}
    assert any(
        "cannot be negative" in e for e in validate_shape({"version": 1, "root": negative})[1]
    )
    flat = {"kind": "lathe", "profile": [[0, 0], [1, 1], [2, 2]]}
    assert any("encloses no area" in e for e in validate_shape({"version": 1, "root": flat})[1])


def test_a_part_cannot_have_two_colour_roles() -> None:
    root = {
        "kind": "union",
        "children": [
            {"kind": "sphere", "r": 1, "part": "x", "colorRole": "danger"},
            {"kind": "sphere", "r": 1, "part": "x", "colorRole": "info"},
        ],
    }
    assert any(
        "two different colour roles" in e for e in validate_shape({"version": 1, "root": root})[1]
    )


def test_booleans_and_nan_are_not_numbers() -> None:
    shape = {"version": 1, "root": {"kind": "sphere", "r": True}}
    assert validate_shape(shape)[0] is None
    shape = {"version": 1, "root": {"kind": "sphere", "r": float("nan")}}
    assert validate_shape(shape)[0] is None


# ── the object3d scene ───────────────────────────────────────────────────────


def test_a_good_object3d_is_accepted_and_shaped_for_the_web() -> None:
    scene, reasons = ss.check_scene(_heart())
    assert reasons == [] and scene is not None
    assert set(scene) == {"concept", "title", "provenance", "shape", "parts", "beats"}
    assert scene["concept"] == "object3d" and scene["provenance"] == "model"
    assert scene["parts"][0] == {
        "id": "left-ventricle",
        "label": "Left ventricle",
        "meaning": "It pumps blood out.",
    }
    assert [b["reveals"] for b in scene["beats"]] == [[p] for p in PART_IDS]
    assert "acts" not in scene["beats"][0]
    assert scene["beats"][3]["acts"][0] == {
        "kind": "flow",
        "via": ["left-atrium", "left-ventricle", "aorta"],
    }
    assert scene["shape"]["version"] == 1


def test_a_beat_may_be_a_bare_sentence_only_if_it_has_acts_to_carry() -> None:
    data = _heart()
    data["narration"].append("Just words.")
    assert any("reveals no part" in r for r in _reasons(data))


def test_a_beat_may_act_on_a_part_without_revealing_anything_new() -> None:
    data = _heart()
    data["narration"].append(
        {"say": "Watch it beat.", "reveals": [], "acts": [{"kind": "pulse", "part": "aorta"}]}
    )
    scene, reasons = ss.check_scene(data)
    assert reasons == [] and scene is not None and scene["beats"][-1]["reveals"] == []


def test_an_invalid_shape_makes_the_scene_fail_with_the_shape_errors() -> None:
    data = _heart()
    data["shape"]["root"]["children"][0]["child"]["kind"] = "blob"
    reasons = _reasons(data)
    assert any(r.startswith("shape: spec.root") and "unknown kind" in r for r in reasons)


def test_an_unknown_part_in_via_is_refused() -> None:
    data = _heart()
    data["narration"][3]["acts"][0]["via"] = ["left-atrium", "spleen"]
    assert any("2 to 4 known part ids" in r for r in _reasons(data))


def test_a_flow_needs_two_parts_and_pulse_and_glow_need_a_known_part() -> None:
    for act in (
        {"kind": "flow", "via": ["aorta"]},
        {"kind": "flow", "via": ["aorta"] * 5},
        {"kind": "pulse"},
        {"kind": "glow", "part": "nope"},
        {"kind": "slide", "part": "nope"},
    ):
        data = _heart()
        data["narration"][1]["acts"] = [act]
        assert _reasons(data), act
    data = _heart()
    data["narration"][1]["acts"] = [
        {"kind": "spin"},
        {"kind": "slide", "dir": "up", "repeat": "bounce"},
    ]
    assert ss.check_scene(data)[0] is not None


def test_xray_and_focus_are_known_acts_and_focus_needs_a_known_part() -> None:
    ok = _heart()
    ok["narration"][1]["acts"] = [{"kind": "xray"}, {"kind": "focus", "part": "aorta"}]
    assert ss.check_scene(ok)[0] is not None
    one = _heart()
    one["narration"][1]["acts"] = [{"kind": "xray", "part": "aorta"}]
    assert ss.check_scene(one)[0] is not None
    for act in (
        {"kind": "focus"},
        {"kind": "focus", "part": "nope"},
        {"kind": "xray", "part": "nope"},
    ):
        data = _heart()
        data["narration"][1]["acts"] = [act]
        assert _reasons(data), act


def test_unknown_act_keys_and_values_are_refused() -> None:
    for act in (
        {"kind": "explode", "part": "aorta"},
        {"kind": "glow", "part": "aorta", "colour": "red"},
        {"kind": "glow", "part": "aorta", "tone": "pink"},
        {"kind": "spin", "speed": "warp"},
    ):
        data = _heart()
        data["narration"][1]["acts"] = [act]
        assert _reasons(data), act


def test_more_than_three_acts_in_a_beat_is_refused() -> None:
    data = _heart()
    data["narration"][1]["acts"] = [{"kind": "glow", "part": "aorta"}] * 4
    assert any("at most 3 actions" in r for r in _reasons(data))


def test_a_part_left_unrevealed_is_an_error_not_a_guess() -> None:
    data = _heart()
    data["narration"].pop(2)  # left-atrium never revealed
    reasons = _reasons(data)
    assert any("never revealed" in r and "left-atrium" in r for r in reasons)


def test_a_part_revealed_twice_or_unknown_is_refused() -> None:
    data = _heart()
    data["narration"][1]["reveals"] = ["right-ventricle", "aorta"]
    assert any("more than once" in r for r in _reasons(data))
    data = _heart()
    data["narration"][1]["reveals"] = ["spleen"]
    assert any("not in the shape" in r for r in _reasons(data))


def test_items_must_match_the_shape_parts_exactly() -> None:
    data = _heart()
    data["items"].pop()
    assert any("no entry for these shape parts: aorta" in r for r in _reasons(data))
    data = _heart()
    data["items"][0]["part"] = "spleen"
    assert any("must be a part name used in the shape" in r for r in _reasons(data))
    data = _heart()
    data["items"][1]["part"] = "left-ventricle"
    assert any("listed twice" in r for r in _reasons(data))


def test_beat_and_part_limits_follow_the_web() -> None:
    assert ss.BEAT_MAX == 420 and ss.PARTS == (2, 9) and ss.BEATS_3D == (2, 12)
    data = _heart()
    data["narration"][0]["say"] = "z" * 421
    assert any("narration[0].say" in r for r in _reasons(data))
    data = _heart()
    data["narration"][0]["say"] = "z" * 420
    assert ss.check_scene(data)[0] is not None
    one = _heart()
    one["narration"] = one["narration"][:1]
    assert any("2 to 12 beats" in r for r in _reasons(one))


def test_markup_and_links_in_text_fields_are_refused() -> None:
    data = _heart()
    data["narration"][0]["say"] = "See https://example.com now."
    assert _reasons(data)
    data = _heart()
    data["items"][0]["meaning"] = "<b>bold</b>"
    assert _reasons(data)


def test_the_prompt_examples_pass_the_checker() -> None:
    text = ss.PROMPT_FILE.read_text(encoding="utf-8")
    match = re.search(r'\n(\{"refuse":false,"concept":"object3d".*)\n', text)
    assert match is not None
    assert ss.check_scene(json.loads(match.group(1)))[0] is not None
    shape = re.search(r"\n(\{\"version\":1,\"root\":\{\"kind\":\"smoothUnion\".*)\n", text)
    assert shape is not None
    assert validate_shape(json.loads(shape.group(1)))[0] is not None
    assert ss.PROMPT_VERSION == "scene/v3" and ss.MAX_TOKENS == 3600


# ── the repair loop ──────────────────────────────────────────────────────────


def test_a_bad_first_reply_is_repaired_with_the_reasons_in_the_second_prompt() -> None:
    bad = _heart()
    bad["narration"].pop(2)
    bad["narration"][0]["acts"] = [{"kind": "glow", "part": "spleen"}]
    provider = FakeProvider([json.dumps(bad), json.dumps(_heart())])
    out = ss.build_scene("how does the heart pump", "en", OPEN, provider, "m")
    assert out["kind"] == "scene" and out["scene"]["concept"] == "object3d"
    assert len(provider.calls) == 2
    first, second = provider.calls
    assert "Your last answer had these problems" not in first.user
    assert "Your last answer had these problems" in second.user
    assert "Fix only these and output the full JSON again." in second.user
    assert "left-atrium" in second.user and "narration[0].acts[0].part" in second.user
    assert first.system == second.system  # the fixed part stays the same so it can be cached
    bullets = [x for x in second.user.splitlines() if x.startswith("- ")]
    assert 1 <= len(bullets) <= ss.REASONS_MAX and all(
        len(x) <= ss.REASON_CHARS + 2 for x in bullets
    )


def test_the_feedback_is_capped_and_strips_odd_characters() -> None:
    text = ss._feedback([f"item {n}: <script>{'x' * 400}</script>" for n in range(20)])
    bullets = [x for x in text.splitlines() if x.startswith("- ")]
    assert len(bullets) == ss.REASONS_MAX
    assert all(len(x) <= ss.REASON_CHARS + 2 and "<" not in x for x in bullets)


def test_a_reply_that_is_always_invalid_ends_unavailable_after_two_calls() -> None:
    bad = _heart()
    bad["shape"]["version"] = 9
    provider = FakeProvider([json.dumps(bad), json.dumps(bad), json.dumps(_heart())])
    out = ss.build_scene("how does the heart pump", "en", OPEN, provider, "m")
    assert out == {"kind": "unavailable", "reason": "checks"}
    assert len(provider.calls) == ss.MAX_ATTEMPTS == 2


def test_an_unparseable_first_reply_still_gets_a_repair_message() -> None:
    provider = FakeProvider(["not json", json.dumps(_heart())])
    out = ss.build_scene("how does the heart pump", "en", OPEN, provider, "m")
    assert out["kind"] == "scene"
    assert "one JSON object" in provider.calls[1].user


def test_a_repair_call_is_charged_to_the_budget() -> None:
    charges: list[int] = []

    def charge() -> bool:
        charges.append(1)
        return True

    bad = json.dumps(_heart(title=""))
    provider = FakeProvider([bad, json.dumps(_heart())])
    out = ss.build_scene("how does the heart pump", "en", OPEN, provider, "m", charge=charge)
    assert out["kind"] == "scene" and len(charges) == 2 and len(provider.calls) == 2


def test_when_the_budget_runs_out_no_repair_call_is_made() -> None:
    answers = iter([True, False])
    bad = json.dumps(_heart(title=""))
    provider = FakeProvider([bad, json.dumps(_heart())])
    out = ss.build_scene(
        "how does the heart pump", "en", OPEN, provider, "m", charge=lambda: next(answers)
    )
    assert out == {"kind": "unavailable", "reason": "daily_limit"}
    assert len(provider.calls) == 1


# ── saved scenes ─────────────────────────────────────────────────────────────


def test_a_saved_object3d_scene_revalidates_and_a_tampered_one_does_not() -> None:
    scene = ss.clean_scene(_heart())
    assert scene is not None
    assert ss.revalidate_scene(copy.deepcopy(scene)) is True

    bad_shape = copy.deepcopy(scene)
    bad_shape["shape"]["root"]["children"][0]["child"]["kind"] = "blob"
    assert ss.revalidate_scene(bad_shape) is False

    bad_act = copy.deepcopy(scene)
    bad_act["beats"][3]["acts"][0]["via"] = ["aorta", "spleen"]
    assert ss.revalidate_scene(bad_act) is False

    bad_part = copy.deepcopy(scene)
    bad_part["parts"][0]["id"] = "spleen"
    assert ss.revalidate_scene(bad_part) is False

    extra = copy.deepcopy(scene)
    extra["extra"] = 1
    assert ss.revalidate_scene(extra) is False


# ── ready-made objects, named instead of drawn ───────────────────────────────


def _ready(object_id: str = "lungs", **over: Any) -> dict[str, Any]:
    from app.explain.scene_objects import ready_objects

    parts = ready_objects()[object_id]
    data: dict[str, Any] = {
        "concept": "object3d",
        "title": "How we breathe",
        "object": object_id,
        "items": [{"part": p, "label": p.replace("-", " "), "meaning": "A part."} for p in parts],
        "narration": [
            {
                "say": f"This is the {p}.",
                "reveals": [p],
                **({"acts": [{"kind": "glow", "part": p}]} if i == 0 else {}),
            }
            for i, p in enumerate(parts)
        ],
    }
    data.update(over)
    return data


def test_a_scene_can_name_a_ready_object_and_keeps_the_name() -> None:
    scene, errs = ss.check_scene(_ready())
    assert errs == [] and scene is not None
    assert scene["object"] == "lungs" and "shape" not in scene
    assert ss.revalidate_scene(scene)  # a saved scene still passes after the round trip


def test_a_ready_object_name_we_do_not_have_is_refused() -> None:
    scene, errs = ss.check_scene(_ready(object="dragon"))
    assert scene is None and any("ready-made" in e for e in errs)


def test_a_ready_object_scene_must_use_exactly_its_parts() -> None:
    bad = _ready()
    bad["items"][0]["part"] = "wing"
    assert ss.check_scene(bad)[0] is None
    short = _ready()
    short["items"] = short["items"][:-1]
    assert ss.check_scene(short)[0] is None


def test_the_ready_object_list_matches_the_prompt() -> None:
    from app.explain.scene_objects import ready_objects

    text = ss.PROMPT_FILE.read_text(encoding="utf-8")
    for oid, parts in ready_objects().items():
        line = next(ln for ln in text.splitlines() if ln.startswith(f'- "{oid}" with parts:'))
        assert [p.strip() for p in line.split("parts:")[1].split(",")] == list(parts)
