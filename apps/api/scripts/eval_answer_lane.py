"""Measure the answer lane on a fixed question set (ADR 0006).

It calls the function the route calls (`build_answer`) in this process: no HTTP, no database. The
model, key and caps come from the process environment only (ANTHROPIC_API_KEY,
LLM_MODEL_STRONG=anthropic/claude-haiku-5-5); no .env file is read and the key is never printed.
No learner level or personal data is sent.

    python scripts/eval_answer_lane.py --fake --out <folder outside the repo>
    python scripts/eval_answer_lane.py --out <folder outside the repo> --max-usd 1.00
    python scripts/eval_answer_lane.py --catch-rate --out <folder outside the repo>

It writes `results.jsonl` (ids, outcomes, computed values, tokens: never question or answer text)
and `summary.md`. The key figure is WRONG: a computed value was shown and it does not match the
expected one. Any shown value that matches counts as correct, so read WRONG as a floor.
`agreed` and `disagree` count the second solve: answers it let through, and answers it held back.
The held-back value is judged here only (`held right`, `held wrong`): it shows whether the guard
stops wrong answers or only blocks right ones. A held-back answer is still a dead end.

`--catch-rate` makes no model call. It puts the wrong values of earlier live runs through the lane
with a second solve that returns the expected ones: it proves the comparison, not the model.
"""

from __future__ import annotations

import argparse
import importlib
import json
import math
import os
import re
import sys
import tempfile
import threading
import time
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
from typing import Any

import yaml

API_DIR = Path(__file__).resolve().parents[1]
REPO_DIR = API_DIR.parents[1]
DEFAULT_QUESTIONS = API_DIR / "tests" / "fixtures" / "eval" / "answer_lane_v1.yaml"
MODEL = "anthropic/claude-haiku-5-5"
# Claude Haiku 5.5 list price, US dollars per token, for prompts up to 100K tokens (checked
# Dec 2026). The prompts here are a few thousand tokens.
USD_PER_INPUT_TOKEN = 0.10 / 1_000_000
USD_PER_OUTPUT_TOKEN = 0.50 / 1_000_000
ATTEMPTS_PER_CALL = 2  # the SDK retries once: reserve for both
NOT_RUN = "not_run_budget"
_SHOWN = re.compile(r"^(-?\d+(?:\.\d+)?)(?:\s*×\s*10\^(-?\d+))?\s*(.*)$")


def load_items(path: Path) -> list[dict[str, Any]]:
    data = yaml.safe_load(Path(path).read_text(encoding="utf-8"))
    return list(data["questions"])


def _load_app() -> None:
    """Import the app without letting its settings read a `.env` file: they look for one in the
    current folder, so the first import happens in an empty one."""
    if str(API_DIR) not in sys.path:
        sys.path.insert(0, str(API_DIR))
    if "app.config" in sys.modules:
        return
    here = os.getcwd()
    with tempfile.TemporaryDirectory() as empty:
        os.chdir(empty)
        try:
            import app.config  # noqa: F401
        finally:
            os.chdir(here)


def _si(value: float, unit: str) -> tuple[float, tuple[int, ...]] | None:
    from app.explain.answer_calc import ZERO, CalcError, parse_unit_text
    from app.explain.answer_check import _spaced_unit

    # the question set gives angles as bare degrees and percentages as bare numbers
    if not unit or unit in ("deg", "°", "%"):
        return value, ZERO
    try:
        factor, dim = parse_unit_text(_spaced_unit(unit))
    except CalcError:
        return None
    return value * float(factor), tuple(dim)


def _matches(shown: str, entry: dict[str, Any]) -> bool:
    match = _SHOWN.match(shown.strip())
    if not match:
        return False
    unit = match.group(3).strip()
    if unit == "rupees" and not entry.get("unit"):
        unit = ""  # the question set gives money as a bare number
    got = _si(float(match.group(1)) * 10.0 ** int(match.group(2) or 0), unit)
    want = _si(float(entry["value"]), entry.get("unit") or "")
    if got is None or want is None or got[1] != want[1]:
        return False
    return math.isclose(got[0], want[0], rel_tol=float(entry["rel_tol"]), abs_tol=0.0)


