# ruff: noqa: E501
"""Coordinate geometry families (Class 10): distance, section formula, area of a triangle.

Each item is built backward from the answer (a Pythagorean triple, an integer step along a segment,
or two integer shears of a base-and-height triangle), so the numbers are whole and the answer is
unique. The answer is a single number, so the kernel model is the linear equation `u - v = 0`.
Three independent LANE methods compute it from the structured model: a closed form, a definition-level
enumeration, and SymPy geometry. Two must agree before a stamp.
"""

from __future__ import annotations

from collections.abc import Mapping
from fractions import Fraction
from math import isqrt
from typing import Any

import sympy
from sympy.geometry import Point, Triangle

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
TRIPLES = [(3, 4, 5), (6, 8, 10), (5, 12, 13), (8, 15, 17), (7, 24, 25), (9, 12, 15)]


def _spec(lhs: list[Any], model: dict[str, Any]) -> dict[str, Any]:
    return {"domain": "algebra", "kind": "polynomial", "lhs": lhs, "model": model}


def _ans(v: Fraction) -> dict[str, Any]:
    return scalar(v)[0]


def _pt(p: list[int] | tuple[int, int]) -> str:
    return f"({p[0]}, {p[1]})"


def _methods(prefix: str, closed: Any, enum: Any, sym: Any, tech: str) -> list[FnMethod]:
    return [
        FnMethod(f"maths.{prefix}.closed", "closed_form", tech, closed),
        FnMethod(f"maths.{prefix}.enumeration", "enumeration", tech, enum),
        FnMethod(f"maths.{prefix}.sympy", "sympy.geometry", "", sym),
    ]


# ---------------------------------------------------------------- 1. distance between two points


class Distance(Family):
    id = "coord_dist"

    def build(self, tpl: Mapping[str, Any], p: Mapping[str, Any]) -> Built:
        dx, dy, h = TRIPLES[p["tri"]]
        if p["swap"]:
            dx, dy = dy, dx
        x1, y1 = p["x1"], p["y1"]
        x2, y2 = x1 + p["sx"] * dx, y1 + p["sy"] * dy
        a_pt, b_pt = [x1, y1], [x2, y2]
        wrong = [
            ("MC.COORD.DIST_NO_ROOT", F(h * h)),
            ("MC.COORD.DIST_ADD_LEGS", F(dx + dy)),
            ("MC.COORD.DIST_ONE_DIFFERENCE", F(max(dx, dy))),
            ("MC.COORD.DIST_SUM_OF_COORDS", F(abs(x1 + x2) + abs(y1 + y2))),
        ]

        def closed(spec: Mapping[str, Any]) -> Any:
            (ax, ay), (bx, by) = spec["model"]["p"], spec["model"]["q"]
            total = (bx - ax) ** 2 + (by - ay) ** 2
            root = isqrt(total)
            if root * root != total:
                raise ValueError("not a whole distance")
            return _ans(F(root))

        def enum(spec: Mapping[str, Any]) -> Any:
            (ax, ay), (bx, by) = spec["model"]["p"], spec["model"]["q"]
            total = abs(bx - ax) ** 2 + abs(by - ay) ** 2
            d = 0
            while d * d < total:
                d += 1
            if d * d != total:
                raise ValueError("not a whole distance")
            return _ans(F(d))

        def sym(spec: Mapping[str, Any]) -> Any:
            (ax, ay), (bx, by) = spec["model"]["p"], spec["model"]["q"]
            d = sympy.nsimplify(Point(ax, ay).distance(Point(bx, by)))
            if not d.is_Integer:
                raise ValueError("not a whole distance")
            return _ans(F(int(d)))

        return Built(
            spec=_spec(scalar(F(h))[2], {"family": self.id, "p": a_pt, "q": b_pt}),
            answer=_ans(F(h)),
            witness=scalar(F(h))[1],
            stem=pick(
                [
                    f"Find the distance between the points P{_pt(a_pt)} and Q{_pt(b_pt)}.",
                    f"What is the distance from P{_pt(a_pt)} to Q{_pt(b_pt)}?",
                    f"The points P{_pt(a_pt)} and Q{_pt(b_pt)} are joined by a straight segment. How long is PQ?",
                ],
                {"v": x1 + y1 + h},
            ),
            steps=[
                "The distance formula comes from the right triangle whose legs are the horizontal and vertical gaps.",
                f"The horizontal gap is |{x2} - ({x1})| = {dx if p['swap'] == 0 else dy} and the vertical gap is |{y2} - ({y1})| = {dy if p['swap'] == 0 else dx}.",
                f"Add the squares of the gaps: {dx}² + {dy}² = {h * h}. The distance is the square root, {h}.",
            ],
            hints=[
                pick(
                    [
                        "Find how far apart the points are along the x direction and along the y direction.",
                        "Think of the segment as the longest side of the right triangle formed by the two gaps.",
                        "Subtract the x values and subtract the y values first.",
                    ],
                    p,
                ),
                "Square each gap, add the two squares, and then take the square root of the total. "
                "Do not forget the last step.",
                "Full method: find the horizontal gap and the vertical gap, square both, add them, "
                "and take the square root. The sign of a gap does not matter once it is squared.",
            ],
            wrong=[(mc, _ans(v), fstr(v)) for mc, v in wrong],
            key_text=str(h),
            tokens=[str(h)],
            difficulty=clamp_difficulty(0.2, x1, y1, steps=3),
            role="procedure",
            prediction="Which is longer, the horizontal gap or the vertical gap, and is the answer bigger than both?",
            methods=_methods("coord_dist", closed, enum, sym, "distance_formula"),
            slug=_slug(p["tri"], p["swap"], p["sx"], p["sy"], x1, y1),
            tags=[f"marks:{tpl['form']['marks']}", "steps:3"],
        )


