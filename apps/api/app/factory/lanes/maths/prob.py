# ruff: noqa: E501
"""Probability families (Class 10): coloured marbles in a bag, two dice, numbered tickets and complements.

Every answer is a probability in lowest terms. Each build is refused (ill-posed) when the event is
impossible or certain. Three independent LANE methods compute each answer from the structured model:
a closed form, a definition-level enumeration of the sample space, and SymPy rationals (SymPy sets and
number theory for the tickets). Two must agree before a stamp.
"""

from __future__ import annotations

from collections.abc import Mapping
from fractions import Fraction
from itertools import product
from typing import Any

import sympy

from app.factory.lanes.maths.ap import _slug, scalar
from app.factory.lanes.maths.circ import _methods, _sym
from app.factory.lanes.maths.core import (
    Built,
    Family,
    IllPosed,
    clamp_difficulty,
    fstr,
    pick,
)

F = Fraction
COLOURS = ["red", "blue", "green", "white"]
EVENTS = ["red", "blue or green", "not white", "neither red nor blue"]
EVENT_COLOURS = [[0], [1, 2], [0, 1, 2], [2, 3]]


def _ans(v: Fraction) -> dict[str, Any]:
    return scalar(v)[0]


def _spec(lhs: list[Any], model: dict[str, Any]) -> dict[str, Any]:
    return {"domain": "algebra", "kind": "polynomial", "lhs": lhs, "model": model}


def _check(p: Fraction) -> None:
    if p <= 0 or p >= 1:
        raise IllPosed("event_is_impossible_or_certain")


# ---------------------------------------------------------------- 1. marbles in a bag


class Bag(Family):
    id = "prob_bag"

    def build(self, tpl: Mapping[str, Any], p: Mapping[str, Any]) -> Built:
        counts = [p["n0"], p["n1"], p["n2"], p["n3"]]
        ev = p["ev"]
        mine = EVENT_COLOURS[ev]
        total = sum(counts)
        fav = sum(counts[i] for i in mine)
        key = F(fav, total)
        _check(key)
        first = counts[mine[0]]
        wrong = [
            ("MC.PROB.ODDS_FOR_PROBABILITY", F(fav, total - fav)),
            ("MC.PROB.COMPLEMENT_GIVEN", F(total - fav, total)),
            ("MC.PROB.ONE_COLOUR_ONLY", F(first, total)),
            ("MC.PROB.COLOURS_EQUALLY_LIKELY", F(len(mine), len(counts))),
            ("MC.PROB.COUNT_NOT_DIVIDED", F(fav)),
        ]

        def closed(spec: Mapping[str, Any]) -> Any:
            m = spec["model"]
            return _ans(F(sum(m["counts"][i] for i in m["colours"]), sum(m["counts"])))

        def enum(spec: Mapping[str, Any]) -> Any:
            m = spec["model"]
            bag = [c for c, n in enumerate(m["counts"]) for _ in range(n)]  # one entry per marble
            good = sum(1 for c in bag if c in m["colours"])
            return _ans(F(good, len(bag)))

        def sym(spec: Mapping[str, Any]) -> Any:
            m = spec["model"]
            parts = [sympy.Rational(m["counts"][i], sum(m["counts"])) for i in m["colours"]]
            return _ans(_sym(sympy.nsimplify(sympy.Add(*parts))))

        names = ", ".join(f"{counts[i]} {COLOURS[i]}" for i in range(4))
        return Built(
            spec=_spec(scalar(key)[2], {"family": self.id, "counts": counts, "colours": mine}),
            answer=_ans(key),
            witness=scalar(key)[1],
            stem=pick(
                [
                    f"A bag holds {names} marbles. One marble is taken out at random. What is the probability that it is {EVENTS[ev]}?",
                    f"A bag contains {names} marbles, all of the same size. A marble is drawn without looking. Find the probability that it is {EVENTS[ev]}.",
                ],
                {"v": sum(counts) + ev},
            ),
            steps=[
                f"There are {total} marbles in the bag, so there are {total} equally likely outcomes.",
                f"The outcomes that match the event ({EVENTS[ev]}) number {fav}.",
                f"Probability = favourable outcomes ÷ all outcomes = {fav}/{total} = {fstr(key)}.",
            ],
            hints=[
                pick(
                    [
                        "Start by counting how many marbles there are in all.",
                        "Which marbles count as success for this event?",
                        "Probability compares the number of ways the event can happen with the number of all possible draws.",
                    ],
                    p,
                ),
                "Count the marbles that match the event, then divide by the total number of marbles. Write the fraction in lowest terms.",
                "Full method: probability = number of favourable outcomes ÷ total number of outcomes. A probability is always between 0 and 1.",
            ],
            wrong=[(mc, _ans(v), fstr(v)) for mc, v in wrong],
            key_text=fstr(key),
            tokens=[fstr(key)],
            difficulty=clamp_difficulty(0.2 + 0.05 * (ev % 2), total, ev, steps=3),
            role="procedure",
            prediction="Is the event more likely than not, and so is the probability above or below one half?",
            methods=_methods("prob_bag", closed, enum, sym, "classical_probability"),
            slug=_slug(*counts, ev),
            tags=[f"marks:{tpl['form']['marks']}", "steps:3"],
        )


