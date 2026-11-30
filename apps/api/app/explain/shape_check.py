"""The checker for a model-written 3D shape: pure, deterministic, never repairs anything.

Same rules as apps/web/lib/jarvis/scene/shape/validate.ts. Change both together.

A shape is data only (a tree of numbers). `validate_shape` hands back a clean, normalised copy
(only known keys) or a list of plain-English errors that say where the problem is and what is
allowed, so a model can be asked to repair its own output from them. The mesher is not ported:
the device builds the mesh and checks that itself.
"""

from __future__ import annotations

import json
import math
import re
from typing import Any

NODE_KINDS = (
    "sphere",
    "box",
    "capsule",
    "cylinder",
    "cone",
    "torus",
    "ellipsoid",
    "union",
    "subtract",
    "intersect",
    "smoothUnion",
    "move",
    "rotate",
    "scale",
    "lathe",
    "sweep",
    "taper",
    "bend",
    "twist",
)
COLOR_ROLES = (
    "accent",
    "warning",
    "teal",
    "info",
    "danger",
    "neutral",
    "metal",
    "glass",
    "bone",
    "tissue",
)

# shape/types.ts SHAPE_LIMITS
MAX_NODES = 64
MAX_DEPTH = 8
MAX_CHILDREN = 16
MAX_PROFILE_POINTS = 24
MIN_PROFILE_POINTS = 3
MAX_PATH_POINTS = 24
MIN_PATH_POINTS = 2
COORD = 20
SIZE_MIN = 0.01
SIZE_MAX = 20
SCALE_MIN = 0.05
SCALE_MAX = 20
BLEND_MIN = 0.01
BLEND_MAX = 5
TAPER_MAX = 0.8
BEND_MAX = 2
TWIST_MAX = 2
ANGLE_MAX = 360
MAX_COMPONENTS = 8
PART_ID = re.compile(r"^[a-z][a-z0-9-]{0,31}$")
MAX_ERRORS = 40

_KEYS: dict[str, tuple[str, ...]] = {
    "sphere": ("r",),
    "box": ("size",),
    "capsule": ("r", "h"),
    "cylinder": ("r", "h"),
    "cone": ("r", "h"),
    "torus": ("R", "r"),
    "ellipsoid": ("radii",),
    "union": ("children",),
    "subtract": ("base", "cut"),
    "intersect": ("children",),
    "smoothUnion": ("k", "children"),
    "move": ("by", "child"),
    "rotate": ("deg", "child"),
    "scale": ("by", "child"),
    "lathe": ("profile",),
    "sweep": ("points",),
    "taper": ("amount", "child"),
    "bend": ("amount", "child"),
    "twist": ("amount", "child"),
}

_MISSING = object()


class _Ctx:
    def __init__(self) -> None:
        self.errors: list[str] = []
        self.nodes = 0

    def err(self, path: str, msg: str) -> None:
        if len(self.errors) < MAX_ERRORS:
            self.errors.append(f"{path}: {msg}")


def _type_name(v: Any) -> str:
    if v is _MISSING:
        return "missing"
    if isinstance(v, list):
        return "a list"
    if isinstance(v, bool):
        return "a boolean"
    if isinstance(v, str):
        return "text"
    return "an object" if isinstance(v, dict) else "empty"


def _is_number(v: Any) -> bool:
    return isinstance(v, int | float) and not isinstance(v, bool)


def _num(c: _Ctx, path: str, v: Any, lo: float, hi: float, what: str) -> float:
    if not _is_number(v):
        c.err(path, f"{what} must be a number, but it is {_type_name(v)}.")
        return min(hi, max(lo, 1))
    if not math.isfinite(v):
        c.err(path, f"{what} must be a finite number (not NaN or Infinity).")
        return min(hi, max(lo, 1))
    if v < lo or v > hi:
        c.err(path, f"{what} is {v}, which is outside the allowed range {lo} to {hi}.")
        return min(hi, max(lo, v))
    return v


