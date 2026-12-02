/**
 * Read what a learner typed while Brownie waits for an answer. Pure; the text never leaves the caller.
 * It understands the ways people really write a number: "12", "12 cm", "0,12 m", "about twelve", "it is 5 volts", "half", "2 point 5",
 * and units of the same kind as the one asked for ("1200 mA" when amps were asked). It also tells apart a reply that is not an answer
 * at all: "I don't know" / "stuck" (give up on this step), "hint" / "help" (a small nudge), a question or anything else in words
 * (so the caller can treat it as a new message instead of insisting on a number), and a number in the wrong kind of unit.
 */
export interface AttemptSpec {
  unit: string; // SI unit text
  displayUnit: string; // unit the student was asked in
  scale: number; // displayed number * scale = SI
}

export type Reply =
  | { k: "value"; value: number }
  | { k: "stuck" } // "I don't know", "no idea", "give up"
  | { k: "hint" } // "hint", "help", "a clue"
  | { k: "wrongUnit" } // a number, but of another kind of thing ("12 kg" when metres were asked)
  | { k: "words" } // not an answer: a question or a new request, to be treated as a new message
  | { k: "unclear" }; // looks like an attempt at a number that could not be read ("12 and 13")

const NUMBER_THEN_UNIT = /^([+-]?(?:\d+(?:[.,]\d+)?|[.,]\d+))\s*(.*)$/;

const ONES: Record<string, number> = {
  zero: 0, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, eleven: 11, twelve: 12,
  thirteen: 13, fourteen: 14, fifteen: 15, sixteen: 16, seventeen: 17, eighteen: 18, nineteen: 19,
};
const TENS: Record<string, number> = { twenty: 20, thirty: 30, forty: 40, fifty: 50, sixty: 60, seventy: 70, eighty: 80, ninety: 90 };

/** "twenty five" -> 25, "two point five" -> 2.5, "half" -> 0.5, "hundred" -> 100. Null when the words are not a number. */
function wordsToNumber(words: string[]): number | null {
  if (!words.length) return null;
  if (words.length === 1 && words[0] === "half") return 0.5;
  if (words.length === 1 && words[0] === "quarter") return 0.25;
  const pt = words.indexOf("point");
  const whole = pt === -1 ? words : words.slice(0, pt);
  const frac = pt === -1 ? [] : words.slice(pt + 1);
  let n = 0;
  let seen = false;
  for (const w of whole) {
    if (w in ONES) {
      n += ONES[w];
      seen = true;
    } else if (w in TENS) {
      n += TENS[w];
      seen = true;
    } else if (w === "hundred") {
      n = (n || 1) * 100;
      seen = true;
    } else if (w === "thousand") {
      n = (n || 1) * 1000;
      seen = true;
    } else if (w !== "and") return null;
  }
  if (!seen) return null;
  if (pt !== -1) {
    if (!frac.length) return null;
    let digits = "";
    for (const w of frac) {
      const d = ONES[w];
      if (d === undefined || d > 9) return null;
      digits += String(d);
    }
    n = Number(`${n}.${digits}`);
  }
  return n;
}

/** Units of the same kind: spelling and size relative to the base unit. */
const KINDS: { units: Record<string, number> }[] = [
  { units: { m: 1, meter: 1, meters: 1, metre: 1, metres: 1, cm: 0.01, mm: 0.001, km: 1000, centimetre: 0.01, centimetres: 0.01, centimeter: 0.01, centimeters: 0.01 } },
  { units: { a: 1, amp: 1, amps: 1, ampere: 1, amperes: 1, ma: 0.001, milliamp: 0.001, milliamps: 0.001 } },
  { units: { v: 1, volt: 1, volts: 1, mv: 0.001, kv: 1000 } },
  { units: { ω: 1, ohm: 1, ohms: 1, kω: 1000, kohm: 1000, kohms: 1000, mω: 0.001 } },
  { units: { w: 1, watt: 1, watts: 1, kw: 1000, mw: 0.001 } },
  { units: { j: 1, joule: 1, joules: 1, kj: 1000 } },
  { units: { s: 1, sec: 1, secs: 1, second: 1, seconds: 1, ms: 0.001, min: 60, mins: 60, minute: 60, minutes: 60 } },
  { units: { kg: 1, g: 0.001, gram: 0.001, grams: 0.001 } },
  { units: { "%": 1, percent: 1 } },
];
const kindOf = (u: string) => KINDS.find((k) => u in k.units);

const FILLER = /^(?:it is|it's|its|that is|that's|thats|the answer is|answer is|answer|i think it is|i think|maybe|perhaps|about|around|approximately|approx|roughly|is|equals|=|~)\s+/;

const STUCK = /\b(?:i do ?n[o']?t know|dont know|don't know|no idea|not sure|idk|i give up|give up|i am stuck|i'm stuck|im stuck|stuck|skip|show me|tell me the answer)\b/;
const HINT = /\b(?:hint|clue|help|nudge)\b/;

export function readReply(text: string, spec: AttemptSpec): Reply {
  let t = text.replace(/−/g, "-").trim().toLowerCase().replace(/\s+/g, " ").replace(/[.!?]+$/, "");
  if (!t) return { k: "unclear" };
  for (let i = 0; i < 3; i++) {
    const f = FILLER.exec(t);
    if (!f) break;
    t = t.slice(f[0].length);
  }
  let value: number | null = null;
  let unit = "";
  const m = NUMBER_THEN_UNIT.exec(t);
  if (m) {
    value = Number(m[1].replace(",", "."));
    unit = m[2].trim().replace(/\.$/, "");
  } else {
    // words: "twenty five", "two point five metres": the longest leading run of number words, then the rest is the unit
    const words = t.split(" ");
    for (let take = words.length; take >= 1; take--) {
      const n = wordsToNumber(words.slice(0, take));
      if (n !== null) {
        value = n;
        unit = words.slice(take).join(" ");
        break;
      }
    }
  }
  if (value === null || !Number.isFinite(value)) {
    if (STUCK.test(t)) return { k: "stuck" };
    if (HINT.test(t)) return { k: "hint" };
    return { k: "words" };
  }
  const shown = spec.displayUnit.toLowerCase();
  const si = spec.unit.toLowerCase();
  const clean = (n: number) => Number(n.toPrecision(12));
  if (unit === "" || unit === shown) return { k: "value", value: clean(value * spec.scale) };
  if (unit === si) return { k: "value", value: clean(value) };
  // the same kind of unit, written another way ("1200 ma" when amps were asked)
  const want = kindOf(si) ?? kindOf(shown);
  const got = kindOf(unit);
  if (want && got && want === got) return { k: "value", value: clean((value * got.units[unit]) / (want.units[si] ?? 1)) };
  if (got) return { k: "wrongUnit" };
  return { k: "unclear" };
}

/** The strict reader: a number or null. Kept for callers that only want the value. */
export function parseAttempt(text: string, spec: AttemptSpec): number | null {
  const r = readReply(text, spec);
  return r.k === "value" ? r.value : null;
}
