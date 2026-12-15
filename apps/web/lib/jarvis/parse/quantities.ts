import { readUnit, type UnitAlt } from "./units";

/**
 * Quantity reader. Finds every number in the text with its unit (when it has one), the symbol it was assigned to
 * ("m = 2 kg"), and the few words around it that may name it. Nothing here is sent anywhere and nothing is logged.
 */
export interface Reading {
  raw: number; // the number as typed, before unit conversion
  rawText: string; // "3e8", "1/2", "30"
  unitText: string; // as typed: "cm", "km/h", "" for a plain number
  alts: UnitAlt[]; // possible meanings of the unit (usually one); empty for a plain number
  plain: boolean;
  symbol?: string; // "m" in "m = 2 kg"
  before: string[]; // words just before the number (stop words removed)
  after: string[]; // words just after the unit
  shown: string; // "30 cm"
  start: number;
  end: number;
}

export const MAX_TEXT = 2000;

const SUP: Record<string, string> = { "⁰": "0", "¹": "1", "²": "2", "³": "3", "⁴": "4", "⁵": "5", "⁶": "6", "⁷": "7", "⁸": "8", "⁹": "9", "⁻": "-" };

const GREEK: Record<string, string> = { "λ": "lambda", "ρ": "rho", "η": "eta", "θ": "theta", "μ": "mu", "ΔT": "dT", "Δt": "dt", "Ω": "ohm" };

/** Makes the text easy to scan: superscripts, minus signs, times signs and thousands separators. */
export function normalizeText(input: string): string {
  let s = input.length > MAX_TEXT ? input.slice(0, MAX_TEXT) : input;
  s = s.replace(/[⁰¹²³⁴-⁹⁻]+/g, (m) => "^" + [...m].map((c) => SUP[c] ?? "").join(""));
  s = s.replace(/[−–—]/g, "-").replace(/[×⋅∗]/g, (c) => (c === "×" ? "x" : "*"));
  s = s.replace(/\b\d{1,2}(?:,\d{2})+,\d{3}(?!\d)/g, (m) => m.replace(/,/g, ""));
  s = s.replace(/\b\d{1,3}(?:,\d{3})+(?!\d)/g, (m) => m.replace(/,/g, ""));
  return s;
}

const NUM = /([-+]?)(\d+(?:\.\d+)?|\.\d+)(?:\s*\/\s*(\d+(?:\.\d+)?))?(?:[eE]([-+]?\d+)(?![A-Za-z]))?(?:\s*(?:x|\*)\s*10\s*\^\s*\(?([-+]?\d+)\)?)?/g;
const BOUNDARY = /[.;?!,()\n]|\b(?:and|but|while|then|whereas|aur|jab|toh)\b/gi;
const CURRENCY_BEFORE = /([$€£₹¥]|\b[Rr]s\.?)\s?$/;

function words(s: string, take: number, fromEnd: boolean): string[] {
  const list = s.toLowerCase().match(/[\p{L}\p{M}\p{N}']+/gu) ?? [];
  return fromEnd ? list.slice(-take) : list.slice(0, take);
}

function lastPiece(s: string): string {
  let cut = 0;
  for (const m of s.matchAll(BOUNDARY)) cut = (m.index ?? 0) + m[0].length;
  return s.slice(cut);
}

function firstPiece(s: string): string {
  const m = new RegExp(BOUNDARY.source, "i").exec(s);
  return m ? s.slice(0, m.index) : s;
}

function scanUnit(rest: string): { alts: UnitAlt[]; text: string; length: number } | null {
  if (rest.startsWith("%")) {
    const alts = readUnit("%");
    return alts ? { alts, text: "%", length: 1 } : null;
  }
  const lead = rest.startsWith(" ") ? 1 : 0;
  const body = rest.slice(lead);
  if (!body || /^\s/.test(body)) return null;
  const toks: { text: string; end: number }[] = [];
  const re = /\S+/g;
  let m: RegExpExecArray | null;
  let last = 0;
  while ((m = re.exec(body)) && toks.length < 5) {
    if (toks.length && /^\s*$/.test(body.slice(last, m.index)) === false) break;
    toks.push({ text: m[0], end: m.index + m[0].length });
    last = m.index + m[0].length;
    if (/[,;:!?)]$/.test(m[0])) break;
  }
  for (let j = toks.length; j >= 1; j--) {
    const text = toks.slice(0, j).map((t) => t.text).join(" ");
    if (/^[-+*/^=<>]$/.test(text)) continue;
    const alts = readUnit(text);
    if (alts) return { alts, text: text.replace(/[.,;:!?)]+$/, ""), length: lead + toks[j - 1].end };
  }
  return null;
}