def _vec(c: _Ctx, path: str, v: Any, n: int, lo: float, hi: float, what: str) -> list[float]:
    if not isinstance(v, list) or len(v) != n:
        c.err(path, f"{what} must be a list of exactly {n} numbers.")
        return [min(hi, max(lo, 1))] * n
    return [_num(c, f"{path}[{i}]", x, lo, hi, f"{what} entry {i}") for i, x in enumerate(v)]


def _unknown_keys(c: _Ctx, path: str, o: dict[str, Any], allowed: tuple[str, ...]) -> None:
    for k in o:
        if k not in allowed:
            c.err(path, f'unknown key "{k}" (allowed for this kind: {", ".join(allowed)}).')


def _crosses(a: list[float], b: list[float], c: list[float], d: list[float]) -> bool:
    """Do segments ab and cd properly cross (not just touch at an end)?"""

    def o(p: list[float], q: list[float], r: list[float]) -> float:
        return (q[0] - p[0]) * (r[1] - p[1]) - (q[1] - p[1]) * (r[0] - p[0])

    d1, d2, d3, d4 = o(c, d, a), o(c, d, b), o(a, b, c), o(a, b, d)
    e = 1e-9
    return ((d1 > e and d2 < -e) or (d1 < -e and d2 > e)) and (
        (d3 > e and d4 < -e) or (d3 < -e and d4 > e)
    )


def _node(c: _Ctx, path: str, v: Any, depth: int) -> dict[str, Any] | None:
    if not isinstance(v, dict):
        c.err(path, 'must be an object with a "kind".')
        return None
    c.nodes += 1
    if c.nodes == MAX_NODES + 1:
        c.err(path, f"too many nodes: the limit is {MAX_NODES} in total.")
    if depth > MAX_DEPTH:
        c.err(path, f"nested too deep: the limit is {MAX_DEPTH} levels.")
        return None
    kind = v.get("kind")
    if not isinstance(kind, str) or kind not in NODE_KINDS:
        shown = json.dumps(kind)[:40] if kind is not None else "null"
        c.err(path, f"unknown kind {shown}. Allowed kinds: {', '.join(NODE_KINDS)}.")
        return None
    _unknown_keys(c, path, v, ("kind", "part", "colorRole", *_KEYS[kind]))

    out: dict[str, Any] = {"kind": kind}
    if "part" in v:
        part = v["part"]
        if not isinstance(part, str) or not PART_ID.match(part):
            c.err(
                f"{path}.part",
                "must be 1 to 32 characters: lower case letters, digits and dashes, starting "
                'with a letter (for example "left-ventricle").',
            )
        else:
            out["part"] = part
    if "colorRole" in v:
        role = v["colorRole"]
        if not isinstance(role, str) or role not in COLOR_ROLES:
            c.err(f"{path}.colorRole", f"must be one of: {', '.join(COLOR_ROLES)}.")
        else:
            out["colorRole"] = role

    def get(key: str) -> Any:
        return v.get(key, _MISSING)

    def size(key: str, what: str) -> float:
        return _num(c, f"{path}.{key}", get(key), SIZE_MIN, SIZE_MAX, what)

    def child(key: str) -> dict[str, Any] | None:
        return _node(c, f"{path}.{key}", get(key), depth + 1)

    def nodes(key: str) -> list[dict[str, Any] | None]:
        raw = get(key)
        if not isinstance(raw, list):
            c.err(f"{path}.{key}", "must be a list of nodes.")
            return []
        if len(raw) < 1 or len(raw) > MAX_CHILDREN:
            c.err(
                f"{path}.{key}",
                f"must hold 1 to {MAX_CHILDREN} nodes, but holds {len(raw)}.",
            )
        return [
            _node(c, f"{path}.{key}[{i}]", x, depth + 1) for i, x in enumerate(raw[:MAX_CHILDREN])
        ]

    if kind == "sphere":
        out["r"] = size("r", "radius r")
    elif kind == "box":
        out["size"] = _vec(c, f"{path}.size", get("size"), 3, SIZE_MIN, SIZE_MAX, "size")
    elif kind in ("capsule", "cylinder", "cone"):
        out["r"] = size("r", "radius r")
        out["h"] = size("h", "height h")
    elif kind == "torus":
        out["R"] = size("R", "ring radius R")
        out["r"] = size("r", "tube radius r")
    elif kind == "ellipsoid":
        out["radii"] = _vec(c, f"{path}.radii", get("radii"), 3, SIZE_MIN, SIZE_MAX, "radii")
    elif kind in ("union", "intersect"):
        out["children"] = nodes("children")
    elif kind == "smoothUnion":
        out["k"] = _num(c, f"{path}.k", get("k"), BLEND_MIN, BLEND_MAX, "blend k")
        out["children"] = nodes("children")
    elif kind == "subtract":
        out["base"] = child("base")
        out["cut"] = child("cut")
    elif kind == "move":
        out["by"] = _vec(c, f"{path}.by", get("by"), 3, -COORD, COORD, "offset by")
        out["child"] = child("child")
    elif kind == "rotate":
        out["deg"] = _vec(c, f"{path}.deg", get("deg"), 3, -ANGLE_MAX, ANGLE_MAX, "angles deg")
        out["child"] = child("child")
    elif kind == "scale":
        by = get("by")
        if isinstance(by, list):
            out["by"] = _vec(c, f"{path}.by", by, 3, SCALE_MIN, SCALE_MAX, "scale by")
        else:
            out["by"] = _num(c, f"{path}.by", by, SCALE_MIN, SCALE_MAX, "scale by")
        out["child"] = child("child")
    elif kind == "taper":
        out["amount"] = _num(
            c, f"{path}.amount", get("amount"), -TAPER_MAX, TAPER_MAX, "taper amount"
        )
        out["child"] = child("child")
    elif kind == "bend":
        out["amount"] = _num(c, f"{path}.amount", get("amount"), -BEND_MAX, BEND_MAX, "bend amount")
        out["child"] = child("child")
    elif kind == "twist":
        out["amount"] = _num(
            c, f"{path}.amount", get("amount"), -TWIST_MAX, TWIST_MAX, "twist amount"
        )
        out["child"] = child("child")
    elif kind == "lathe":
        out["profile"] = _lathe(c, f"{path}.profile", get("profile"))
    elif kind == "sweep":
        out["points"] = _sweep(c, f"{path}.points", get("points"))
    return out


