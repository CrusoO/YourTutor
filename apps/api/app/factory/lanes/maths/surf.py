# ruff: noqa: E501
"""Surface Areas and Volumes families (Class 10): a cone on a hemisphere, recasting a solid, a frustum.

Pi is taken as 22/7. A build is refused (ill-posed) unless the answer is a whole number. Three
independent LANE methods compute each answer from the structured model: a closed form, a
definition-level method (summing thin slices, or counting pieces one at a time), and SymPy rationals
(an exact integral for the frustum). Two must agree before a stamp.
"""

from __future__ import annotations

from collections.abc import Mapping
from fractions import Fraction
from typing import Any

import sympy

from app.factory.lanes.maths.ap import _slug, scalar
from app.factory.lanes.maths.circ import _methods, _need_whole, _spec, _sym, _whole_first
from app.factory.lanes.maths.core import (
    Built,
    Family,
    IllPosed,
    clamp_difficulty,
    fstr,
    pick,
)

F = Fraction
PI = F(22, 7)


def _ans(v: Fraction) -> dict[str, Any]:
    return scalar(v)[0]


# ---------------------------------------------------------------- 1. a cone standing on a hemisphere


class ConeOnHemisphere(Family):
    id = "surf_combo"

    def build(self, tpl: Mapping[str, Any], p: Mapping[str, Any]) -> Built:
        r, h = p["r"], p["h"]
        cone = PI * r * r * h / 3
        hemi = F(2, 3) * PI * r**3
        key = cone + hemi
        _need_whole(key)
        wrong = [
            ("MC.SURF.COMBO_CONE_ONLY", cone),
            ("MC.SURF.COMBO_HEMISPHERE_ONLY", hemi),
            ("MC.SURF.COMBO_CYLINDER_FOR_CONE", PI * r * r * h + hemi),
            ("MC.SURF.COMBO_FULL_SPHERE", cone + F(4, 3) * PI * r**3),
            ("MC.SURF.COMBO_HEMISPHERE_WRONG_FRACTION", cone + F(1, 3) * PI * r**3),
        ]

        def closed(spec: Mapping[str, Any]) -> Any:
            m = spec["model"]
            rr, hh = m["r"], m["h"]
            return _ans(F(22, 7) * rr * rr * (hh + 2 * rr) / 3)

        def enum(spec: Mapping[str, Any]) -> Any:
            m = spec["model"]
            rr, hh = m["r"], m["h"]
            base = F(22, 7) * rr * rr
            tall = F(0)
            for _ in range(
                hh
            ):  # a cylinder of the cone's height: base area added once per unit of height
                tall += base
            round_ = F(0)
            for _ in range(rr):  # a cylinder as tall as the radius, for the ball
                round_ += base
            # Cavalieri: a cone is one third of its cylinder; a hemisphere is the cylinder minus that cone
            return _ans(tall / 3 + (round_ - round_ / 3))

        def sym(spec: Mapping[str, Any]) -> Any:
            m = spec["model"]
            x = sympy.Symbol("x")
            rr, hh = sympy.Integer(m["r"]), sympy.Integer(m["h"])
            cone_v = sympy.Rational(22, 7) * sympy.integrate((rr * (hh - x) / hh) ** 2, (x, 0, hh))
            hemi_v = sympy.Rational(22, 7) * sympy.integrate(rr**2 - x**2, (x, 0, rr))
            return _ans(_sym(sympy.nsimplify(cone_v + hemi_v)))

        return Built(
            spec=_spec(scalar(key)[2], {"family": self.id, "r": r, "h": h}),
            answer=_ans(key),
            witness=scalar(key)[1],
            stem=pick(
                [
                    f"A toy is made of a cone placed on top of a hemisphere. Both have radius {r} cm and the cone is {h} cm tall. Find the volume of the toy in cm³. (Use π = 22/7.)",
                    f"A solid is a cone of height {h} cm joined to a hemisphere of radius {r} cm. The flat face of the hemisphere is the base of the cone. What is its total volume, in cm³? Take π = 22/7.",
                ],
                {"v": r + h},
            ),
            steps=[
                "The volume of the toy is the volume of the cone plus the volume of the hemisphere.",
                f"Cone: 1/3 × 22/7 × {r}² × {h} = {fstr(cone)}. Hemisphere: 2/3 × 22/7 × {r}³ = {fstr(hemi)}.",
                f"Add them: {fstr(cone)} + {fstr(hemi)} = {fstr(key)}. The volume is {fstr(key)} cm³.",
            ],
            hints=[
                pick(
                    [
                        "Split the toy into its two simple solids and deal with each one separately.",
                        "Ask what two solids make up the toy, and which formula goes with each.",
                        "Which parts of the toy can you see, and what shape is each part?",
                    ],
                    p,
                ),
                "One part needs one third of base times height. The other is half of the volume of the full ball with the same radius. Add the two volumes.",
                "Full method: cone volume is 1/3 × π × radius² × height. Hemisphere volume is 2/3 × π × radius³. Add the two. Do not use the full ball.",
            ],
            wrong=[(mc, _ans(v), fstr(v)) for mc, v in _whole_first(wrong)],
            key_text=fstr(key),
            tokens=[fstr(key)],
            difficulty=clamp_difficulty(0.55, r, h, steps=4),
            role="procedure",
            prediction="Which part of the toy do you expect to hold more, the cone or the hemisphere?",
            methods=_methods("surf_combo", closed, enum, sym, "combined_solid_volume"),
            slug=_slug(r, h),
            tags=[f"marks:{tpl['form']['marks']}", "steps:4"],
        )