export function readQuantities(input: string): Reading[] {
  const s = normalizeText(input);
  const found: Reading[] = [];
  NUM.lastIndex = 0;
  let prevEnd = 0;
  let m: RegExpExecArray | null;
  while ((m = NUM.exec(s))) {
    let start = m.index;
    const prev = s[start - 1];
    let sign = 1;
    if (m[1] !== "") {
      // After a letter, digit or bracket the sign is an operator, not part of the number.
      if (prev !== undefined && /[A-Za-z0-9)]/.test(prev)) start += 1;
      else if (m[1] === "-") sign = -1;
    } else if (prev !== undefined && /[A-Za-z_]/.test(prev)) {
      continue; // glued to a letter: part of a name ("m1", "v0"), not a quantity
    }
    let end = m.index + m[0].length;
    let value = Number(m[2]);
    if (m[3] !== undefined) value = Number(m[3]) === 0 ? NaN : value / Number(m[3]);
    // Scale by a power of ten through the decimal string so the result is the correctly rounded double
    // (6.02 * 10**23 in floating point gives 6.019999999999999e23; Number("6.02e23") gives 6.02e23).
    const exp10 = m[4] === undefined && m[5] === undefined ? undefined : Number(m[4] ?? 0) + Number(m[5] ?? 0);
    if (exp10 !== undefined) {
      const exact = m[3] === undefined ? Number(`${m[2]}e${exp10}`) : NaN;
      value = Number.isNaN(exact) ? value * Math.pow(10, exp10) : exact;
    }
    if (m[2] === "10" && m[3] === undefined && m[4] === undefined && m[5] === undefined) {
      const pw = /^\s*\^\s*\(?([-+]?\d+)\)?/.exec(s.slice(end));
      if (pw) {
        value = Math.pow(10, Number(pw[1]));
        end += pw[0].length;
      }
    }
    value *= sign;
    const rawText = s.slice(start, end).replace(/^\+/, "");
    // A number that overflows (1e999) or divides by zero is kept as NaN so the matcher can refuse it instead of skipping it.
    if (!Number.isFinite(value)) value = NaN;
    const pre = s.slice(prevEnd, start);
    const cur = CURRENCY_BEFORE.exec(pre);
    let alts: UnitAlt[] = [];
    let unitText = "";
    let readEnd = end;
    if (cur) {
      alts = readUnit(cur[1].replace(/\.$/, "")) ?? [];
      unitText = cur[1].replace(/\.$/, "");
    } else {
      const u = scanUnit(s.slice(end));
      if (u) {
        alts = u.alts;
        unitText = u.text;
        readEnd = end + u.length;
      }
    }
    const symMatch = /([A-Za-zΔλρηθμ][A-Za-z0-9_]{0,2})\s*[=:]\s*(?:[$€£₹¥]|[Rr]s\.?)?\s*$/.exec(pre);
    let symbol = symMatch ? symMatch[1] : undefined;
    if (symbol) symbol = GREEK[symbol] ?? symbol;
    const labelPre = lastPiece(symMatch ? pre.slice(0, symMatch.index) : pre.replace(CURRENCY_BEFORE, ""));
    found.push({
      raw: value,
      rawText,
      unitText,
      alts,
      plain: alts.length === 0,
      symbol,
      before: words(labelPre, 6, true),
      after: [],
      shown: cur ? `${unitText}${rawText}` : unitText ? `${rawText} ${unitText}` : rawText,
      start,
      end: readEnd,
    });
    prevEnd = readEnd;
    NUM.lastIndex = Math.max(NUM.lastIndex, readEnd);
  }
  found.forEach((r, i) => {
    const nextStart = i + 1 < found.length ? found[i + 1].start : s.length;
    r.after = words(firstPiece(s.slice(r.end, nextStart)), 3, false);
  });
  return found;
}

export const siValue = (r: Reading, alt: UnitAlt): number => r.raw * alt.factor + alt.offset;
export const siDelta = (r: Reading, alt: UnitAlt): number => r.raw * alt.factor;