def _lathe(c: _Ctx, path: str, raw: Any) -> list[list[float]]:
    if not isinstance(raw, list):
        c.err(path, "must be a list of [r, y] points.")
        return []
    if len(raw) < MIN_PROFILE_POINTS or len(raw) > MAX_PROFILE_POINTS:
        c.err(
            path,
            f"must hold {MIN_PROFILE_POINTS} to {MAX_PROFILE_POINTS} points, but holds {len(raw)}.",
        )
    pts: list[list[float]] = []
    for i, p in enumerate(raw[:MAX_PROFILE_POINTS]):
        v = _vec(c, f"{path}[{i}]", p, 2, -COORD, COORD, "point [r, y]")
        if v[0] < 0:
            c.err(
                f"{path}[{i}]",
                f"r is {v[0]} but r is the distance from the spin axis and cannot be negative.",
            )
        pts.append([v[0], v[1]])
    n = len(pts)
    if n < 3:
        return pts
    if all(p[0] <= 0 for p in pts):
        c.err(
            path,
            "every point sits on the axis (r is 0), so there is nothing to spin. "
            "Give some points r above 0.",
        )
    for i in range(n):
        a, b = pts[i], pts[(i + 1) % n]
        if math.hypot(a[0] - b[0], a[1] - b[1]) < 1e-4:
            c.err(path, f"points {i} and {(i + 1) % n} are the same spot. Remove the repeat.")
    area = 0.0
    for i in range(n):
        a, b = pts[i], pts[(i + 1) % n]
        area += a[0] * b[1] - b[0] * a[1]
    if abs(area) / 2 < 1e-4:
        c.err(
            path, "the outline encloses no area (the points lie on one line). Give it some width."
        )
    for i in range(n):
        for j in range(i + 2, n):
            if i == 0 and j == n - 1:
                continue  # neighbours through the closing edge
            if _crosses(pts[i], pts[(i + 1) % n], pts[j], pts[(j + 1) % n]):
                c.err(
                    path,
                    f"the outline crosses itself (segment {i} to {i + 1} cuts segment {j} to "
                    f"{(j + 1) % n}). Reorder the points so they go round once.",
                )
                return pts
    return pts


