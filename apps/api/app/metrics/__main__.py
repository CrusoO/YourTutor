import argparse
import json
import sys
from datetime import date

from app.db.session import session_factory
from app.metrics.baseline import DEFAULT_SESSION_TYPE, baseline_metrics, render_table
from app.metrics.improve import DEFAULT_FLOOR, improve_report
from app.metrics.improve import render_table as render_improve
from app.metrics.pilot import pilot_metrics


def _baseline(argv: list[str]) -> int:
    parser = argparse.ArgumentParser(prog="python -m app.metrics baseline")
    parser.add_argument("--since", required=True, type=date.fromisoformat)
    parser.add_argument("--until", required=True, type=date.fromisoformat)
    parser.add_argument("--session-type", default=DEFAULT_SESSION_TYPE, help="or 'all'")
    parser.add_argument("--json", action="store_true")
    args = parser.parse_args(argv)
    if args.until < args.since:
        print("--until must not be before --since", file=sys.stderr)
        return 2
    with session_factory()() as db:
        report = baseline_metrics(db, args.since, args.until, args.session_type)
    print(json.dumps(report, indent=2) if args.json else render_table(report))
    return 0


def _improve(argv: list[str]) -> int:
    parser = argparse.ArgumentParser(prog="python -m app.metrics improve")
    parser.add_argument("--since", type=date.fromisoformat)
    parser.add_argument("--until", type=date.fromisoformat)
    parser.add_argument(
        "--floor", type=int, default=DEFAULT_FLOOR, help="hide any count under this (default 5)"
    )
    parser.add_argument("--json", action="store_true")
    args = parser.parse_args(argv)
    if args.floor < 1:
        print("--floor must be at least 1", file=sys.stderr)
        return 2
    if args.since and args.until and args.until < args.since:
        print("--until must not be before --since", file=sys.stderr)
        return 2
    with session_factory()() as db:
        report = improve_report(db, args.since, args.until, args.floor)
    print(json.dumps(report, indent=2) if args.json else render_improve(report))
    return 0


def main(argv: list[str]) -> int:
    if argv[:1] == ["baseline"]:
        return _baseline(argv[1:])
    if argv[:1] == ["improve"]:
        return _improve(argv[1:])
    if argv != ["pilot"]:
        print(
            "usage: python -m app.metrics pilot | improve [--since D] [--until D] "
            "[--floor N] [--json] | baseline --since YYYY-MM-DD "
            "--until YYYY-MM-DD [--session-type practice|all|...] [--json]",
            file=sys.stderr,
        )
        return 2
    with session_factory()() as db:
        print(json.dumps(pilot_metrics(db), indent=2))
    return 0


if __name__ == "__main__":
    raise SystemExit(main(sys.argv[1:]))
