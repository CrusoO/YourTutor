# ruff: noqa: E501
"""Areas Related to Circles families (Class 10): area of a sector, length of an arc, area of a ring.

Pi is taken as 22/7, as the course does, so every answer is an exact fraction. A build is refused
(ill-posed) unless the answer is a whole number, so every option reads cleanly. Three independent
LANE methods compute each answer from the structured model: a closed form, a definition-level
enumeration (adding the share for each single degree, or each unit-wide ring), and SymPy rationals.
Two must agree before a stamp.
"""

from __future__ import annotations

from collections.abc import Mapping
from fractions import Fraction
from typing import Any

import sympy

from app.factory.lanes.maths.ap import _slug, scalar
from app.factory.lanes.maths.core import (
    Built,
    Family,
    FnMethod,
    IllPosed,
    clamp_difficulty,
    fstr,
    pick,
)

F = Fraction
PI = F(22, 7)
PLACES = ["a circular park", "a round table top", "a circular garden", "a circular ground"]


def _spec(lhs: list[Any], model: dict[str, Any]) -> dict[str, Any]:
    return {"domain": "algebra", "kind": "polynomial", "lhs": lhs, "model": model}


def _ans(v: Fraction) -> dict[str, Any]:
    return scalar(v)[0]


def _methods(prefix: str, closed: Any, enum: Any, sym: Any, tech: str) -> list[FnMethod]:
    return [
        FnMethod(f"maths.{prefix}.closed", "closed_form", tech, closed),
        FnMethod(f"maths.{prefix}.enumeration", "enumeration", tech, enum),
        FnMethod(f"maths.{prefix}.sympy", "sympy.rational", "", sym),
    ]


def _need_whole(v: Fraction) -> None:
    if v.denominator != 1 or v <= 0:
        raise IllPosed("answer_not_a_whole_number")


def _whole_first(wrong: list[tuple[str, Fraction]]) -> list[tuple[str, Fraction]]:
    """Whole-number options first, and refuse the item unless three distinct ones exist, so the
    keyed whole number is never the only option that looks like one."""
    wrong = [(mc, F(v)) for mc, v in wrong]
    ordered = sorted(wrong, key=lambda t: t[1].denominator != 1)
    if len({v for _, v in ordered if v.denominator == 1}) < 3:
        raise IllPosed("fewer_than_three_whole_number_wrong_options")
    return ordered


def _sym(v: Any) -> Fraction:
    return F(int(v.p), int(v.q))


# ---------------------------------------------------------------- 1. area of a sector