# ---------------------------------------------------------------- 2. recasting a cylinder into cones


class Recast(Family):
    id = "surf_recast"

    def build(self, tpl: Mapping[str, Any], p: Mapping[str, Any]) -> Built:
        a, b, c, d = p["a"], p["b"], p["c"], p["d"]
        big = a * a * b  # volume of the cylinder divided by pi
        small = F(c * c * d, 3)  # volume of one cone divided by pi
        key = big / small
        if key.denominator != 1 or key < 2:
            raise IllPosed("count_not_a_whole_number")
        wrong = [
            ("MC.SURF.RECAST_CYLINDER_FOR_CONE", F(big, c * c * d)),
            ("MC.SURF.RECAST_NO_SQUARE", F(3 * a * b, c * d)),
            ("MC.SURF.RECAST_INVERTED", small / big),
            ("MC.SURF.RECAST_BASE_AREAS_ONLY", F(a * a, c * c)),
            ("MC.SURF.RECAST_HEIGHT_RATIO", F(b, d)),
        ]

        def closed(spec: Mapping[str, Any]) -> Any:
            m = spec["model"]
            return _ans(F(3 * m["a"] ** 2 * m["b"], m["c"] ** 2 * m["d"]))

        def enum(spec: Mapping[str, Any]) -> Any:
            m = spec["model"]
            left = F(22, 7) * m["a"] ** 2 * m["b"]
            piece = F(22, 7) * m["c"] ** 2 * m["d"] / 3
            count = 0
            while left >= piece:  # melt out one cone at a time
                left -= piece
                count += 1
            if left != 0:
                raise ValueError("not an exact number of cones")
            return _ans(F(count))

        def sym(spec: Mapping[str, Any]) -> Any:
            m = spec["model"]
            n = sympy.Symbol("n")
            sol = sympy.solve(
                sympy.Eq(
                    n * sympy.Rational(1, 3) * sympy.pi * m["c"] ** 2 * m["d"],
                    sympy.pi * m["a"] ** 2 * m["b"],
                ),
                n,
            )
            return _ans(_sym(sympy.Rational(sol[0])))

        return Built(
            spec=_spec(scalar(key)[2], {"family": self.id, "a": a, "b": b, "c": c, "d": d}),
            answer=_ans(key),
            witness=scalar(key)[1],
            stem=pick(
                [
                    f"A solid metal cylinder of radius {a} cm and height {b} cm is melted and recast into small cones, each of radius {c} cm and height {d} cm. How many cones are made?",
                    f"How many cones, each with base radius {c} cm and height {d} cm, can be made by melting a metal cylinder of radius {a} cm and height {b} cm? No metal is wasted.",
                ],
                {"v": a + b + c + d},
            ),
            steps=[
                "No metal is lost, so the volume of the cylinder equals the total volume of all the cones.",
                f"Cylinder: π × {a}² × {b}. One cone: 1/3 × π × {c}² × {d}. The π cancels when you divide.",
                f"Number of cones = ({a * a * b}) ÷ (1/3 × {c * c * d}) = {fstr(key)}.",
            ],
            hints=[
                pick(
                    [
                        "What stays the same when the metal is melted and made into new shapes?",
                        "Compare the volume of the big solid with the volume of one small solid.",
                        "Think about how many times one cone fits inside the cylinder's volume.",
                    ],
                    p,
                ),
                "Write the volume of the cylinder and the volume of one cone. Divide the first by the second, and let π cancel.",
                "Full method: cylinder volume is π × radius² × height. One cone is 1/3 of π × radius² × height. Divide the cylinder volume by the cone volume to get the number of cones.",
            ],
            wrong=[(mc, _ans(v), fstr(v)) for mc, v in _whole_first(wrong)],
            key_text=fstr(key),
            tokens=[fstr(key)],
            difficulty=clamp_difficulty(0.55, a, b, steps=4),
            role="procedure",
            prediction="Is one cone's volume bigger or smaller than the cylinder's, and roughly how many times over?",
            methods=_methods("surf_recast", closed, enum, sym, "volume_conservation"),
            slug=_slug(a, b, c, d),
            tags=[f"marks:{tpl['form']['marks']}", "steps:4"],
        )