# ---------------------------------------------------------------- 2. two dice


KINDS = ["sum_eq", "sum_ge", "sum_lt"]


def _dice_ok(kind: str, n: int, a: int, b: int) -> bool:
    s = a + b
    return s == n if kind == "sum_eq" else s >= n if kind == "sum_ge" else s < n


class Dice(Family):
    id = "prob_dice"

    def build(self, tpl: Mapping[str, Any], p: Mapping[str, Any]) -> Built:
        kind, n = KINDS[p["kind"]], p["n"]
        count = sum(1 for a, b in product(range(1, 7), repeat=2) if _dice_ok(kind, n, a, b))
        key = F(count, 36)
        _check(key)
        unordered = sum(1 for a in range(1, 7) for b in range(a, 7) if _dice_ok(kind, n, a, b))
        sums = sum(1 for s in range(2, 13) if _dice_ok(kind, n, s, 0))
        wrong = [
            ("MC.PROB.DICE_SUMS_AS_OUTCOMES", F(sums, 11)),
            ("MC.PROB.DICE_UNORDERED_PAIRS", F(unordered, 21)),
            ("MC.PROB.COMPLEMENT_GIVEN", F(36 - count, 36)),
            ("MC.PROB.ODDS_FOR_PROBABILITY", F(count, 36 - count)),
            ("MC.PROB.COUNT_NOT_DIVIDED", F(count)),
        ]
        words = {
            "sum_eq": f"the sum of the two numbers is {n}",
            "sum_ge": f"the sum of the two numbers is at least {n}",
            "sum_lt": f"the sum of the two numbers is less than {n}",
        }[kind]

        def closed(spec: Mapping[str, Any]) -> Any:
            m = spec["model"]
            n_, k_ = m["n"], m["kind"]
            if k_ == "sum_eq":
                good = max(0, 6 - abs(n_ - 7))
            elif k_ == "sum_ge":
                good = sum(max(0, 6 - abs(s - 7)) for s in range(max(n_, 2), 13))
            else:
                good = sum(max(0, 6 - abs(s - 7)) for s in range(2, min(n_, 13)))
            return _ans(F(good, 36))

        def enum(spec: Mapping[str, Any]) -> Any:
            m = spec["model"]
            good = total = 0
            for a in range(1, 7):  # every ordered pair of faces
                for b in range(1, 7):
                    total += 1
                    good += _dice_ok(m["kind"], m["n"], a, b)
            return _ans(F(good, total))

        def sym(spec: Mapping[str, Any]) -> Any:
            m = spec["model"]
            a, b = sympy.symbols("a b", integer=True)
            cond = {
                "sum_eq": sympy.Eq(a + b, m["n"]),
                "sum_ge": a + b >= m["n"],
                "sum_lt": a + b < m["n"],
            }[m["kind"]]
            good = sum(
                1
                for x in sympy.Range(1, 7)
                for y in sympy.Range(1, 7)
                if bool(cond.subs({a: x, b: y}))
            )
            return _ans(_sym(sympy.Rational(good, 36)))

        return Built(
            spec=_spec(scalar(key)[2], {"family": self.id, "kind": kind, "n": n}),
            answer=_ans(key),
            witness=scalar(key)[1],
            stem=pick(
                [
                    f"Two fair dice are thrown together. What is the probability that {words}?",
                    f"Two dice are rolled once. Find the probability that {words}.",
                ],
                {"v": n + p["kind"]},
            ),
            steps=[
                "Two dice can fall in 6 × 6 = 36 equally likely ways, if the dice are told apart.",
                f"Count the pairs for which {words}: there are {count}.",
                f"Probability = {count}/36 = {fstr(key)}.",
            ],
            hints=[
                pick(
                    [
                        "Write down how many different pairs of faces are possible when both dice are thrown.",
                        "Treat the two dice as different, so one die showing 1 and the other showing 2 differs from the reverse.",
                        "List the pairs that make the event happen, one die at the time.",
                        "Think of each die as having six faces and see how the faces can combine.",
                        "How many outcomes exist before you decide which ones fit the event?",
                    ],
                    p,
                ),
                "The total number of outcomes is 36. Count the pairs that match the event, then write count over 36 in lowest terms.",
                "Full method: list every ordered pair (first die, second die) that fits the event, count them, and divide by 36. The pair (1, 2) and the pair (2, 1) are different outcomes.",
            ],
            wrong=[(mc, _ans(v), fstr(v)) for mc, v in wrong],
            key_text=fstr(key),
            tokens=[fstr(key)],
            difficulty=clamp_difficulty(0.4, n, p["kind"], steps=3),
            role="procedure",
            prediction="Is the event likely to happen more or less than once in every three throws?",
            methods=_methods("prob_dice", closed, enum, sym, "sample_space_listing"),
            slug=_slug(p["kind"], n),
            tags=[f"marks:{tpl['form']['marks']}", "steps:3"],
        )


