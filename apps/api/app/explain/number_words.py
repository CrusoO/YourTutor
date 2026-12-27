"""Spell numbers as digits, so the answer guard also catches "twelve" and Devanagari digits.

The leak check compares digits. A reply that says "the result is twelve" would pass it, so the
guard checks the text twice: as written, and with spelled-out English numbers and Devanagari
digits turned into ordinary ones.

Known gap: Hindi and Hinglish number *words* (for example "barah") are not converted. They need a
reviewed word list from a native speaker; until then they are not caught.
"""

from __future__ import annotations

import re
import unicodedata

_UNITS = {
    "zero": 0, "one": 1, "two": 2, "three": 3, "four": 4, "five": 5, "six": 6, "seven": 7,
    "eight": 8, "nine": 9, "ten": 10, "eleven": 11, "twelve": 12, "thirteen": 13,
    "fourteen": 14, "fifteen": 15, "sixteen": 16, "seventeen": 17, "eighteen": 18,
    "nineteen": 19, "dozen": 12,
}  # fmt: skip
_TENS = {
    "twenty": 20, "thirty": 30, "forty": 40, "fourty": 40, "fifty": 50, "sixty": 60,
    "seventy": 70, "eighty": 80, "ninety": 90,
}  # fmt: skip
_SCALES = {"hundred": 100, "thousand": 1000}
_NEGATIVE = {"negative", "minus"}
_DEVANAGARI = str.maketrans("०१२३४५६७८९", "0123456789")
_TOKEN = re.compile(r"[A-Za-z]+|\d+|\s+|[^\sA-Za-z\d]")


def _is_number_word(word: str) -> bool:
    return word in _UNITS or word in _TENS or word in _SCALES


def _value(words: list[str]) -> int:
    """The number a run of number words spells, e.g. ["one", "hundred", "five"] -> 105."""
    total = 0
    current = 0
    for word in words:
        if word in _UNITS:
            current += _UNITS[word]
        elif word in _TENS:
            current += _TENS[word]
        elif word == "hundred":
            current = max(current, 1) * 100
        else:  # thousand
            total += max(current, 1) * 1000
            current = 0
    return total + current


def _joins(prev: str, word: str) -> bool:
    """Can `word` continue a number that so far ends in `prev`? ("twenty" "one", "two" "hundred")"""
    if word in _SCALES:
        return prev in _UNITS or prev in _TENS or (prev == "hundred" and word == "thousand")
    if prev in _TENS:
        return word in _UNITS and 1 <= _UNITS[word] <= 9
    if prev in _SCALES:
        return word in _UNITS or word in _TENS
    return False


def words_to_digits(text: str) -> str:
    """`text` with spelled-out English numbers and Devanagari digits written as digits.

    "x is negative twenty-one" -> "x is -21"; "a hundred and five" -> "105"; "one two three"
    stays three numbers; other words are kept.
    """
    tokens = _TOKEN.findall(text.translate(_DEVANAGARI))
    out: list[str] = []
    i = 0
    while i < len(tokens):
        word = tokens[i].lower()
        sign = ""
        start = i
        if word in _NEGATIVE:
            start = _skip_gap(tokens, i + 1)
            if start >= len(tokens) or not _is_number_word(tokens[start].lower()):
                out.append(tokens[i])
                i += 1
                continue
            sign = "-"
        elif not _is_number_word(word):
            out.append(tokens[i])
            i += 1
            continue
        run = [tokens[start].lower()]
        end = start + 1
        while True:
            nxt = _skip_gap(tokens, end, allow_and=run[-1] in _SCALES)
            if nxt >= len(tokens):
                break
            candidate = tokens[nxt].lower()
            if not (_is_number_word(candidate) and _joins(run[-1], candidate)):
                break
            run.append(candidate)
            end = nxt + 1
        out.append(f"{sign}{_value(run)}")
        i = end
    return "".join(out)


def _skip_gap(tokens: list[str], start: int, *, allow_and: bool = False) -> int:
    """The index after any spaces, a hyphen and (after hundred or thousand) "and"."""
    k = start
    while k < len(tokens):
        piece = tokens[k]
        if piece.isspace() or piece == "-" or (allow_and and piece.lower() == "and"):
            k += 1
            continue
        break
    return k


