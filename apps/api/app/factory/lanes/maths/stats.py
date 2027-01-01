# ruff: noqa: E501
"""Statistics families (Class 10): mean, median and mode of grouped data.

Each build takes one of 94 fixed frequency rows (five classes), the first `k` classes of it, a start
and a class width. It is refused (ill-posed) unless the answer is a whole number, the modal class is
unique and not at an end (mode), and three distinct wrong options are also whole numbers. Three
independent LANE methods compute each answer from the structured model: a closed form, a definition-level
method (expanding the data, scanning the cumulative column, or finding the modal class by search),
and SymPy rationals. Two must agree before a stamp.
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
FREQS: list[tuple[int, ...]] = [
    (9, 10, 14, 9, 9), (10, 11, 5, 4, 14), (10, 9, 12, 11, 14), (4, 3, 9, 6, 4), (3, 10, 14, 13, 12),
    (2, 11, 8, 9, 12), (13, 11, 12, 4, 11), (2, 10, 3, 2, 2), (5, 5, 11, 2, 14), (9, 7, 9, 11, 5),
    (10, 5, 12, 6, 9), (2, 12, 3, 9, 12), (6, 8, 10, 3, 13), (6, 7, 14, 5, 10), (6, 2, 3, 11, 14),
    (3, 8, 3, 6, 8), (3, 2, 12, 2, 5), (5, 2, 9, 8, 13), (8, 8, 3, 11, 12), (5, 14, 12, 6, 7),
    (3, 6, 7, 2, 8), (14, 3, 4, 5, 13), (3, 2, 2, 9, 14), (9, 4, 12, 10, 5), (9, 10, 5, 13, 14),
    (4, 8, 12, 8, 3), (8, 8, 5, 2, 6), (14, 11, 6, 2, 5), (4, 8, 11, 12, 11), (3, 2, 4, 5, 9),
    (6, 2, 14, 11, 7), (6, 8, 3, 3, 3), (5, 11, 12, 5, 2), (11, 7, 7, 11, 9), (4, 11, 9, 11, 4),
    (8, 4, 12, 4, 6), (5, 11, 5, 13, 5), (4, 13, 12, 10, 5), (12, 8, 9, 11, 3), (8, 2, 3, 3, 2),
    (8, 14, 14, 8, 11), (8, 5, 8, 9, 10), (11, 14, 11, 12, 2), (5, 2, 2, 12, 7),
    (11, 5, 7, 2, 5), (3, 5, 14, 11, 11), (4, 12, 12, 2, 9), (7, 9, 13, 11, 6),
    (7, 13, 2, 13, 7), (10, 4, 4, 12, 6), (8, 2, 6, 4, 10), (13, 3, 12, 10, 12),
    (6, 4, 10, 10, 14), (2, 13, 10, 3, 7), (3, 8, 14, 14, 13), (12, 3, 6, 3, 6),
    (10, 7, 4, 3, 12), (14, 3, 8, 3, 12), (3, 4, 7, 10, 8), (4, 4, 13, 12, 11),
    (2, 3, 4, 7, 4), (7, 8, 3, 2, 10), (14, 6, 14, 6, 14), (10, 5, 6, 2, 7),
    (13, 14, 13, 10, 2), (5, 2, 13, 12, 8), (13, 8, 8, 13, 8), (13, 5, 14, 10, 8),
    (4, 3, 6, 11, 6), (8, 7, 2, 3, 10),
    (5, 14, 8, 6, 11), (9, 10, 6, 4, 3), (12, 15, 3, 4, 14), (2, 9, 12, 10, 5),
    (11, 16, 11, 9, 9), (12, 8, 16, 14, 3), (9, 12, 5, 4, 7), (4, 16, 8, 5, 10),
    (7, 12, 7, 7, 10), (9, 11, 3, 8, 10), (7, 10, 16, 12, 3), (9, 10, 16, 12, 2),
    (2, 12, 13, 4, 11), (9, 11, 9, 5, 5), (8, 5, 14, 8, 5), (2, 2, 14, 6, 9),
    (12, 12, 16, 12, 15), (9, 13, 12, 12, 7), (10, 15, 10, 2, 11), (12, 16, 10, 13, 13),
    (3, 13, 16, 14, 11), (6, 7, 13, 9, 8), (5, 4, 16, 13, 3), (3, 9, 13, 12, 12),
]  # fmt: skip


def _ans(v: Fraction) -> dict[str, Any]:
    return scalar(v)[0]


def _rows(p: Mapping[str, Any]) -> tuple[list[int], list[tuple[int, int]], int]:
    k, w, s = p["k"], p["w"], p["s"]
    freq = list(FREQS[p["row"]][:k])
    classes = [(s + w * i, s + w * (i + 1)) for i in range(k)]
    return freq, classes, w


def _table(freq: list[int], classes: list[tuple[int, int]]) -> str:
    return "; ".join(f"{lo}-{hi}: {f}" for (lo, hi), f in zip(classes, freq, strict=True))


def _model(fam: str, p: Mapping[str, Any]) -> dict[str, Any]:
    freq, classes, w = _rows(p)
    return {"family": fam, "freq": freq, "lower": classes[0][0], "w": w}


def _median_class(freq: list[int]) -> tuple[int, int]:
    n, cf = sum(freq), 0
    for i, f in enumerate(freq):
        if F(cf + f) >= F(n, 2):
            return i, cf
        cf += f
    raise ValueError("no median class")


# ---------------------------------------------------------------- 1. mean of grouped data


class GroupedMean(Family):
    id = "stat_mean"

    def build(self, tpl: Mapping[str, Any], p: Mapping[str, Any]) -> Built:
        freq, classes, w = _rows(p)
        marks = [F(lo + hi, 2) for lo, hi in classes]
        n = sum(freq)
        total = sum((f * x for f, x in zip(freq, marks, strict=True)), F(0))
        key = total / n
        _need_whole(key)
        wrong = [
            ("MC.STAT.MEAN_UNWEIGHTED", sum(marks, F(0)) / len(marks)),
            ("MC.STAT.MEAN_DIVIDED_BY_CLASSES", total / len(freq)),
            (
                "MC.STAT.MEAN_LOWER_LIMITS",
                F(sum(f * lo for f, (lo, _) in zip(freq, classes, strict=True)), n),
            ),
            ("MC.STAT.MEAN_NOT_DIVIDED", total),
            (
                "MC.STAT.MEAN_UPPER_LIMITS",
                F(sum(f * hi for f, (_, hi) in zip(freq, classes, strict=True)), n),
            ),
        ]

        def closed(spec: Mapping[str, Any]) -> Any:
            m = spec["model"]
            xs = [F(2 * m["lower"] + m["w"] * (2 * i + 1), 2) for i in range(len(m["freq"]))]
            return _ans(sum(f * x for f, x in zip(m["freq"], xs, strict=True)) / sum(m["freq"]))

        def enum(spec: Mapping[str, Any]) -> Any:
            m = spec["model"]
            data: list[Fraction] = []
            for i, f in enumerate(m["freq"]):  # write every observation out, one by one
                data.extend([F(2 * m["lower"] + m["w"] * (2 * i + 1), 2)] * f)
            return _ans(sum(data, F(0)) / len(data))

        def sym(spec: Mapping[str, Any]) -> Any:
            m = spec["model"]
            xs = [
                sympy.Rational(2 * m["lower"] + m["w"] * (2 * i + 1), 2)
                for i in range(len(m["freq"]))
            ]
            val = sum(
                (sympy.Integer(f) * x for f, x in zip(m["freq"], xs, strict=True)), sympy.Integer(0)
            ) / sum(m["freq"])
            return _ans(_sym(sympy.nsimplify(val)))

        return Built(
            spec=_spec(scalar(key)[2], _model(self.id, p)),
            answer=_ans(key),
            witness=scalar(key)[1],
            stem=pick(
                [
                    f"The marks of {n} students are grouped as class interval: number of students. {_table(freq, classes)}. Find the mean mark.",
                    f"A survey of {n} families gives the following table of class interval: frequency. {_table(freq, classes)}. What is the mean of the data?",
                ],
                {"v": p["row"] + p["s"] + p["k"]},
            ),
            steps=[
                "For grouped data, take the middle value (class mark) of each class and weight it by the class frequency.",
                f"Class marks: {', '.join(fstr(x) for x in marks)}. The total of frequency × class mark is {fstr(total)} and the number of observations is {n}.",
                f"Mean = {fstr(total)} ÷ {n} = {fstr(key)}.",
            ],
            hints=[
                pick(
                    [
                        "Each class stands in for its middle value, so find the middle value of every class first.",
                        "Think about which value should represent all the observations inside one class.",
                        "The classes have different frequencies, so their middle values should not count equally.",
                    ],
                    p,
                ),
                "Multiply every class mark by its frequency, add up these products, and divide by the total frequency, not by the number of classes.",
                "Full method: class mark = (lower limit + upper limit) ÷ 2. Mean = total of (frequency × class mark) ÷ total of frequencies.",
            ],
            wrong=[(mc, _ans(v), fstr(v)) for mc, v in _whole_first(wrong)],
            key_text=fstr(key),
            tokens=[fstr(key)],
            difficulty=clamp_difficulty(0.4, p["k"], p["row"] // 10, steps=4),
            role="procedure",
            prediction="Which class has the biggest frequency, and so which way should the mean lean?",
            methods=_methods("stat_mean", closed, enum, sym, "grouped_mean"),
            slug=_slug(p["row"], p["s"], w, p["k"]),
            tags=[f"marks:{tpl['form']['marks']}", "steps:4"],
        )


# ---------------------------------------------------------------- 2. median of grouped data


class GroupedMedian(Family):
    id = "stat_median"

    def build(self, tpl: Mapping[str, Any], p: Mapping[str, Any]) -> Built:
        freq, classes, w = _rows(p)
        n = sum(freq)
        i, cf = _median_class(freq)
        lo, hi = classes[i]
        f = freq[i]
        key = lo + (F(n, 2) - cf) / f * w
        _need_whole(key)
        wrong = [
            ("MC.STAT.MEDIAN_LOWER_LIMIT", F(lo)),
            ("MC.STAT.MEDIAN_CLASS_MIDDLE", F(lo + hi, 2)),
            ("MC.STAT.MEDIAN_NO_WIDTH", lo + (F(n, 2) - cf) / f),
            ("MC.STAT.MEDIAN_N_NOT_HALVED", lo + (F(n) - cf) / f * w),
            ("MC.STAT.MEDIAN_UPPER_LIMIT", F(hi)),
        ]

        def closed(spec: Mapping[str, Any]) -> Any:
            m = spec["model"]
            fr, ww, lw = m["freq"], m["w"], m["lower"]
            tot, run = sum(fr), 0
            for j, x in enumerate(fr):
                if F(run + x) >= F(tot, 2):
                    return _ans(lw + ww * j + (F(tot, 2) - run) / x * ww)
                run += x
            raise ValueError("no median class")

        def enum(spec: Mapping[str, Any]) -> Any:
            m = spec["model"]
            fr, ww, lw = m["freq"], m["w"], m["lower"]
            half = F(sum(fr), 2)
            seen = F(0)
            for j, x in enumerate(
                fr
            ):  # scan the cumulative column; inside the class, spread x observations evenly
                if seen + x >= half:
                    per_observation = F(ww, x)  # width of axis that one observation covers
                    return _ans(F(lw + ww * j) + (half - seen) * per_observation)
                seen += x
            raise ValueError("no median")

        def sym(spec: Mapping[str, Any]) -> Any:
            m = spec["model"]
            fr, ww, lw = m["freq"], m["w"], m["lower"]
            half = sympy.Rational(sum(fr), 2)
            run = 0
            x = sympy.Symbol("x")
            for j, fj in enumerate(fr):
                if run + fj >= half:
                    low = lw + ww * j
                    sol = sympy.solve(sympy.Eq(run + sympy.Integer(fj) * (x - low) / ww, half), x)
                    return _ans(_sym(sympy.Rational(sol[0])))
                run += fj
            raise ValueError("no median class")

        return Built(
            spec=_spec(scalar(key)[2], _model(self.id, p)),
            answer=_ans(key),
            witness=scalar(key)[1],
            stem=pick(
                [
                    f"The ages of {n} people are grouped as class interval: frequency. {_table(freq, classes)}. Find the median.",
                    f"For the following data of {n} observations, class interval: frequency. {_table(freq, classes)}. What is the median?",
                ],
                {"v": p["row"] + p["s"] + p["k"]},
            ),
            steps=[
                f"Total frequency n = {n}, so n/2 = {fstr(F(n, 2))}. Find the first class whose cumulative frequency is at least n/2.",
                f"The median class is {lo}-{hi}. Its lower limit is {lo}, the cumulative frequency before it is {cf}, its frequency is {f} and the class width is {w}.",
                f"Median = {lo} + ({fstr(F(n, 2))} − {cf})/{f} × {w} = {fstr(key)}.",
            ],
            hints=[
                pick(
                    [
                        "Find the middle position of the whole data first. Which class does that position fall in?",
                        "Add up the frequencies from the first class onwards until you pass half of all the observations.",
                        "Start by working out half of the total frequency.",
                    ],
                    p,
                ),
                "Once you know the median class, you need its lower limit, the cumulative frequency before it, its own frequency and the class width.",
                "Full method: median = l + ((n/2 − cf) ÷ f) × h, where l is the lower limit of the median class, cf the cumulative frequency before it, f its frequency and h the class width.",
            ],
            wrong=[(mc, _ans(v), fstr(v)) for mc, v in _whole_first(wrong)],
            key_text=fstr(key),
            tokens=[fstr(key)],
            difficulty=clamp_difficulty(0.55, p["k"], p["row"] // 10, steps=4),
            role="procedure",
            prediction="Will the median lie in the first half of the class intervals or the second half?",
            methods=_methods("stat_median", closed, enum, sym, "grouped_median"),
            slug=_slug(p["row"], p["s"], w, p["k"]),
            tags=[f"marks:{tpl['form']['marks']}", "steps:4"],
        )


# ---------------------------------------------------------------- 3. mode of grouped data


class GroupedMode(Family):
    id = "stat_mode"

    def build(self, tpl: Mapping[str, Any], p: Mapping[str, Any]) -> Built:
        freq, classes, w = _rows(p)
        top = max(freq)
        if freq.count(top) != 1:
            raise IllPosed("modal_class_not_unique")
        i = freq.index(top)
        if i in (0, len(freq) - 1):
            raise IllPosed("modal_class_at_an_end")
        f0, f1, f2 = freq[i - 1], freq[i], freq[i + 1]
        lo, hi = classes[i]
        key = lo + F(f1 - f0, 2 * f1 - f0 - f2) * w
        _need_whole(key)
        n = sum(freq)
        wrong = [
            ("MC.STAT.MODE_LOWER_LIMIT", F(lo)),
            ("MC.STAT.MODE_CLASS_MIDDLE", F(lo + hi, 2)),
            ("MC.STAT.MODE_NEIGHBOURS_SWAPPED", lo + F(f1 - f2, 2 * f1 - f0 - f2) * w),
            ("MC.STAT.MODE_WRONG_DENOMINATOR", lo + F(f1 - f0, f1 + f0 + f2) * w),
            ("MC.STAT.MODE_UPPER_LIMIT", F(hi)),
        ]

        def closed(spec: Mapping[str, Any]) -> Any:
            m = spec["model"]
            fr, ww, lw = m["freq"], m["w"], m["lower"]
            j = fr.index(max(fr))
            return _ans(lw + ww * j + F(fr[j] - fr[j - 1], 2 * fr[j] - fr[j - 1] - fr[j + 1]) * ww)

        def enum(spec: Mapping[str, Any]) -> Any:
            m = spec["model"]
            fr = m["freq"]
            best = 0
            for j in range(
                len(fr)
            ):  # find the modal class by comparing every class with the best so far
                if fr[j] > fr[best]:
                    best = j
            before, after = fr[best - 1], fr[best + 1]
            gain, den = fr[best] - before, 2 * fr[best] - before - after
            return _ans(F(m["lower"] + m["w"] * best) + F(m["w"] * gain, den))

        def sym(spec: Mapping[str, Any]) -> Any:
            m = spec["model"]
            fr = m["freq"]
            j = max(range(len(fr)), key=lambda t: fr[t])
            low = sympy.Integer(m["lower"] + m["w"] * j)
            val = (
                low + sympy.Rational(fr[j] - fr[j - 1], 2 * fr[j] - fr[j - 1] - fr[j + 1]) * m["w"]
            )
            return _ans(_sym(sympy.nsimplify(val)))

        return Built(
            spec=_spec(scalar(key)[2], _model(self.id, p)),
            answer=_ans(key),
            witness=scalar(key)[1],
            stem=pick(
                [
                    f"The daily wages of {n} workers are grouped as class interval: number of workers. {_table(freq, classes)}. Find the mode.",
                    f"For the following grouped data of {n} observations, class interval: frequency. {_table(freq, classes)}. What is the mode?",
                ],
                {"v": p["row"] + p["s"] + p["k"]},
            ),
            steps=[
                f"The modal class is the class with the highest frequency: {lo}-{hi}, with frequency {f1}.",
                f"The frequency before it is {f0} and the frequency after it is {f2}. The class width is {w}.",
                f"Mode = {lo} + ({f1} − {f0}) / (2 × {f1} − {f0} − {f2}) × {w} = {fstr(key)}.",
            ],
            hints=[
                pick(
                    [
                        "Look for the class with the largest frequency. It is the most crowded one.",
                        "Which class has the most observations?",
                        "The mode of grouped data lies inside the most crowded class, so find that class first.",
                    ],
                    p,
                ),
                "Note the frequency of the modal class and of the classes just before and just after it, together with the lower limit and the class width.",
                "Full method: mode = l + ((f1 − f0) ÷ (2 × f1 − f0 − f2)) × h, where f1 is the modal class frequency, f0 the one before it, f2 the one after it, and l and h are the lower limit and width of the modal class.",
            ],
            wrong=[(mc, _ans(v), fstr(v)) for mc, v in _whole_first(wrong)],
            key_text=fstr(key),
            tokens=[fstr(key)],
            difficulty=clamp_difficulty(0.5, p["k"], p["row"] // 10, steps=4),
            role="procedure",
            prediction="Will the mode lie closer to the lower or the upper end of the modal class?",
            methods=_methods("stat_mode", closed, enum, sym, "grouped_mode"),
            slug=_slug(p["row"], p["s"], w, p["k"]),
            tags=[f"marks:{tpl['form']['marks']}", "steps:4"],
        )


# ---------------------------------------------------------------- 4. cumulative frequency


class CumulativeFrequency(Family):
    id = "stat_cumulative"

    def build(self, tpl: Mapping[str, Any], p: Mapping[str, Any]) -> Built:
        freq, classes, w = _rows(p)
        j, below = p["j"], p["dir"] == "less"
        k = len(freq)
        if below and j >= k - 1:
            raise IllPosed("limit_at_the_last_class")
        if not below and j < 1:
            raise IllPosed("limit_at_the_first_class")
        if j >= k:
            raise IllPosed("class_out_of_range")
        n = sum(freq)
        if below:
            key = F(sum(freq[: j + 1]))
            limit = classes[j][1]
            wrong = [
                ("MC.STAT.CUM_CLASS_ONLY", F(freq[j])),
                ("MC.STAT.CUM_ONE_CLASS_SHORT", F(sum(freq[:j]))),
                ("MC.STAT.CUM_ONE_CLASS_EXTRA", F(sum(freq[: j + 2]))),
                ("MC.STAT.CUM_WRONG_DIRECTION", F(sum(freq[j + 1 :]))),
                ("MC.STAT.CUM_TOTAL", F(n)),
            ]
            ask = f"How many observations are less than {limit}?"
        else:
            key = F(sum(freq[j:]))
            limit = classes[j][0]
            wrong = [
                ("MC.STAT.CUM_CLASS_ONLY", F(freq[j])),
                ("MC.STAT.CUM_ONE_CLASS_SHORT", F(sum(freq[j + 1 :]))),
                ("MC.STAT.CUM_ONE_CLASS_EXTRA", F(sum(freq[j - 1 :]))),
                ("MC.STAT.CUM_WRONG_DIRECTION", F(sum(freq[:j]))),
                ("MC.STAT.CUM_TOTAL", F(n)),
            ]
            ask = f"How many observations are {limit} or more?"
        _need_whole(key)
        seen: set[Fraction] = {key}
        distinct: list[tuple[str, Fraction]] = []
        for mc, v in wrong:  # zero and repeated values are not real options
            if v > 0 and v not in seen:
                seen.add(v)
                distinct.append((mc, v))

        def closed(spec: Mapping[str, Any]) -> Any:
            m = spec["model"]
            fr = m["freq"]
            return _ans(F(sum(fr[: m["j"] + 1]) if m["dir"] == "less" else sum(fr[m["j"] :])))

        def enum(spec: Mapping[str, Any]) -> Any:
            m = spec["model"]
            limit_value = (
                m["lower"] + m["w"] * (m["j"] + 1)
                if m["dir"] == "less"
                else m["lower"] + m["w"] * m["j"]
            )
            count = 0
            for i, f in enumerate(m["freq"]):  # place every observation at its class lower limit
                for _ in range(f):
                    start = m["lower"] + m["w"] * i
                    if m["dir"] == "less":
                        count += 1 if start + m["w"] <= limit_value else 0
                    else:
                        count += 1 if start >= limit_value else 0
            return _ans(F(count))

        def sym(spec: Mapping[str, Any]) -> Any:
            m = spec["model"]
            fr = [sympy.Integer(x) for x in m["freq"]]
            part = fr[: m["j"] + 1] if m["dir"] == "less" else fr[m["j"] :]
            return _ans(_sym(sympy.Add(*part)))

        model = _model(self.id, p)
        model["j"], model["dir"] = j, p["dir"]
        return Built(
            spec=_spec(scalar(key)[2], model),
            answer=_ans(key),
            witness=scalar(key)[1],
            stem=pick(
                [
                    f"The marks of {n} students are grouped as class interval: number of students. {_table(freq, classes)}. {ask}",
                    f"A survey of {n} workers gives the following table of class interval: frequency. {_table(freq, classes)}. {ask}",
                ],
                {"v": p["row"] + p["s"] + p["k"] + j},
            ),
            steps=[
                "A cumulative frequency adds up the frequencies of all the classes on one side of a limit.",
                (
                    f"The limit {limit} is the upper limit of the class {classes[j][0]}-{classes[j][1]}, so add the frequencies from the first class up to that class."
                    if below
                    else f"The limit {limit} is the lower limit of the class {classes[j][0]}-{classes[j][1]}, so add the frequencies from that class to the last class."
                ),
                f"Total = {' + '.join(str(x) for x in (freq[: j + 1] if below else freq[j:]))} = {fstr(key)}.",
            ],
            hints=[
                pick(
                    [
                        "Decide first whether the question counts the observations below the limit or above it.",
                        "Picture the classes in order along the number line and mark where the limit falls.",
                        "Only classes that sit completely on the correct side of the limit should be counted.",
                        "Look at which end of the table the question is asking about.",
                    ],
                    p,
                ),
                "Add up the frequencies of every class on that side of the limit, one after the other, and stop where the limit is.",
                "Full method: a less-than cumulative frequency adds the frequencies from the first class up to the class whose upper limit is the given value. A more-than one adds from the class whose lower limit is the given value to the last class.",
            ],
            wrong=[(mc, _ans(v), fstr(v)) for mc, v in _whole_first(distinct)],
            key_text=fstr(key),
            tokens=[fstr(key)],
            difficulty=clamp_difficulty(0.3, p["k"], p["row"] // 10, steps=3),
            role="procedure",
            prediction="Will the answer be more or less than half of all the observations?",
            methods=_methods("stat_cumulative", closed, enum, sym, "cumulative_frequency"),
            slug=_slug(p["row"], p["s"], w, p["k"], j, p["dir"]),
            tags=[f"marks:{tpl['form']['marks']}", "steps:3"],
        )


STAT_FAMILIES: dict[str, Family] = {
    f.id: f for f in (GroupedMean(), GroupedMedian(), GroupedMode(), CumulativeFrequency())
}