# ---------------------------------------------------------------- 2. section formula


class Section(Family):
    id = "coord_section"

    def build(self, tpl: Mapping[str, Any], p: Mapping[str, Any]) -> Built:
        m, n, u, w, x1, y1, ask = p["m"], p["n"], p["u"], p["w"], p["x1"], p["y1"], p["ask"]
        if m == n:
            raise IllPosed("ratio_must_not_be_equal")
        total = m + n
        a_pt, b_pt = [x1, y1], [x1 + total * u, y1 + total * w]
        k = (u, 0) if ask == "x" else (w, 0)  # step along the asked axis
        start = x1 if ask == "x" else y1
        step = u if ask == "x" else w
        other_start, other_step = (y1, w) if ask == "x" else (x1, u)
        key = F(start + m * step)
        end = start + total * step
        wrong = [
            ("MC.COORD.SEC_RATIO_SWAPPED", F(start + n * step)),
            ("MC.COORD.SEC_MIDPOINT", F(start + end, 2)),
            ("MC.COORD.SEC_NOT_DIVIDED", F(m * end + n * start)),
            ("MC.COORD.SEC_OTHER_COORDINATE", F(other_start + m * other_step)),
            ("MC.COORD.SEC_ONE_PART", F(start + step)),
        ]
        del k

        def closed(spec: Mapping[str, Any]) -> Any:
            md = spec["model"]
            (ax, ay), (bx, by) = md["a"], md["b"]
            mm, nn = md["m"], md["n"]
            val = F(
                mm * (bx if md["ask"] == "x" else by) + nn * (ax if md["ask"] == "x" else ay),
                mm + nn,
            )
            return _ans(val)

        def enum(spec: Mapping[str, Any]) -> Any:
            md = spec["model"]
            (ax, ay), (bx, by) = md["a"], md["b"]
            parts = md["m"] + md["n"]
            pts = [
                (F(ax) + F(bx - ax, parts) * i, F(ay) + F(by - ay, parts) * i)
                for i in range(parts + 1)
            ]
            px, py = pts[md["m"]]
            return _ans(px if md["ask"] == "x" else py)

        def sym(spec: Mapping[str, Any]) -> Any:
            md = spec["model"]
            a, b = Point(*md["a"]), Point(*md["b"])
            r = sympy.Rational(md["m"], md["m"] + md["n"])
            pt = a + (b - a) * r
            val = pt.x if md["ask"] == "x" else pt.y
            return _ans(F(int(val.p), int(val.q)))

        coord = "x" if ask == "x" else "y"
        return Built(
            spec=_spec(
                scalar(key)[2],
                {"family": self.id, "a": a_pt, "b": b_pt, "m": m, "n": n, "ask": ask},
            ),
            answer=_ans(key),
            witness=scalar(key)[1],
            stem=pick(
                [
                    f"The point P divides the segment joining A{_pt(a_pt)} and B{_pt(b_pt)} internally in the ratio {m} : {n}. Find the {coord}-coordinate of P.",
                    f"A{_pt(a_pt)} and B{_pt(b_pt)} are two points. A point P on AB satisfies AP : PB = {m} : {n}. What is the {coord}-coordinate of P?",
                ],
                {"v": x1 + y1 + m + n},
            ),
            steps=[
                f"For a point that divides AB in the ratio {m} : {n}, multiply each end by the OTHER part of the ratio: P has {coord} = ({m} × {end} + {n} × {start}) / ({m} + {n}).",
                f"Work out the top: {m} × {end} + {n} × {start} = {m * end + n * start}. The bottom is {total}.",
                f"Divide: {m * end + n * start} / {total} = {fstr(key)}. The {coord}-coordinate of P is {fstr(key)}.",
            ],
            hints=[
                pick(
                    [
                        "Divide the segment into equal parts, as many parts as the two numbers in the ratio add up to.",
                        "Which end of the segment is P closer to? That tells you which way the answer should lean.",
                        "Imagine walking from the first end to the second end in equal steps. How many steps are there in all?",
                    ],
                    p,
                ),
                "The first number of the ratio goes with the far end of the segment. "
                "Multiply each end by the other part of the ratio, add, and divide by the total number of parts.",
                "Full method: use the section formula for the asked coordinate, multiplying the second end "
                "by the first part and the first end by the second part, then divide by the sum of the parts. "
                "Check that your answer lies between the two ends.",
            ],
            wrong=[(mc, _ans(v), fstr(v)) for mc, v in wrong],
            key_text=fstr(key),
            tokens=[fstr(key)],
            difficulty=clamp_difficulty(0.35, x1, y1, steps=3),
            role="procedure",
            prediction="Is P nearer to A or to B, and so is the answer nearer to the first value or the second?",
            methods=_methods("coord_section", closed, enum, sym, "section_formula"),
            slug=_slug(m, n, u, w, x1, y1, ask),
            tags=[f"marks:{tpl['form']['marks']}", "steps:3"],
        )


