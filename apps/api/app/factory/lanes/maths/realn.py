# ruff: noqa: E501
"""Real Numbers families (Class 10): Euclid's algorithm, the division lemma, HCF and LCM by prime
factors, and when a fraction's decimal terminates.

Every answer is a whole number. Three independent LANE methods compute each answer from the
structured model: a closed form, a definition-level method (repeated subtraction, long division,
trial division or counting), and SymPy. Two must agree before a stamp.
"""

from __future__ import annotations

from collections.abc import Mapping
from fractions import Fraction
from math import gcd
from typing import Any

import sympy

from app.factory.lanes.maths.ap import _slug, scalar
from app.factory.lanes.maths.circ import _methods, _spec
from app.factory.lanes.maths.core import (
    Built,
    Family,
    IllPosed,
    clamp_difficulty,
    pick,
)

F = Fraction


def _ans(v: int) -> dict[str, Any]:
    return scalar(F(v))[0]


def _build(
    fam: Family,
    tpl: Mapping[str, Any],
    p: Mapping[str, Any],
    *,
    key: int,
    model: dict[str, Any],
    wrong: list[tuple[str, int]],
    stem: str,
    steps: list[str],
    hints: list[str],
    diff: float,
    steps_n: int,
    prediction: str,
    methods: Any,
    slug: str,
) -> Built:
    return Built(
        spec=_spec(scalar(F(key))[2], {"family": fam.id, **model}),
        answer=_ans(key),
        witness=scalar(F(key))[1],
        stem=stem,
        steps=steps,
        hints=hints,
        wrong=[(mc, _ans(v), str(v)) for mc, v in wrong if v != key and v > 0],
        key_text=str(key),
        tokens=[str(key)],
        difficulty=diff,
        role="procedure",
        prediction=prediction,
        methods=methods,
        slug=slug,
        tags=[f"marks:{tpl['form']['marks']}", f"steps:{steps_n}"],
    )


# ---------------------------------------------------------------- 1. HCF by Euclid's algorithm


