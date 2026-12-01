"""Ready-made 3D objects a scene may name instead of writing a shape.

The list is one shared file, `packages/shared/fixtures/scene_objects/objects.json`: object id to
its part ids. The web app's object registry (`objects-procedural.ts`) is tested against the same
file, so the two cannot drift apart.
"""

from __future__ import annotations

import json
from functools import lru_cache
from pathlib import Path

_FILE = (
    Path(__file__).resolve().parents[4]
    / "packages"
    / "shared"
    / "fixtures"
    / "scene_objects"
    / "objects.json"
)


@lru_cache(maxsize=1)
def ready_objects() -> dict[str, tuple[str, ...]]:
    """Object id to its part ids, in a fixed order."""
    raw = json.loads(_FILE.read_text(encoding="utf-8"))
    return {oid: tuple(parts) for oid, parts in raw.items()}