# ---------------------------------------------------------------- 3. numbered tickets and complements


class Tickets(Family):
    id = "prob_tickets"

    def build(self, tpl: Mapping[str, Any], p: Mapping[str, Any]) -> Built:
        n_total, k, kind = p["N"], p["k"], p["kind"]
        if kind in ("prime", "square") and k != 2:
            raise IllPosed("k_is_not_used_for_this_event")
        if kind in ("prime", "square"):
            k = 0
        nums = range(1, n_total + 1)
        if kind in ("multiple", "not_multiple"):
            hit = sum(1 for x in nums if x % k == 0)
        elif kind == "prime":
            hit = sum(1 for x in nums if x > 1 and all(x % d for d in range(2, int(x**0.5) + 1)))
        else:
            hit = sum(1 for x in nums if int(x**0.5) ** 2 == x)
        count = n_total - hit if kind == "not_multiple" else hit
        key = F(count, n_total)
        _check(key)
        words = {
            "multiple": f"a multiple of {k}",
            "not_multiple": f"not a multiple of {k}",
            "prime": "a prime number",
            "square": "a perfect square",
        }[kind]
        other = n_total - count
        wrong = [
            ("MC.PROB.COMPLEMENT_GIVEN", F(other, n_total)),
            ("MC.PROB.ODDS_FOR_PROBABILITY", F(count, other)),
            ("MC.PROB.COUNT_NOT_DIVIDED", F(count)),
            ("MC.PROB.TICKET_ONE_TOO_MANY", F(count + 1, n_total)),
            ("MC.PROB.TICKET_ONE_TOO_FEW", F(max(count - 1, 1), n_total)),
        ]

        def closed(spec: Mapping[str, Any]) -> Any:
            m = spec["model"]
            nn, kk, kd = m["N"], m["k"], m["kind"]
            if kd == "multiple":
                good = nn // kk
            elif kd == "not_multiple":
                good = nn - nn // kk
            elif kd == "square":
                good = sympy.integer_nthroot(nn, 2)[0]
            else:
                good = int(sympy.primepi(nn))
            return _ans(F(int(good), nn))

        def enum(spec: Mapping[str, Any]) -> Any:
            m = spec["model"]
            nn, kk, kd = m["N"], m["k"], m["kind"]
            good = 0
            for x in range(1, nn + 1):  # test each ticket by its definition
                if kd == "multiple":
                    good += x % kk == 0
                elif kd == "not_multiple":
                    good += x % kk != 0
                elif kd == "square":
                    good += any(r * r == x for r in range(1, x + 1))
                else:
                    good += x > 1 and all(x % d != 0 for d in range(2, x))
            return _ans(F(good, nn))

        def sym(spec: Mapping[str, Any]) -> Any:
            m = spec["model"]
            nn, kk, kd = m["N"], m["k"], m["kind"]
            nums_ = range(1, nn + 1)
            if kd in ("multiple", "not_multiple"):
                multiples = sum(1 for x in nums_ if sympy.Integer(x) % kk == 0)
                good = multiples if kd == "multiple" else nn - multiples
            elif kd == "square":
                good = sum(1 for x in nums_ if sympy.sqrt(x).is_Integer)
            else:
                good = sum(1 for x in nums_ if sympy.isprime(x))
            return _ans(_sym(sympy.Rational(good, nn)))

        return Built(
            spec=_spec(scalar(key)[2], {"family": self.id, "N": n_total, "k": k, "kind": kind}),
            answer=_ans(key),
            witness=scalar(key)[1],
            stem=pick(
                [
                    f"Tickets numbered 1 to {n_total} are placed in a box and mixed well. One ticket is drawn at random. What is the probability that the number is {words}?",
                    f"A box has {n_total} tickets numbered from 1 to {n_total}. One ticket is picked without looking. Find the probability that it shows {words}.",
                ],
                {"v": n_total + k},
            ),
            steps=[
                f"There are {n_total} tickets, so there are {n_total} equally likely outcomes.",
                f"The tickets that match the event ({words}) number {count}."
                + (
                    f" It is easier to count its opposite, {hit}, and take that away from {n_total}."
                    if kind == "not_multiple"
                    else ""
                ),
                f"Probability = {count}/{n_total} = {fstr(key)}.",
            ],
            hints=[
                pick(
                    [
                        "Decide first how many tickets there are, and which numbers count as success.",
                        "Sometimes it is quicker to count the tickets that do NOT fit and then take them away from the total.",
                        "List the numbers that fit the event before you count them.",
                    ],
                    p,
                ),
                "Count the tickets that match the event, then divide by the total number of tickets, and write the fraction in lowest terms.",
                "Full method: probability = favourable outcomes ÷ total outcomes. For a not-event, probability = 1 − probability of the event.",
            ],
            wrong=[(mc, _ans(v), fstr(v)) for mc, v in wrong],
            key_text=fstr(key),
            tokens=[fstr(key)],
            difficulty=clamp_difficulty(
                0.4 + (0.1 if kind in ("prime", "square") else 0.0), n_total // 10, k, steps=3
            ),
            role="procedure",
            prediction="Is the event likely to be rarer or commoner than its opposite?",
            methods=_methods("prob_tickets", closed, enum, sym, "complement_rule"),
            slug=_slug(n_total, k, kind),
            tags=[f"marks:{tpl['form']['marks']}", "steps:3"],
        )


PROB_FAMILIES: dict[str, Family] = {f.id: f for f in (Bag(), Dice(), Tickets())}
