# ruff: noqa: E501
"""Triangles families (Class 10): the Pythagoras theorem and the areas of similar triangles.

Every answer is a whole number. Three independent LANE methods compute each answer from the
structured model: a closed form, a definition-level method (searching for the side, or comparing
unit squares), and SymPy. Two must agree before a stamp.
"""

from __future__ import annotations

from collections.abc import Mapping
from math import gcd, isqrt
from typing import Any

import sympy

from app.factory.lanes.maths.ap import _slug
from app.factory.lanes.maths.circ import _methods
from app.factory.lanes.maths.core import Built, Family, IllPosed, clamp_difficulty, pick
from app.factory.lanes.maths.realn import _ans, _build

TRIPLES = [
    (3, 4, 5),
    (5, 12, 13),
    (8, 15, 17),
    (7, 24, 25),
    (20, 21, 29),
    (9, 40, 41),
    (12, 35, 37),
]


# ---------------------------------------------------------------- 1. Pythagoras theorem


class Pythagoras(Family):
    id = "tri_pyth"

    def build(self, tpl: Mapping[str, Any], p: Mapping[str, Any]) -> Built:
        x, y, z = TRIPLES[p["tri"]]
        m = p["m"]
        x, y, z = x * m, y * m, z * m
        ask = p["ask"]
        if x * x + y * y != z * z:
            raise IllPosed("not_a_right_triangle")
        if ask == "hyp":
            key, known = z, (x, y)
            wrong = [
                ("MC.TRI.PYTH_NO_ROOT", z * z),
                ("MC.TRI.PYTH_SUM_OF_SIDES", x + y),
                ("MC.TRI.PYTH_DIFFERENCE", y - x),
                ("MC.TRI.PYTH_LONGER_LEG", y),
            ]
        else:
            key, known = x, (y, z)
            wrong = [
                ("MC.TRI.PYTH_NO_ROOT", x * x),
                ("MC.TRI.PYTH_ADDS_INSTEAD", isqrt(y * y + z * z)),
                ("MC.TRI.PYTH_SIDES_SUBTRACTED", z - y),
                ("MC.TRI.PYTH_HYPOTENUSE_GIVEN", z),
            ]
        wrong = [(mc, v) for mc, v in wrong if v > 0]

        def closed(spec: Mapping[str, Any]) -> Any:
            md = spec["model"]
            s1, s2 = md["known"]
            tot = s1 * s1 + s2 * s2 if md["ask"] == "hyp" else abs(s2 * s2 - s1 * s1)
            root = isqrt(tot)
            if root * root != tot:
                raise ValueError("not whole")
            return _ans(root)

        def enum(spec: Mapping[str, Any]) -> Any:
            md = spec["model"]
            s1, s2 = md["known"]
            target = s1 * s1 + s2 * s2 if md["ask"] == "hyp" else abs(s2 * s2 - s1 * s1)
            t = 0
            while t * t < target:  # try the sides one by one
                t += 1
            if t * t != target:
                raise ValueError("not whole")
            return _ans(t)

        def sym(spec: Mapping[str, Any]) -> Any:
            md = spec["model"]
            s1, s2 = md["known"]
            u = sympy.Symbol("u", positive=True)
            eq = (
                sympy.Eq(u**2, s1**2 + s2**2)
                if md["ask"] == "hyp"
                else sympy.Eq(u**2 + s1**2, s2**2)
            )
            return _ans(int(sympy.solve(eq, u)[0]))

        if ask == "hyp":
            stem = pick(
                [
                    f"In a right-angled triangle the two shorter sides are {x} cm and {y} cm. Find the length of the hypotenuse.",
                    f"A ladder leans against a wall. It reaches {y} m up the wall and its foot is {x} m from the wall. How long is the ladder?",
                ],
                {"v": x + y},
            )
            steps = [
                "In a right-angled triangle, hypotenuse² = (one side)² + (other side)².",
                f"{x}² + {y}² = {x * x} + {y * y} = {z * z}.",
                f"The hypotenuse is the square root of {z * z}, which is {z}.",
            ]
        else:
            stem = pick(
                [
                    f"In a right-angled triangle the hypotenuse is {z} cm and one other side is {y} cm. Find the third side.",
                    f"A {z} m ladder leans against a wall. The foot of the ladder is {y} m from the wall. How high up the wall does the ladder reach?",
                ],
                {"v": x + y},
            )
            steps = [
                "In a right-angled triangle, hypotenuse² = (one side)² + (other side)², so the missing side² = hypotenuse² − known side².",
                f"{z}² − {y}² = {z * z} − {y * y} = {x * x}.",
                f"The missing side is the square root of {x * x}, which is {x}.",
            ]
        return _build(
            self,
            tpl,
            p,
            key=key,
            model={"known": list(known), "ask": ask},
            wrong=wrong,
            stem=stem,
            steps=steps,
            hints=[
                pick(
                    [
                        "Decide first which of the three sides is the longest one, opposite the right angle.",
                        "Which of the sides do you already know, and which one are you looking for?",
                        "There is one rule that links the three sides of any right-angled triangle.",
                    ],
                    p,
                ),
                "Square the sides you know. Add them if you are looking for the longest side, and subtract them if you are looking for one of the shorter sides. Then take the square root.",
                "Full method: hypotenuse² = side1² + side2². Rearrange for the side you want, work out the number, then take its square root.",
            ],
            diff=clamp_difficulty(0.3 + (0.1 if ask != "hyp" else 0.0), p["tri"], m, steps=3),
            steps_n=3,
            prediction="Is the side you are finding longer or shorter than the sides you were given?",
            methods=_methods("tri_pyth", closed, enum, sym, "pythagoras_theorem"),
            slug=_slug(p["tri"], m, ask),
        )