class EuclidHCF(Family):
    id = "real_euclid"

    def build(self, tpl: Mapping[str, Any], p: Mapping[str, Any]) -> Built:
        h, q, d = p["h"], p["q"], p["d"]
        small_m, big_m = q, q + d
        if gcd(small_m, big_m) != 1 or big_m == 2 * small_m:
            raise IllPosed("multipliers_must_be_coprime_and_not_one_a_multiple_of_the_other")
        a, b = h * big_m, h * small_m
        steps_rows: list[tuple[int, int, int, int]] = []
        x, y = a, b
        while y:
            steps_rows.append((x, y, x // y, x % y))
            x, y = y, x % y
        first_rem = a % b
        wrong = [
            ("MC.NUM.EUCLID_LCM", a * b // h),
            ("MC.NUM.EUCLID_DIFFERENCE", a - b),
            ("MC.NUM.EUCLID_SMALLER_NUMBER", b),
            ("MC.NUM.EUCLID_FIRST_REMAINDER", first_rem),
            ("MC.NUM.EUCLID_STOPPED_EARLY", steps_rows[-2][3] if len(steps_rows) > 1 else b),
        ]

        def closed(spec: Mapping[str, Any]) -> Any:
            return _ans(gcd(spec["model"]["a"], spec["model"]["b"]))

        def enum(spec: Mapping[str, Any]) -> Any:
            x, y = spec["model"]["a"], spec["model"]["b"]
            while x != y:  # repeated subtraction, the original form of the algorithm
                if x > y:
                    x -= y
                else:
                    y -= x
            return _ans(x)

        def sym(spec: Mapping[str, Any]) -> Any:
            return _ans(int(sympy.gcd(spec["model"]["a"], spec["model"]["b"])))

        lines = "; ".join(f"{x} = {y} × {qq} + {r}" for x, y, qq, r in steps_rows)
        return _build(
            self,
            tpl,
            p,
            key=h,
            model={"a": a, "b": b},
            wrong=wrong,
            stem=pick(
                [
                    f"Use Euclid's division algorithm to find the HCF of {a} and {b}.",
                    f"Find the highest common factor of {a} and {b} using Euclid's division lemma.",
                ],
                {"v": a + b},
            ),
            steps=[
                f"Divide the bigger number by the smaller one and keep dividing the divisor by the remainder: {lines}.",
                "The last divisor before the remainder becomes zero is the HCF.",
                f"So the HCF of {a} and {b} is {h}.",
            ],
            hints=[
                pick(
                    [
                        "Divide the bigger number by the smaller one first and look at the remainder.",
                        "Euclid's method keeps replacing the pair of numbers by the smaller number and the remainder.",
                        "Which number goes on top in the first division, the bigger or the smaller?",
                    ],
                    p,
                ),
                "Repeat the division with the old divisor and the remainder until the remainder is zero. The HCF is the divisor of the last step.",
                "Full method: write each step as dividend = divisor × quotient + remainder, then use the divisor and remainder as the next pair. Stop when the remainder is 0. The last divisor is the HCF.",
            ],
            diff=clamp_difficulty(0.35, len(steps_rows), q, steps=len(steps_rows) + 1),
            steps_n=len(steps_rows) + 1,
            prediction="Is the HCF bigger or smaller than the smaller of the two numbers?",
            methods=_methods("real_euclid", closed, enum, sym, "euclid_algorithm"),
            slug=_slug(h, q, d),
        )


# ---------------------------------------------------------------- 2. division lemma


class DivisionLemma(Family):
    id = "real_lemma"

    def build(self, tpl: Mapping[str, Any], p: Mapping[str, Any]) -> Built:
        b, qq, r, ask = p["b"], p["q"], p["r"], p["ask"]
        if r >= b:
            raise IllPosed("remainder_must_be_smaller_than_divisor")
        a = b * qq + r
        key = r if ask == "r" else qq
        wrong = (
            [
                ("MC.NUM.LEMMA_QUOTIENT_GIVEN", qq),
                ("MC.NUM.LEMMA_DIVISOR_MINUS_REMAINDER", b - r),
                ("MC.NUM.LEMMA_REMAINDER_TOO_BIG", r + b),
                ("MC.NUM.LEMMA_ROUNDED_UP_QUOTIENT_REMAINDER", b - r if r else b),
            ]
            if ask == "r"
            else [
                ("MC.NUM.LEMMA_REMAINDER_GIVEN", r),
                ("MC.NUM.LEMMA_QUOTIENT_ROUNDED_UP", qq + 1),
                ("MC.NUM.LEMMA_DIVISOR_GIVEN", b),
                ("MC.NUM.LEMMA_QUOTIENT_ONE_LESS", qq - 1),
            ]
        )
        word = "remainder" if ask == "r" else "quotient"

        def closed(spec: Mapping[str, Any]) -> Any:
            m = spec["model"]
            return _ans(m["a"] % m["b"] if m["ask"] == "r" else m["a"] // m["b"])

        def enum(spec: Mapping[str, Any]) -> Any:
            m = spec["model"]
            left, count = m["a"], 0
            while left >= m["b"]:  # take the divisor away until what is left is smaller
                left -= m["b"]
                count += 1
            return _ans(left if m["ask"] == "r" else count)

        def sym(spec: Mapping[str, Any]) -> Any:
            m = spec["model"]
            av, bv = sympy.Integer(m["a"]), sympy.Integer(m["b"])
            return _ans(int(av % bv if m["ask"] == "r" else av // bv))

        return _build(
            self,
            tpl,
            p,
            key=key,
            model={"a": a, "b": b, "ask": ask},
            wrong=wrong,
            stem=pick(
                [
                    f"By Euclid's division lemma, {a} = {b} × q + r with 0 ≤ r < {b}. What is the {word}?",
                    f"Write {a} in the form {b}q + r with 0 ≤ r < {b}. Find the {word}.",
                ],
                {"v": a + b},
            ),
            steps=[
                f"Euclid's lemma says a = b × q + r with 0 ≤ r < b. Here a = {a} and b = {b}.",
                f"{b} goes into {a} exactly {qq} times, since {b} × {qq} = {b * qq}, and {a} − {b * qq} = {r}.",
                f"So q = {qq} and r = {r}. The {word} is {key}.",
            ],
            hints=[
                pick(
                    [
                        "Think of the division as sharing out the number into equal groups.",
                        "How many whole times does the divisor fit into the number?",
                        "The remainder must always be smaller than the divisor.",
                    ],
                    p,
                ),
                "Find the biggest multiple of the divisor that does not go past the number. The gap left over is the remainder.",
                "Full method: divide, keep the whole-number quotient, multiply it back by the divisor, and subtract from the number to get the remainder. Check that 0 ≤ remainder < divisor.",
            ],
            diff=clamp_difficulty(0.2, b, qq // 5, steps=3),
            steps_n=3,
            prediction="Should the remainder be bigger or smaller than the divisor?",
            methods=_methods("real_lemma", closed, enum, sym, "division_lemma"),
            slug=_slug(b, qq, r, ask),
        )


# ---------------------------------------------------------------- 3. HCF and LCM from prime factors


class PrimeFactors(Family):
    id = "real_fta"

    def build(self, tpl: Mapping[str, Any], p: Mapping[str, Any]) -> Built:
        ea = [p["a2"], p["a3"], p["a5"]]
        eb = [p["b2"], p["b3"], p["b5"]]
        primes = [2, 3, 5]
        a = 1
        b = 1
        for pr, x, y in zip(primes, ea, eb, strict=True):
            a *= pr**x
            b *= pr**y
        if a < 6 or b < 6 or a == b or a % b == 0 or b % a == 0:
            raise IllPosed("numbers_must_be_different_and_neither_divides_the_other")
        hcf, lcm = gcd(a, b), a * b // gcd(a, b)
        ask = p["ask"]
        key = hcf if ask == "hcf" else lcm
        shared = 1
        every = 1
        for pr, x, y in zip(primes, ea, eb, strict=True):
            if x and y:
                shared *= pr
            if x or y:
                every *= pr
        wrong = [
            ("MC.NUM.FTA_OTHER_ONE", lcm if ask == "hcf" else hcf),
            ("MC.NUM.FTA_PRODUCT", a * b),
            ("MC.NUM.FTA_PRIMES_ONCE", shared if ask == "hcf" else every),
            ("MC.NUM.FTA_LARGER_NUMBER", max(a, b)),
            ("MC.NUM.FTA_SMALLER_NUMBER", min(a, b)),
        ]

        def closed(spec: Mapping[str, Any]) -> Any:
            m = spec["model"]
            lo = [min(x, y) for x, y in zip(m["ea"], m["eb"], strict=True)]
            hi = [max(x, y) for x, y in zip(m["ea"], m["eb"], strict=True)]
            use = lo if m["ask"] == "hcf" else hi
            val = 1
            for pr, e in zip(m["primes"], use, strict=True):
                val *= pr**e
            return _ans(val)

        def enum(spec: Mapping[str, Any]) -> Any:
            m = spec["model"]
            x = y = 1
            for pr, e1, e2 in zip(m["primes"], m["ea"], m["eb"], strict=True):
                x *= pr**e1
                y *= pr**e2
            if m["ask"] == "hcf":  # the largest number that divides both, by trial
                best = 1
                for t in range(1, min(x, y) + 1):
                    if x % t == 0 and y % t == 0:
                        best = t
                return _ans(best)
            t = max(x, y)  # the smallest number both divide into, by counting up
            while t % x or t % y:
                t += 1
            return _ans(t)

        def sym(spec: Mapping[str, Any]) -> Any:
            m = spec["model"]
            x = y = 1
            for pr, e1, e2 in zip(m["primes"], m["ea"], m["eb"], strict=True):
                x *= pr**e1
                y *= pr**e2
            return _ans(int(sympy.gcd(x, y) if m["ask"] == "hcf" else sympy.lcm(x, y)))

        def fac(e: list[int]) -> str:
            parts = [
                f"{pr}^{x}" if x > 1 else str(pr) for pr, x in zip(primes, e, strict=True) if x
            ]
            return " × ".join(parts)

        word = "HCF" if ask == "hcf" else "LCM"
        rule = "smaller" if ask == "hcf" else "bigger"
        return _build(
            self,
            tpl,
            p,
            key=key,
            model={"primes": primes, "ea": ea, "eb": eb, "ask": ask},
            wrong=wrong,
            stem=pick(
                [
                    f"Find the {word} of {a} and {b} by writing each as a product of primes.",
                    f"Use prime factorisation to find the {word} of {a} and {b}.",
                ],
                {"v": a + b},
            ),
            steps=[
                f"Prime factorisation: {a} = {fac(ea)} and {b} = {fac(eb)}.",
                f"For the {word}, take each prime with the {rule} of its two powers"
                + (
                    " (only primes in both numbers)."
                    if ask == "hcf"
                    else " (every prime that appears)."
                ),
                f"Multiply them: the {word} is {key}.",
            ],
            hints=[
                pick(
                    [
                        "Break each number down into primes first.",
                        "Which primes appear in both numbers, and how many times in each?",
                        "Write both numbers as products of prime powers before comparing them.",
                    ],
                    p,
                ),
                "Compare the powers of each prime in the two numbers, then decide which power to keep for this question.",
                "Full method: HCF takes each common prime with its smaller power. LCM takes each prime that appears with its bigger power. Multiply the chosen powers.",
            ],
            diff=clamp_difficulty(0.4, a // 20, b // 20, steps=4),
            steps_n=4,
            prediction="Should the answer be smaller than both numbers, between them, or bigger than both?",
            methods=_methods("real_fta", closed, enum, sym, "prime_factorisation"),
            slug=_slug(*ea, *eb, ask),
        )


# ---------------------------------------------------------------- 4. when a decimal terminates


class DecimalPlaces(Family):
    id = "real_decimal"

    def build(self, tpl: Mapping[str, Any], p: Mapping[str, Any]) -> Built:
        m2, m5, num = p["m"], p["n"], p["num"]
        den = 2**m2 * 5**m5
        if den < 4 or gcd(num, den) != 1 or num >= den * 3:
            raise IllPosed("fraction_must_be_in_lowest_terms_and_denominator_big_enough")
        key = max(m2, m5)
        wrong = [
            ("MC.NUM.DECIMAL_ADD_POWERS", m2 + m5),
            ("MC.NUM.DECIMAL_SMALLER_POWER", min(m2, m5) if min(m2, m5) else m2 + m5 + 1),
            ("MC.NUM.DECIMAL_POWER_OF_TWO_ONLY", m2 if m2 else m5 + 1),
            ("MC.NUM.DECIMAL_POWER_OF_FIVE_ONLY", m5 if m5 else m2 + 1),
            ("MC.NUM.DECIMAL_DIGITS_OF_DENOMINATOR", len(str(den))),
            ("MC.NUM.DECIMAL_ONE_TOO_MANY", key + 1),
            ("MC.NUM.DECIMAL_ONE_TOO_FEW", key - 1),
            ("MC.NUM.DECIMAL_DOUBLE", 2 * key),
        ]

        def closed(spec: Mapping[str, Any]) -> Any:
            m = spec["model"]
            return _ans(max(m["m"], m["n"]))

        def enum(spec: Mapping[str, Any]) -> Any:
            m = spec["model"]
            d = 2 ** m["m"] * 5 ** m["n"]
            k = 0
            while (
                m["num"] * 10**k
            ) % d:  # multiply by 10 until the fraction becomes a whole number
                k += 1
            return _ans(k)

        def sym(spec: Mapping[str, Any]) -> Any:
            m = spec["model"]
            d = 2 ** m["m"] * 5 ** m["n"]
            exps = sympy.factorint(d)
            return _ans(max(exps.get(2, 0), exps.get(5, 0)))

        return _build(
            self,
            tpl,
            p,
            key=key,
            model={"m": m2, "n": m5, "num": num},
            wrong=wrong,
            stem=pick(
                [
                    f"The decimal expansion of {num}/{den} terminates. After how many places of decimals does it end?",
                    f"{num}/{den} is a terminating decimal. How many digits come after the decimal point?",
                ],
                {"v": num + den},
            ),
            steps=[
                f"Write the denominator in prime factors: {den} = 2^{m2} × 5^{m5}.",
                "To turn the denominator into a power of 10, make both powers equal to the bigger one.",
                f"The bigger power is {key}, so the denominator becomes 10^{key} and the decimal ends after {key} places.",
            ],
            hints=[
                pick(
                    [
                        "Break the denominator into its prime factors.",
                        "Decimals end when the denominator can be turned into ten, one hundred, one thousand and so on.",
                        "Which primes can sit in the denominator if the decimal is to end?",
                    ],
                    p,
                ),
                "Look at the powers of two and of five in the denominator. To get ten, one hundred or one thousand you need as many twos as fives.",
                "Full method: write the denominator as a power of two times a power of five. Multiply top and bottom so that both powers match the larger one. The number of decimal places is that larger power.",
            ],
            diff=clamp_difficulty(0.35, m2, m5, steps=3),
            steps_n=3,
            prediction="Will a bigger power of 2 or 5 in the denominator mean more decimal places or fewer?",
            methods=_methods("real_decimal", closed, enum, sym, "terminating_decimal"),
            slug=_slug(m2, m5, num),
        )


REAL_FAMILIES: dict[str, Family] = {
    f.id: f for f in (EuclidHCF(), DivisionLemma(), PrimeFactors(), DecimalPlaces())
}