# ---------------------------------------------------------------- 3. area of a triangle


class TriangleArea(Family):
    id = "coord_area"

    def build(self, tpl: Mapping[str, Any], p: Mapping[str, Any]) -> Built:
        b, h, s, k, j, x0, y0, flip = (p[q] for q in ("b", "h", "s", "k", "j", "x0", "y0", "flip"))
        if (b * h) % 2:
            raise IllPosed("area_must_be_a_whole_number")

        def move(
            x: int, y: int
        ) -> list[int]:  # two integer shears keep the area, so no side is axis-aligned
            x, y = x + k * y, y
            return [x0 + x, y0 + y + j * x]

        pts = [move(0, 0), move(b, 0), move(s, h)]
        if flip:
            pts[1], pts[2] = pts[2], pts[1]
        area = F(b * h, 2)
        (x1, y1), (x2, y2), (x3, y3) = pts
        det = x1 * (y2 - y3) + x2 * (y3 - y1) + x3 * (y1 - y2)
        if abs(det) != b * h:
            raise IllPosed("shear_changed_the_area")
        wrong = [
            ("MC.COORD.AREA_NO_HALF", F(abs(det))),
            ("MC.COORD.AREA_SIGN_KEPT", F(det, 2) if det < 0 else F(-det, 2)),
            ("MC.COORD.AREA_ONE_TERM_DROPPED", F(abs(x1 * (y2 - y3) + x2 * (y3 - y1)), 2)),
            (
                "MC.COORD.AREA_COORDS_MIXED",
                F(abs(x1 * (y2 - y3) + x2 * (y1 - y3) + x3 * (y1 - y2)), 2),
            ),
        ]

        def closed(spec: Mapping[str, Any]) -> Any:
            (ax, ay), (bx, by), (cx, cy) = spec["model"]["pts"]
            return _ans(F(abs(ax * (by - cy) + bx * (cy - ay) + cx * (ay - by)), 2))

        def enum(spec: Mapping[str, Any]) -> Any:
            (ax, ay), (bx, by), (cx, cy) = spec["model"]["pts"]
            cross = (bx - ax) * (cy - ay) - (cx - ax) * (by - ay)  # shoelace by vectors from A
            return _ans(F(abs(cross), 2))

        def sym(spec: Mapping[str, Any]) -> Any:
            tri = Triangle(*[Point(*q) for q in spec["model"]["pts"]])
            val = sympy.nsimplify(abs(tri.area))
            return _ans(F(int(val.p), int(val.q)))

        return Built(
            spec=_spec(scalar(area)[2], {"family": self.id, "pts": pts}),
            answer=_ans(area),
            witness=scalar(area)[1],
            stem=pick(
                [
                    f"Find the area, in square units, of the triangle with vertices A{_pt(pts[0])}, B{_pt(pts[1])} and C{_pt(pts[2])}.",
                    f"A triangle has its corners at A{_pt(pts[0])}, B{_pt(pts[1])} and C{_pt(pts[2])}. What is its area in square units?",
                ],
                {"v": x0 + y0 + b + h},
            ),
            steps=[
                "Use the area formula: half of the absolute value of x1(y2 - y3) + x2(y3 - y1) + x3(y1 - y2).",
                f"Substitute: {x1}({y2} - ({y3})) + {x2}({y3} - ({y1})) + {x3}({y1} - ({y2})) = {det}.",
                f"Take the absolute value and halve it: |{det}| / 2 = {fstr(area)}. The area is {fstr(area)} square units.",
            ],
            hints=[
                pick(
                    [
                        "An area can never be negative, so decide what to do if your first total comes out below zero.",
                        "Write the three corners in order and use the formula that needs only their coordinates.",
                        "Start from the area formula for triangles given by their three corners.",
                    ],
                    p,
                ),
                "Put each x value next to the difference of the other two y values, add the three terms, "
                "and then take the absolute value and halve it.",
                "Full method: compute x1(y2 - y3) + x2(y3 - y1) + x3(y1 - y2), ignore any minus sign, "
                "and halve the result. Do not forget the half.",
            ],
            wrong=[(mc, _ans(v), fstr(v)) for mc, v in wrong],
            key_text=fstr(area),
            tokens=[fstr(area)],
            difficulty=clamp_difficulty(0.45, x0, y0, steps=4),
            role="procedure",
            prediction="Roughly how big is the box around the three corners, and is the triangle smaller than that box?",
            methods=_methods("coord_area", closed, enum, sym, "area_formula"),
            slug=_slug(b, h, s, k, j, x0, y0, flip),
            tags=[f"marks:{tpl['form']['marks']}", "steps:4"],
        )


COORD_FAMILIES: dict[str, Family] = {f.id: f for f in (Distance(), Section(), TriangleArea())}