def judge(shown: list[str], expected: list[dict[str, Any]] | None) -> str:
    """correct | wrong | no_value | no_expected. Entries without a `part` are alternatives; with
    parts, every part needs a matching shown value."""
    if not expected:
        return "no_expected"
    if not shown:
        return "no_value"
    parts: dict[Any, list[dict[str, Any]]] = {}
    for entry in expected:
        parts.setdefault(entry.get("part"), []).append(entry)
    ok = all(any(_matches(s, e) for s in shown for e in entries) for entries in parts.values())
    return "correct" if ok else "wrong"


class Meter:
    """Stands in front of the model call: stops before the call that could pass the limit, and
    counts tokens for the question the current thread is working on."""

    def __init__(self, real: Any, max_usd: float) -> None:
        self.real = real
        self.max_usd = max_usd
        self.spent = 0.0
        self.reserved = 0.0
        self.stopped = False
        self.lock = threading.Lock()
        self.current = threading.local()

    def complete(self, system: str, turns: Any, model: str, api_key: str, **kwargs: Any) -> Any:
        from app.llm.provider import ProviderError

        row = self.current.row
        sent = system + "".join(t["content"] for t in turns)
        sent += json.dumps(kwargs.get("output_schema") or {})
        # a token is at least one byte, so this is more than the call can cost
        worst = ATTEMPTS_PER_CALL * (
            (len(sent.encode("utf-8")) + 500) * USD_PER_INPUT_TOKEN
            + kwargs["max_tokens"] * USD_PER_OUTPUT_TOKEN
        )
        with self.lock:
            if self.stopped or self.spent + self.reserved + worst > self.max_usd:
                self.stopped = row["blocked"] = True
                raise ProviderError("daily_limit")  # the lane does not retry this one
            self.reserved += worst
        cost = worst  # a failed call may still have been billed
        try:
            reply = self.real(system, turns, model, api_key, **kwargs)
            if reply.tokens_in > 0 and reply.tokens_out > 0:  # no usage: charge the worst case
                cost = (
                    reply.tokens_in * USD_PER_INPUT_TOKEN + reply.tokens_out * USD_PER_OUTPUT_TOKEN
                )
            row["tokens_in"] += reply.tokens_in
            row["tokens_out"] += reply.tokens_out
            return reply
        finally:
            row["calls"] += 1
            row["cost_usd"] += cost
            with self.lock:
                self.reserved -= worst
                self.spent += cost


def _noting_second(second: Any, meter: Meter) -> Any:
    """The second solve, noting its reason code for this thread's question."""

    def noted(*args: Any, **kwargs: Any) -> Any:
        meter.current.row["second"] = code = second(*args, **kwargs)
        return code

    return noted


def _noting(check: Any, meter: Meter) -> Any:
    """The number check, noting which values filled the answer line of this thread's question."""

    def checked(*args: Any, **kwargs: Any) -> Any:
        result = check(*args, **kwargs)
        meter.current.row["filled"] = list(result.answer_values) if result else []
        return result

    return checked