# Hindi number words (Devanagari), zero to twenty, the tens, hundred, thousand and the everyday
# fractions. "one" (एक) is left out: it is in every other sentence, as in English. Nepali shares
# many of these words; Nepali-only forms are not read.
_HI = {
    "शून्य": 0, "दो": 2, "तीन": 3, "चार": 4, "पाँच": 5, "पांच": 5, "छह": 6, "छः": 6, "छे": 6,
    "सात": 7, "आठ": 8, "नौ": 9, "दस": 10, "ग्यारह": 11, "बारह": 12, "तेरह": 13, "चौदह": 14,
    "पंद्रह": 15, "पन्द्रह": 15, "सोलह": 16, "सत्रह": 17, "अठारह": 18, "उन्नीस": 19, "बीस": 20,
    "तीस": 30, "चालीस": 40, "पचास": 50, "साठ": 60, "सत्तर": 70, "अस्सी": 80, "नब्बे": 90,
}  # fmt: skip
_HI_SCALE = {"सौ": 100, "हज़ार": 1000, "हजार": 1000, "लाख": 100_000, "करोड़": 10_000_000}
_HI_FRACTION = {
    "आधा": 0.5, "आधी": 0.5, "आधे": 0.5, "चौथाई": 0.25, "तिहाई": 1 / 3, "पौन": 0.75,
    "डेढ़": 1.5, "डेढ": 1.5, "ढाई": 2.5, "सवा": 1.25,
}  # fmt: skip
_HI_PREFIX = {"साढ़े": 0.5, "साढे": 0.5, "सवा": 0.25, "पौने": -0.25}
_HI_WORD = re.compile(r"[\u0900-\u097f]+")


def hindi_numbers(text: str) -> list[float]:
    """The numbers written as Hindi words ("बारह", "दो सौ", "साढ़े तीन", "आधा", "डेढ़"). The word
    for one is not read."""
    norm = lambda w: unicodedata.normalize("NFC", w)  # noqa: E731
    table = {norm(k): v for k, v in _HI.items()}
    scales = {norm(k): v for k, v in _HI_SCALE.items()}
    fractions = {norm(k): v for k, v in _HI_FRACTION.items()}
    prefixes = {norm(k): v for k, v in _HI_PREFIX.items()}
    one = norm("एक")
    words = [norm(w) for w in _HI_WORD.findall(unicodedata.normalize("NFC", text))]
    found: list[float] = []
    i = 0
    while i < len(words):
        word = words[i]
        nxt = words[i + 1] if i + 1 < len(words) else ""
        if word in prefixes and (nxt in table or nxt in scales or nxt == one):
            base = table.get(nxt, scales.get(nxt, 1))
            found.append(base + prefixes[word])
            i += 2
        elif (word in table or word == one) and nxt in scales:
            found.append((table.get(word, 1)) * scales[nxt])
            i += 2
        elif word in table:
            found.append(float(table[word]))
            i += 1
        elif word in scales:
            found.append(float(scales[word]))
            i += 1
        elif word in fractions:
            found.append(fractions[word])
            i += 1
        else:
            i += 1
    return found


# Romanised Hindi (Hinglish), the part that cannot be mistaken for an English word: the fractions,
# the scales, and the numbers from eleven. "do sau" is read; a lone "do", "teen" or "char" is not.
_RO_FRACTION = {"dedh": 1.5, "dhai": 2.5, "adhai": 2.5, "dhaai": 2.5, "aadha": 0.5, "adha": 0.5,
                "aadhi": 0.5, "aadhe": 0.5, "paun": 0.75, "sava": 1.25, "sawa": 1.25}  # fmt: skip
_RO_PREFIX = {"sadhe": 0.5, "saadhe": 0.5, "sava": 0.25, "sawa": 0.25, "paune": -0.25}
_RO_SCALE = {"sau": 100, "hazaar": 1000, "hazar": 1000, "hajar": 1000, "karod": 10_000_000}
_RO_BIG = {"gyarah": 11, "barah": 12, "terah": 13, "chaudah": 14, "pandrah": 15, "solah": 16,
           "satrah": 17, "atharah": 18, "unnis": 19, "bees": 20, "chalis": 40, "pachas": 50,
           "sattar": 70, "assi": 80, "nabbe": 90}  # fmt: skip
_RO_SMALL = {"ek": 1, "do": 2, "teen": 3, "char": 4, "paanch": 5, "panch": 5, "chhe": 6,
             "chhah": 6, "saat": 7, "aath": 8, "nau": 9, "das": 10}  # fmt: skip
_RO_WORD = re.compile(r"[a-z]+")


def romanised_hindi_numbers(text: str) -> list[float]:
    """Numbers written as romanised Hindi words ("dedh", "dhai", "do sau", "sadhe barah")."""
    words = _RO_WORD.findall(text.lower())
    found: list[float] = []
    i = 0
    while i < len(words):
        word = words[i]
        nxt = words[i + 1] if i + 1 < len(words) else ""
        known = nxt in _RO_BIG or nxt in _RO_SMALL
        if word in _RO_PREFIX and known:
            found.append(_RO_BIG.get(nxt) or _RO_SMALL[nxt])
            found[-1] += _RO_PREFIX[word]
            i += 2
        elif (word in _RO_SMALL or word in _RO_BIG) and nxt in _RO_SCALE:
            found.append((_RO_SMALL.get(word) or _RO_BIG[word]) * _RO_SCALE[nxt])
            i += 2
        elif word in _RO_BIG or word in _RO_SCALE:
            found.append(float(_RO_BIG.get(word) or _RO_SCALE[word]))
            i += 1
        elif word in _RO_FRACTION:
            found.append(_RO_FRACTION[word])
            i += 1
        else:
            i += 1
    return found