class SectorArea(Family):
    id = "circ_sector"

    def build(self, tpl: Mapping[str, Any], p: Mapping[str, Any]) -> Built:
        r, th = p["r"], p["theta"]
        key = PI * r * r * F(th, 360)
        _need_whole(key)
        wrong = [
            ("MC.CIRC.SECTOR_FULL_CIRCLE", PI * r * r),
            ("MC.CIRC.SECTOR_RADIUS_NOT_SQUARED", PI * r * F(th, 360)),
            ("MC.CIRC.SECTOR_HALF_TURN_BASE", PI * r * r * F(th, 180)),
            ("MC.CIRC.SECTOR_ARC_FORMULA", 2 * PI * r * F(th, 360)),
            ("MC.CIRC.SECTOR_DIAMETER_USED", PI * (2 * r) ** 2 * F(th, 360)),
        ]

        def closed(spec: Mapping[str, Any]) -> Any:
            m = spec["model"]
            return _ans(F(22, 7) * m["r"] * m["r"] * F(m["theta"], 360))

        def enum(spec: Mapping[str, Any]) -> Any:
            m = spec["model"]
            one_degree = F(22, 7) * m["r"] * m["r"] / 360
            total = F(0)
            for _ in range(m["theta"]):
                total += one_degree
            return _ans(total)

        def sym(spec: Mapping[str, Any]) -> Any:
            m = spec["model"]
            v = sympy.Rational(22, 7) * m["r"] ** 2 * sympy.Rational(m["theta"], 360)
            return _ans(_sym(v))

        full = PI * r * r
        return Built(
            spec=_spec(scalar(key)[2], {"family": self.id, "r": r, "theta": th}),
            answer=_ans(key),
            witness=scalar(key)[1],
            stem=pick(
                [
                    f"A sector of a circle of radius {r} cm has an angle of {th}° at the centre. Find the area of the sector. (Use π = 22/7.)",
                    f"What is the area, in cm², of the sector with radius {r} cm and central angle {th}°? Take π = 22/7.",
                    f"The blade of a fan sweeps out a sector of radius {r} cm and angle {th}°. Find the area it sweeps, in cm². (π = 22/7)",
                ],
                {"v": r + th},
            ),
            steps=[
                f"A sector is the fraction {th}/360 of the whole circle, so its area is {th}/360 × π r².",
                f"The whole circle has area 22/7 × {r} × {r} = {fstr(full)} cm².",
                f"Multiply by the fraction: {th}/360 × {fstr(full)} = {fstr(key)}. The sector's area is {fstr(key)} cm².",
            ],
            hints=[
                pick(
                    [
                        "Think about what share of the whole circle the sector covers.",
                        "The angle tells you what fraction of the full turn the sector takes up.",
                        "Start with the area of the whole circle, then decide how much of it you need.",
                    ],
                    p,
                ),
                "Work out the whole circle's area from the radius, then multiply by the angle over 360.",
                "Full method: area of the circle is π × radius × radius. Multiply it by the angle divided by 360 to get the sector.",
            ],
            wrong=[(mc, _ans(v), fstr(v)) for mc, v in _whole_first(wrong)],
            key_text=fstr(key),
            tokens=[fstr(key)],
            difficulty=clamp_difficulty(0.3, r, th // 30, steps=3),
            role="procedure",
            prediction="Is the sector bigger or smaller than half the circle, and so is the answer more or less than half the whole area?",
            methods=_methods("circ_sector", closed, enum, sym, "sector_area"),
            slug=_slug(r, th),
            tags=[f"marks:{tpl['form']['marks']}", "steps:3"],
        )


# ---------------------------------------------------------------- 2. length of an arc


class ArcLength(Family):
    id = "circ_arc"

    def build(self, tpl: Mapping[str, Any], p: Mapping[str, Any]) -> Built:
        r, th = p["r"], p["theta"]
        key = 2 * PI * r * F(th, 360)
        _need_whole(key)
        wrong = [
            ("MC.CIRC.ARC_AREA_FORMULA", PI * r * r * F(th, 360)),
            ("MC.CIRC.ARC_FULL_CIRCUMFERENCE", 2 * PI * r),
            ("MC.CIRC.ARC_RADIUS_NOT_DOUBLED", PI * r * F(th, 360)),
            ("MC.CIRC.ARC_HALF_TURN_BASE", 2 * PI * r * F(th, 180)),
            ("MC.CIRC.ARC_DIAMETER_USED", 4 * PI * r * F(th, 360)),
        ]

        def closed(spec: Mapping[str, Any]) -> Any:
            m = spec["model"]
            return _ans(2 * F(22, 7) * m["r"] * F(m["theta"], 360))

        def enum(spec: Mapping[str, Any]) -> Any:
            m = spec["model"]
            one_degree = 2 * F(22, 7) * m["r"] / 360
            total = F(0)
            for _ in range(m["theta"]):
                total += one_degree
            return _ans(total)

        def sym(spec: Mapping[str, Any]) -> Any:
            m = spec["model"]
            v = 2 * sympy.Rational(22, 7) * m["r"] * sympy.Rational(m["theta"], 360)
            return _ans(_sym(v))

        around = 2 * PI * r
        return Built(
            spec=_spec(scalar(key)[2], {"family": self.id, "r": r, "theta": th}),
            answer=_ans(key),
            witness=scalar(key)[1],
            stem=pick(
                [
                    f"An arc of a circle of radius {r} cm subtends an angle of {th}° at the centre. Find the length of the arc. (Use π = 22/7.)",
                    f"What is the length, in cm, of the arc that makes an angle of {th}° at the centre of a circle of radius {r} cm? Take π = 22/7.",
                    f"The tip of a clock hand {r} cm long moves through {th}°. How far, in cm, does the tip travel? (π = 22/7)",
                ],
                {"v": r + th},
            ),
            steps=[
                f"An arc is the fraction {th}/360 of the whole circumference, so its length is {th}/360 × 2π r.",
                f"The whole circumference is 2 × 22/7 × {r} = {fstr(around)} cm.",
                f"Multiply by the fraction: {th}/360 × {fstr(around)} = {fstr(key)}. The arc is {fstr(key)} cm long.",
            ],
            hints=[
                pick(
                    [
                        "Think about what share of the full distance round the circle the arc covers.",
                        "The angle tells you what fraction of the full turn the arc takes up.",
                        "Start with the distance all the way round the circle, then decide how much of it you need.",
                    ],
                    p,
                ),
                "Work out the whole distance round the circle from the radius, then multiply by the angle over 360.",
                "Full method: the distance round the circle is 2 × π × radius. Multiply it by the angle divided by 360 to get the arc. Remember this is a length, not an area.",
            ],
            wrong=[(mc, _ans(v), fstr(v)) for mc, v in _whole_first(wrong)],
            key_text=fstr(key),
            tokens=[fstr(key)],
            difficulty=clamp_difficulty(0.25, r, th // 30, steps=3),
            role="procedure",
            prediction="Will the arc be longer or shorter than the radius when the angle is this size?",
            methods=_methods("circ_arc", closed, enum, sym, "arc_length"),
            slug=_slug(r, th),
            tags=[f"marks:{tpl['form']['marks']}", "steps:3"],
        )


# ---------------------------------------------------------------- 3. area of a ring (combined figure)


class Ring(Family):
    id = "circ_ring"

    def build(self, tpl: Mapping[str, Any], p: Mapping[str, Any]) -> Built:
        r, w, place = p["r"], p["w"], p["place"]
        big = r + w
        key = PI * (big * big - r * r)
        _need_whole(key)
        wrong = [
            ("MC.CIRC.RING_DIFFERENCE_SQUARED", PI * w * w),
            ("MC.CIRC.RING_OUTER_ONLY", PI * big * big),
            ("MC.CIRC.RING_SUM_OF_SQUARES", PI * (big * big + r * r)),
            ("MC.CIRC.RING_INNER_ONLY", PI * r * r),
            ("MC.CIRC.RING_EDGE_LENGTH", 2 * PI * w),
        ]

        def closed(spec: Mapping[str, Any]) -> Any:
            m = spec["model"]
            return _ans(F(22, 7) * ((m["r"] + m["w"]) ** 2 - m["r"] ** 2))

        def enum(spec: Mapping[str, Any]) -> Any:
            m = spec["model"]
            total = F(0)
            for i in range(m["r"], m["r"] + m["w"]):  # one unit-wide ring at a time
                total += F(22, 7) * (2 * i + 1)
            return _ans(total)

        def sym(spec: Mapping[str, Any]) -> Any:
            m = spec["model"]
            v = sympy.Rational(22, 7) * ((m["r"] + m["w"]) ** 2 - m["r"] ** 2)
            return _ans(_sym(v))

        noun = PLACES[place]
        return Built(
            spec=_spec(scalar(key)[2], {"family": self.id, "r": r, "w": w}),
            answer=_ans(key),
            witness=scalar(key)[1],
            stem=pick(
                [
                    f"Two circles share the same centre. Their radii are {r} cm and {big} cm. Find the area between them. (Use π = 22/7.)",
                    f"{noun[0].upper() + noun[1:]} has radius {big} m. A path {w} m wide runs round the inside edge, so the grass in the middle has radius {r} m. Find the area of the path, in m². (π = 22/7)",
                    f"A ring-shaped region lies between two circles with the same centre, of radii {r} cm and {big} cm. What is its area in cm²? Take π = 22/7.",
                ],
                {"v": r + w + place},
            ),
            steps=[
                f"The ring is the big circle with the small circle taken away: area = π × ({big}² − {r}²).",
                f"Work out the squares: {big}² = {big * big} and {r}² = {r * r}, so the difference is {big * big - r * r}.",
                f"Multiply by 22/7: 22/7 × {big * big - r * r} = {fstr(key)}. The ring's area is {fstr(key)}.",
            ],
            hints=[
                pick(
                    [
                        "Picture the ring as the big circle with the small circle cut out of the middle.",
                        "Find the two circle areas separately first, and then think about what to do with them.",
                        "The shaded region is what is left over when the inner circle is removed.",
                        "Which two circles are involved, and what happens to the smaller one?",
                        "Think of cutting the inner circle out of the outer one.",
                    ],
                    p,
                ),
                "Subtract the two circle areas. You can use the same π for both, so take it outside the brackets.",
                "Full method: area of the ring is π × (outer radius squared − inner radius squared). Square each radius first, subtract, and then multiply by π.",
            ],
            wrong=[(mc, _ans(v), fstr(v)) for mc, v in _whole_first(wrong)],
            key_text=fstr(key),
            tokens=[fstr(key)],
            difficulty=clamp_difficulty(0.4, r, w, steps=3),
            role="procedure",
            prediction="Is the ring's area bigger or smaller than the inner circle's area, and by roughly how much?",
            methods=_methods("circ_ring", closed, enum, sym, "ring_area"),
            slug=_slug(r, w, place),
            tags=[f"marks:{tpl['form']['marks']}", "steps:3"],
        )


CIRC_FAMILIES: dict[str, Family] = {f.id: f for f in (SectorArea(), ArcLength(), Ring())}