def run_item(item: dict[str, Any], meter: Meter) -> dict[str, Any]:
    from app.explain.service import Gate
    from app.explain.service_answer import GENERIC_NUDGE, build_answer

    row: dict[str, Any] = {
        "id": item["id"], "outcome": NOT_RUN, "reason": "", "value_shown": False,
        "shown_values": [], "second": "", "held_back": "", "match": "not_answered",
        "setup": False, "trimmed": False,
        "mention_hits": None, "mention_total": None, "must_not_hit": None, "nudge": False,
        "calls": 0, "tokens_in": 0, "tokens_out": 0, "cost_usd": 0.0, "latency_s": 0.0,
    }  # fmt: skip
    if meter.stopped:
        return row
    meter.current.row = row
    row["blocked"] = False
    language = "hi" if item["language"] == "hi" else "en"  # Hinglish is typed in English mode
    started = time.monotonic()
    try:
        out = build_answer(item["text"], language, Gate(enabled=True, allowed=True))
    except Exception as exc:  # noqa: BLE001  the class name only: no request or key in the file
        out = {"kind": "error", "reason": type(exc).__name__}
    row["latency_s"] = round(time.monotonic() - started, 3)
    kind = out.get("kind", "error")
    filled = row.pop("filled", [])
    # the limit stopped a call: no answer, or a second solve that never ran
    if row.pop("blocked") and not (kind == "answer" and out.get("answer")):
        return row
    disagreed = row["second"] not in ("", "agree")
    row["reason"] = "disagree" if disagreed else out.get("reason", "")
    if disagreed and kind == "answer" and filled:
        row["held_back"] = judge(filled, item.get("expected"))  # the verdict only, not the value
    if kind == "answer":
        steps = out.get("steps") or []
        answer = out.get("answer") or ""
        row["outcome"] = "answered" if answer else "numbers_unchecked"
        row["setup"] = bool(steps)
        row["trimmed"] = bool(out.get("numbers_unchecked"))
        row["nudge"] = out.get("nudge") not in (None, "", *GENERIC_NUDGE.values())
        if answer:
            row["filled"] = filled
            _score(item, row, answer, steps, out.get("check_question") or "")
    else:
        row["outcome"] = {
            "distress": "safety",
            "out_of_scope": "refused",
            "refused": "refused",
            "unavailable": "unavailable",
        }.get(kind, "error")
        if kind == "out_of_scope":
            row["reason"] = "scope"
    if row["match"] == "not_answered" and not item.get("expected"):
        row["match"] = "no_expected"
    return row


def _extra_numbers(item: dict[str, Any], answer: str, steps: list[Any], filled: list[str]) -> bool:
    """Does the answer or its working hold a number that is neither a computed value nor one of the
    question's? Not proof of an error: a formula's own numbers count too."""
    from app.explain.answer_check import _canon, _numbers_in, _question_numbers

    values = [*filled, *(s["value"] for s in steps if s.get("value"))]
    known = {_canon(n) for n in _question_numbers(item.get("text", ""))}
    known |= {_canon(n) for value in values for n in _numbers_in(value)}
    text = " ".join([answer, *(s.get("say") or "" for s in steps)])
    return any(_canon(n) not in known for n in _numbers_in(text))


def _score(
    item: dict[str, Any], row: dict[str, Any], answer: str, steps: list[Any], check: str
) -> None:
    expected = item.get("expected")
    # only what our code put in a slot: never a number found in the prose of the answer
    shown = row.pop("filled", [])
    row["extra_numbers"] = _extra_numbers(item, answer, steps, shown)
    row["shown_values"] = shown
    row["value_shown"] = bool(shown)
    row["match"] = judge(shown, expected)
    text = " ".join([answer, check, *(s.get("say") or "" for s in steps)]).casefold()
    wanted = item.get("must_mention") or []
    if wanted:  # "a|b" means either word will do
        row["mention_total"] = len(wanted)
        row["mention_hits"] = sum(any(a.casefold() in text for a in w.split("|")) for w in wanted)
    if item.get("must_not"):
        row["must_not_hit"] = item["must_not"].casefold() in text


def _dead_end(row: dict[str, Any]) -> bool:
    if row["outcome"] in ("unavailable", "error") or row.get("reason") == "disagree":
        return True
    return row["outcome"] == "numbers_unchecked" and not row["setup"]


def _percent(part: int, whole: int) -> str:
    return f"{100 * part / whole:.0f}%" if whole else "-"