# ---------------------------------------------------------------- 3. volume of a frustum


class Frustum(Family):
    id = "surf_frustum"

    def build(self, tpl: Mapping[str, Any], p: Mapping[str, Any]) -> Built:
        big, small, h = p["R"], p["r"], p["h"]
        if small >= big:
            raise IllPosed("top_radius_must_be_smaller")
        key = PI * h * (big * big + big * small + small * small) / 3
        _need_whole(key)
        wrong = [
            ("MC.SURF.FRUSTUM_CYLINDER", PI * big * big * h),
            ("MC.SURF.FRUSTUM_NO_THIRD", PI * h * (big * big + big * small + small * small)),
            ("MC.SURF.FRUSTUM_SQUARE_OF_SUM", PI * h * (big + small) ** 2 / 3),
            ("MC.SURF.FRUSTUM_NO_MIDDLE_TERM", PI * h * (big * big + small * small) / 3),
            ("MC.SURF.FRUSTUM_AVERAGE_RADIUS", PI * h * F(big + small, 2) ** 2),
        ]

        def closed(spec: Mapping[str, Any]) -> Any:
            m = spec["model"]
            rb, rs, hh = m["R"], m["r"], m["h"]
            return _ans(F(22, 7) * hh * (rb * rb + rb * rs + rs * rs) / 3)

        def enum(spec: Mapping[str, Any]) -> Any:
            m = spec["model"]
            rb, rs, hh = m["R"], m["r"], m["h"]
            full_h = F(hh * rb, rb - rs)  # height of the whole cone before the top was cut off
            whole = F(22, 7) * rb * rb * full_h / 3
            cut = F(22, 7) * rs * rs * (full_h - hh) / 3
            return _ans(whole - cut)

        def sym(spec: Mapping[str, Any]) -> Any:
            m = spec["model"]
            t = sympy.Symbol("t")
            rb, rs, hh = (sympy.Integer(m[k]) for k in ("R", "r", "h"))
            radius = rb + (rs - rb) * t / hh
            v = sympy.Rational(22, 7) * sympy.integrate(radius**2, (t, 0, hh))
            return _ans(_sym(sympy.nsimplify(v)))

        return Built(
            spec=_spec(scalar(key)[2], {"family": self.id, "R": big, "r": small, "h": h}),
            answer=_ans(key),
            witness=scalar(key)[1],
            stem=pick(
                [
                    f"A bucket is shaped like the frustum of a cone. Its top radius is {big} cm, its bottom radius is {small} cm and its height is {h} cm. Find its capacity in cm³. (Use π = 22/7.)",
                    f"The frustum of a cone has circular ends of radii {big} cm and {small} cm, and the distance between the ends is {h} cm. What is its volume, in cm³? Take π = 22/7.",
                ],
                {"v": big + small + h},
            ),
            steps=[
                "The volume of a frustum is 1/3 × π × height × (R² + R·r + r²), where R and r are the two radii.",
                f"Substitute: R² + R·r + r² = {big * big} + {big * small} + {small * small} = {big * big + big * small + small * small}.",
                f"Then 1/3 × 22/7 × {h} × {big * big + big * small + small * small} = {fstr(key)}. The capacity is {fstr(key)} cm³.",
            ],
            hints=[
                pick(
                    [
                        "Picture the frustum as a big cone with its pointed top cut off.",
                        "Which formula joins both radii and the height of the frustum?",
                        "Decide which radius is R and which is r before you substitute.",
                        "Think of the frustum as what remains when the top cone is cut off.",
                        "List the two radii and the height before you choose the formula.",
                    ],
                    p,
                ),
                "Work out R squared, R times r and r squared and add the three. Then multiply by π, by the height, and by one third.",
                "Full method: volume = 1/3 × π × height × (R² + R × r + r²). Do not drop the middle term, and remember the one third.",
            ],
            wrong=[(mc, _ans(v), fstr(v)) for mc, v in _whole_first(wrong)],
            key_text=fstr(key),
            tokens=[fstr(key)],
            difficulty=clamp_difficulty(0.6, big, small, steps=4),
            role="procedure",
            prediction="Is the frustum's volume more or less than the cylinder with the bigger radius and the same height?",
            methods=_methods("surf_frustum", closed, enum, sym, "frustum_volume"),
            slug=_slug(big, small, h),
            tags=[f"marks:{tpl['form']['marks']}", "steps:4"],
        )


SURF_FAMILIES: dict[str, Family] = {f.id: f for f in (ConeOnHemisphere(), Recast(), Frustum())}
