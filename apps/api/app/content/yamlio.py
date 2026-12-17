"""Reading YAML quickly.

`yaml.safe_load` uses PyYAML's pure-Python parser. The content folder holds thousands of small
YAML files, and that parser took about 27 ms a file (about 8 minutes to validate the folder on a
laptop). PyYAML ships a C parser (libyaml) that reads the same language about 11 times faster. It
is used when it is installed, and the pure-Python safe loader is the fallback, so results do not
depend on which one is present.
"""

from __future__ import annotations

from typing import Any

import yaml  # type: ignore[import-untyped]

_Loader: Any = getattr(yaml, "CSafeLoader", yaml.SafeLoader)


def safe_load(stream: str | bytes) -> Any:  # noqa: ANN401 - YAML can hold anything
    """Like yaml.safe_load, with the C parser when the platform has it."""
    return yaml.load(stream, Loader=_Loader)  # noqa: S506 - a safe loader, not the full one