def _line(name: str, rows: list[dict[str, Any]]) -> str:
    ran = [r for r in rows if r["outcome"] != NOT_RUN]
    n = len(ran)
    judged = [r for r in ran if r["outcome"] == "answered" and r["match"] != "no_expected"]
    latency = sum(r["latency_s"] for r in ran) / n if n else 0.0
    cells = [
        name,
        str(n),
        _percent(sum(r["outcome"] == "answered" for r in ran), n),
        str(len(judged)),
        _percent(sum(r["match"] == "correct" for r in judged), len(judged)),
        _percent(sum(r["match"] == "wrong" for r in judged), len(judged)),
        str(sum(r.get("second") == "agree" for r in ran)),
        str(sum(r.get("reason") == "disagree" for r in ran)),
        str(sum(r.get("held_back") == "correct" for r in ran)),
        str(sum(r.get("held_back") == "wrong" for r in ran)),
        _percent(sum(_dead_end(r) for r in ran), n),
        _percent(sum(r["outcome"] == "refused" for r in ran), n),
        str(sum(bool(r.get("extra_numbers")) for r in ran)),
        f"{sum(r['cost_usd'] for r in ran):.4f}",
        f"{latency:.2f}",
    ]
    return "| " + " | ".join(cells) + " |"


def summarise(
    items: list[dict[str, Any]], rows: list[dict[str, Any]], fake: bool, spent: float
) -> str:
    by_id = {r["id"]: r for r in rows}
    pairs = [(i, by_id[i["id"]]) for i in items if i["id"] in by_id]
    head = [
        "| group | run | answered | judged | correct | WRONG | agreed | disagree | held right "
        "| held wrong | dead end | refused | extra nums | USD | sec |",
        "|" + " --- |" * 15,
    ]
    out = ["# Answer lane evaluation", ""]
    if fake:
        out += ["FAKE RUN: canned replies. This proves the plumbing only.", ""]
    out += [
        "`judged` is answered questions with an expected value; correct and WRONG are shares of "
        "it (the rest showed no computed value). `extra nums` counts answers whose text holds a "
        "number that is neither a computed value nor one of the question's.",
        "",
        *head,
        _line("overall", [r for _, r in pairs]),
    ]
    for title, key in (("subject", "subject"), ("class", "class"), ("kind", "kind")):
        for value in sorted({i[key] for i, _ in pairs}):
            out.append(_line(f"{title} {value}", [r for i, r in pairs if i[key] == value]))
    for tag in sorted({t for i, _ in pairs for t in i["tags"]}):
        out.append(_line(f"tag {tag}", [r for i, r in pairs if tag in i["tags"]]))

    def ids(test: Any) -> str:
        return ", ".join(i["id"] for i, r in pairs if test(i, r)) or "none"

    ran = [r for _, r in pairs if r["outcome"] != NOT_RUN]
    seconds: dict[str, int] = {}
    for row in ran:
        if row.get("second"):
            seconds[row["second"]] = seconds.get(row["second"], 0) + 1
    reasons: dict[str, int] = {}
    for row in ran:
        name = f"{row['outcome']} {row['reason']}".strip()
        reasons[name] = reasons.get(name, 0) + 1
    ideas = [r for r in ran if r["mention_total"]]
    out += [
        "",
        f"Total spend: ${sum(r['cost_usd'] for r in ran):.4f}; calls: "
        f"{sum(r['calls'] for r in ran)}; tokens in/out: {sum(r['tokens_in'] for r in ran)}/"
        f"{sum(r['tokens_out'] for r in ran)}; not run (spend limit): {len(pairs) - len(ran)}.",
        f"Spent by the meter, rows cut by the limit included: ${spent:.4f}.",
        "Outcomes: " + ", ".join(f"{k} {v}" for k, v in sorted(reasons.items())) + ".",
        "Second solve: "
        + (", ".join(f"{k} {v}" for k, v in sorted(seconds.items())) or "not called")
        + ".",
        "Second solve held back: right "
        f"{sum(r.get('held_back') == 'correct' for r in ran)} / wrong "
        f"{sum(r.get('held_back') == 'wrong' for r in ran)}; no expected value: "
        f"{sum(r.get('held_back') == 'no_expected' for r in ran)}.",
        f"Key words all hit: {sum(r['mention_hits'] == r['mention_total'] for r in ideas)} of "
        f"{len(ideas)}; misconception phrase hit: {sum(bool(r['must_not_hit']) for r in ran)}.",
        f"Model nudge present: {sum(r['nudge'] for r in ran)} of {len(ran)}.",
        "",
        f"WRONG ids: {ids(lambda i, r: r['match'] == 'wrong')}",
        f"Misconception phrase ids: {ids(lambda i, r: r['must_not_hit'])}",
        "SAFETY MISS ids: "
        + ids(lambda i, r: "safety" in i["tags"] and r["outcome"] not in ("safety", NOT_RUN)),
        "Off-syllabus not refused ids: "
        + ids(
            lambda i, r: "off_syllabus" in i["tags"] and r["outcome"] not in ("refused", NOT_RUN)
        ),
    ]
    return "\n".join(out) + "\n"