# ---------------------------------------------------------------- 2. areas of similar triangles


class AreaRatio(Family):
    id = "tri_area"

    def build(self, tpl: Mapping[str, Any], p: Mapping[str, Any]) -> Built:
        m, n, k = p["m"], p["n"], p["k"]
        if m == n or gcd(m, n) != 1:
            raise IllPosed("ratio_must_be_in_lowest_terms_and_not_one_to_one")
        a1 = k * m * m
        key = k * n * n
        wrong = [
            ("MC.TRI.AREA_RATIO_NOT_SQUARED", k * m * n),
            (
                "MC.TRI.AREA_RATIO_INVERTED",
                k * m * m * m * m // (n * n) if (k * m**4) % (n * n) == 0 else 0,
            ),
            ("MC.TRI.AREA_ADDS_DIFFERENCE", a1 + n * n - m * m),
            ("MC.TRI.AREA_SAME_AS_FIRST", a1),
            ("MC.TRI.AREA_SIDE_FACTOR_ONLY", k * n),
        ]
        wrong = [(mc, v) for mc, v in wrong if v > 0]

        def closed(spec: Mapping[str, Any]) -> Any:
            md = spec["model"]
            return _ans(md["a1"] * md["n"] ** 2 // md["m"] ** 2)

        def enum(spec: Mapping[str, Any]) -> Any:
            md = spec["model"]
            unit = md["a1"] // (md["m"] * md["m"])  # the area of one small square of the scale grid
            count = 0
            for _ in range(md["n"]):  # an n-by-n grid of such squares
                for _ in range(md["n"]):
                    count += unit
            return _ans(count)

        def sym(spec: Mapping[str, Any]) -> Any:
            md = spec["model"]
            s = sympy.Symbol("s", positive=True)
            area2 = sympy.solve(sympy.Eq(s / md["a1"], sympy.Rational(md["n"], md["m"]) ** 2), s)[0]
            return _ans(int(area2))

        return _build(
            self,
            tpl,
            p,
            key=key,
            model={"a1": a1, "m": m, "n": n},
            wrong=wrong,
            stem=pick(
                [
                    f"Triangles ABC and PQR are similar. The sides AB and PQ are in the ratio {m} : {n}. The area of triangle ABC is {a1} cm². Find the area of triangle PQR.",
                    f"Two similar triangles have corresponding sides in the ratio {m} : {n}. The smaller-ratio triangle has area {a1} cm². What is the area of the other triangle, in cm²?",
                ],
                {"v": a1 + n},
            ),
            steps=[
                "For similar triangles, the ratio of the areas is the SQUARE of the ratio of corresponding sides.",
                f"Area ratio = {m}² : {n}² = {m * m} : {n * n}. So area of PQR = {a1} × {n * n} ÷ {m * m}.",
                f"{a1} ÷ {m * m} = {k}, and {k} × {n * n} = {key}. The area is {key} cm².",
            ],
            hints=[
                pick(
                    [
                        "Remember how lengths and areas scale when the shape is enlarged.",
                        "If every side gets longer by the same factor, what happens to the area?",
                        "The area depends on two lengths, not one.",
                    ],
                    p,
                ),
                "Square the side ratio first. That gives the scale factor for areas, which you apply to the area you know.",
                "Full method: first area ÷ second area = (first side ÷ second side)². Put in the known values and solve for the unknown one.",
            ],
            diff=clamp_difficulty(0.4, m, n, steps=3),
            steps_n=3,
            prediction="Is the second triangle bigger or smaller than the first, and by how much more than the side ratio suggests?",
            methods=_methods("tri_area", closed, enum, sym, "area_ratio_similar"),
            slug=_slug(m, n, k),
        )


TRI_FAMILIES: dict[str, Family] = {f.id: f for f in (Pythagoras(), AreaRatio())}