def _sweep(c: _Ctx, path: str, raw: Any) -> list[list[float]]:
    if not isinstance(raw, list):
        c.err(path, "must be a list of [x, y, z, radius] points.")
        return []
    if len(raw) < MIN_PATH_POINTS or len(raw) > MAX_PATH_POINTS:
        c.err(
            path, f"must hold {MIN_PATH_POINTS} to {MAX_PATH_POINTS} points, but holds {len(raw)}."
        )
    pts: list[list[float]] = []
    for i, p in enumerate(raw[:MAX_PATH_POINTS]):
        if not isinstance(p, list) or len(p) != 4:
            c.err(f"{path}[{i}]", "must be [x, y, z, radius], four numbers.")
            pts.append([0, 0, 0, 1])
            continue
        xyz = [_num(c, f"{path}[{i}][{j}]", p[j], -COORD, COORD, "coordinate") for j in range(3)]
        r = _num(c, f"{path}[{i}][3]", p[3], SIZE_MIN, SIZE_MAX, "tube radius")
        pts.append([xyz[0], xyz[1], xyz[2], r])
    for i in range(1, len(pts)):
        d = math.dist(pts[i][:3], pts[i - 1][:3])
        if d < 1e-3:
            c.err(
                path,
                f"points {i - 1} and {i} are in the same place, so the path has no length "
                "there. Move one.",
            )
    return pts


def _children_of(n: dict[str, Any]) -> list[dict[str, Any]]:
    out: list[dict[str, Any]] = []
    kids = n.get("children")
    if isinstance(kids, list):
        out.extend(k for k in kids if isinstance(k, dict))
    for key in ("base", "cut", "child"):
        if isinstance(n.get(key), dict):
            out.append(n[key])
    return out


def validate_shape(value: Any) -> tuple[dict[str, Any] | None, list[str]]:
    """A clean copy of the shape and no errors, or None and plain-English errors with paths."""
    c = _Ctx()
    if not isinstance(value, dict):
        return None, ["spec: must be an object with version, root and optional name."]
    _unknown_keys(c, "spec", value, ("version", "name", "expectComponents", "root"))
    version = value.get("version")
    if version != 1 or isinstance(version, bool):
        c.err("spec.version", "must be the number 1.")
    out: dict[str, Any] = {"version": 1}
    if "name" in value:
        name = value["name"]
        if not isinstance(name, str) or len(name) > 60:
            c.err("spec.name", "must be text of at most 60 characters.")
        else:
            out["name"] = name
    if "expectComponents" in value:
        n = _num(
            c,
            "spec.expectComponents",
            value["expectComponents"],
            1,
            MAX_COMPONENTS,
            "expectComponents",
        )
        if n != int(n):
            c.err("spec.expectComponents", "must be a whole number.")
        out["expectComponents"] = n
    root = _node(c, "spec.root", value.get("root"), 1)
    out["root"] = root

    # a part name may be used by several nodes, but it must keep one colour role
    roles: dict[str, str] = {}

    def walk(n: dict[str, Any]) -> None:
        part, role = n.get("part"), n.get("colorRole")
        if part and role:
            prev = roles.get(part)
            if prev and prev != role:
                c.err(
                    "spec",
                    f'part "{part}" is given two different colour roles ({prev} and {role}). '
                    "Use one.",
                )
            roles[part] = role
        for kid in _children_of(n):
            walk(kid)

    if root:
        walk(root)
    if c.errors:
        return None, c.errors
    return out, []


def declared_parts(spec: dict[str, Any]) -> list[str]:
    """Every distinct part id in a spec, in the order a depth-first walk first meets them."""
    seen: list[str] = []

    def walk(n: dict[str, Any]) -> None:
        part = n.get("part")
        if part and part not in seen:
            seen.append(part)
        for kid in _children_of(n):
            walk(kid)

    root = spec.get("root")
    if isinstance(root, dict):
        walk(root)
    return seen