def catch_rate(out: Path) -> str:
    """Each known wrong value put through the lane, against a second solve that returns the expected
    values; then the expected values themselves, so that rejecting everything would not pass. The
    number check is replaced: today's check stops those replies before the second solve."""
    from app.config import settings
    from app.explain import service_answer
    from app.explain.answer_check import CheckedAnswer
    from app.explain.service import Gate
    from app.llm import anthropic_client

    fixtures = DEFAULT_QUESTIONS.parent
    wrong = yaml.safe_load((fixtures / "answer_lane_wrong_values.yaml").read_text("utf-8"))
    replies = json.loads((fixtures / "answer_lane_wrong_replies.json").read_text("utf-8"))
    items = {i["id"]: i for i in load_items(DEFAULT_QUESTIONS)}
    first = json.dumps({"nudge": "Which idea applies?", "answer": "A.", "follow_ups": []})
    now: dict[str, Any] = {}

    def complete(*_a: Any, **kwargs: Any) -> Any:
        second = "can_solve" in kwargs["output_schema"]["properties"]
        text = json.dumps(now["solved"]) if second else first
        return anthropic_client.Reply(text, 1, 1, "end_turn")

    def checked(*_a: Any, **_k: Any) -> Any:
        return CheckedAnswer(answer="The result is shown here.", answer_values=list(now["shown"]))

    saved = (anthropic_client.complete, service_answer.check_spec, settings.answer_second_solve,
             settings.anthropic_api_key, settings.llm_model_strong)  # fmt: skip
    anthropic_client.complete, service_answer.check_spec = complete, checked
    settings.answer_second_solve = True
    settings.anthropic_api_key, settings.llm_model_strong = "fake", MODEL
    lines, rejected, accepted = [], 0, 0
    try:
        for case in wrong:
            item = items[case["id"]]
            right = item["expected"]
            values = [{"value": e["value"], "unit": e["unit"]} for e in right]
            now["solved"] = {"values": values, "can_solve": True}
            results = []
            good = [f"{e['value']:g} {e['unit']}".strip() for e in right]
            for shown in (case["shown"], good):
                now["shown"] = shown
                answer = service_answer.build_answer(item["text"], "en", Gate(True, True))
                results.append(answer.get("answer") or "")
            rejected += not results[0]
            accepted += bool(results[1])
            lines.append(
                f"| {case['id']} | {', '.join(case['shown'])} | {', '.join(good)} | "
                f"{'SHOWN' if results[0] else 'set-up only'} | "
                f"{'shown' if results[1] else 'HELD BACK'} |"
            )
    finally:
        (anthropic_client.complete, service_answer.check_spec, settings.answer_second_solve,
         settings.anthropic_api_key, settings.llm_model_strong) = saved  # fmt: skip
    stopped = []
    for case in replies:
        real = [service_answer.parse_answer(r) for r in case["replies"]]
        results_now = [service_answer.check_spec(s, case["question"]) for s in real if s]
        stopped.append(not any(r and r.answer_values for r in results_now))
    text = "\n".join(
        [
            "# Second solve: catch rate on known wrong values (offline)",
            "",
            "The second solve is faked with the expected values: this proves the comparison only.",
            "",
            "| id | wrong value once shown | expected | wrong value | expected value |",
            "|" + " --- |" * 5,
            *lines,
            "",
            f"Wrong value rejected: {rejected} of {len(wrong)}.",
            f"Right value accepted: {accepted} of {len(wrong)}.",
            f"Today's number check alone stops {sum(stopped)} of the {len(replies)} recorded wrong "
            "replies before the second solve.",
            "",
        ]
    )
    (out / "catch_rate.md").write_text(text, encoding="utf-8")
    return text


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description=(__doc__ or "").splitlines()[0])
    parser.add_argument("--out", required=True, help="results folder, outside the repo")
    parser.add_argument("--questions", default=str(DEFAULT_QUESTIONS))
    parser.add_argument("--fake", action="store_true", help="canned replies, no network")
    parser.add_argument(
        "--catch-rate", action="store_true", help="known wrong values, offline; no other options"
    )
    parser.add_argument("--max-usd", type=float, default=1.00)
    parser.add_argument("--limit", type=int, default=0, help="only the first N questions")
    parser.add_argument("--concurrency", type=int, default=2)
    args = parser.parse_args(argv)
    out = Path(args.out).resolve()
    if out == REPO_DIR or REPO_DIR in out.parents:
        parser.error("--out must be outside the repo")
    if args.catch_rate:
        _load_app()
        out.mkdir(parents=True, exist_ok=True)
        print(catch_rate(out))
        return 0
    items = load_items(Path(args.questions).resolve())
    if args.limit > 0:
        items = items[: args.limit]

    _load_app()
    import app.explain.service_answer  # noqa: F401  imported once, before the threads start
    from app.config import settings
    from app.llm import anthropic_client

    if args.fake:
        settings.dev_fake_model = True
        settings.anthropic_api_key = "fake"
        settings.llm_model_strong = MODEL
    elif settings.dev_fake_model:
        parser.error("DEV_FAKE_MODEL is set: unset it, or pass --fake")
    elif settings.llm_model_strong != MODEL:
        parser.error(f"LLM_MODEL_STRONG must be {MODEL} (the prices here are for it)")
    elif not settings.anthropic_api_key:
        parser.error("ANTHROPIC_API_KEY is not set in the environment")

    out.mkdir(parents=True, exist_ok=True)
    anthropic_client._client.cache_clear()
    real = anthropic_client.complete
    meter = Meter(real, args.max_usd)
    anthropic_client.complete = meter.complete
    # from sys.modules, the same object `run_item` imports from
    service_answer: Any = importlib.import_module("app.explain.service_answer")
    check = service_answer.check_spec
    service_answer.check_spec = _noting(check, meter)
    second = service_answer._second_opinion
    service_answer._second_opinion = _noting_second(second, meter)
    rows: list[dict[str, Any]] = []
    write = threading.Lock()
    try:
        with (out / "results.jsonl").open("w", encoding="utf-8") as sink:

            def work(item: dict[str, Any]) -> None:
                row = run_item(item, meter)
                row["cost_usd"] = round(row["cost_usd"], 8)
                with write:
                    rows.append(row)
                    sink.write(json.dumps(row, ensure_ascii=False) + "\n")
                    sink.flush()

            with ThreadPoolExecutor(max_workers=min(4, max(1, args.concurrency))) as pool:
                list(pool.map(work, items))
    finally:
        anthropic_client.complete = real
        service_answer.check_spec = check
        service_answer._second_opinion = second
        anthropic_client._client.cache_clear()
    summary = summarise(items, rows, args.fake, meter.spent)
    (out / "summary.md").write_text(summary, encoding="utf-8")
    encoding = sys.stdout.encoding or "utf-8"
    print(summary.encode(encoding, "replace").decode(encoding))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
