import type { Device } from "./math";

/**
 * A small reader for typed mirror and lens problems. It runs on the device and never keeps the text:
 * it returns numbers (SI), the words it recognised, and notes about how each value was read. Notes are copy keys
 * ("optics.how.*"), never English text; the screen resolves them with copy().
 */

export interface ReadValue {
  si: number; // metres; may be negative before sign rules are applied
  typed: string; // what the student typed, e.g. "30 cm"
}

export interface OpticsRead {
  device: Device;
  kind: "concave" | "convex" | null; // null when the text does not say
  kindWord: boolean; // the text named a kind
  f?: ReadValue;
  fFromRadius: boolean;
  u?: ReadValue;
  v?: ReadValue;
  h?: ReadValue;
  vVirtual: boolean; // the text says the image is virtual / behind the mirror
  cartesian: boolean; // u was typed with a minus sign
  unit: string; // the unit the student typed ("mm", "cm" or "m"); "cm" when none was typed
  unitTyped: boolean;
  wantM: boolean; // asks for magnification / image size
  hadNumbers: boolean;
  notes: string[];
}

export const UNIT_SCALE: Record<string, number> = { mm: 0.001, cm: 0.01, m: 1 };

const NUM = "(-?\\d+(?:\\.\\d+)?)";
const UNIT = "(mm|cm|m|millimet(?:er|re)s?|centimet(?:er|re)s?|met(?:er|re)s?)";
const NU = `${NUM}\\s*(?:${UNIT}(?![a-z]))?`;

function canonUnit(raw: string | undefined): string | undefined {
  if (!raw) return undefined;
  if (raw.startsWith("mill")) return "mm";
  if (raw.startsWith("centi")) return "cm";
  if (raw.startsWith("met")) return "m";
  return raw;
}

function normalise(text: string): string {
  return text
    .toLowerCase()
    .replace(/[−–]/g, "-")
    .replace(/[,;]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

interface Hit {
  value: number;
  unit?: string;
  typed: string;
  start: number;
  end: number;
}

/** Find the first match of `pattern` (group 1 = number, group 2 = unit) whose number is not already used. */
function take(text: string, pattern: string, used: Array<[number, number]>, guard?: (before: string) => boolean): Hit | null {
  const re = new RegExp(pattern, "g");
  let m: RegExpExecArray | null;
  while ((m = re.exec(text)) !== null) {
    const full = m[0];
    const numStart = m.index + full.indexOf(m[1], 0);
    const numRe = new RegExp(`${NUM}\\s*(?:${UNIT}(?![a-z]))?`);
    const tail = full.slice(full.indexOf(m[1]));
    const nm = numRe.exec(tail);
    const numText = nm ? nm[0].trim() : m[1];
    const start = numStart;
    const end = numStart + (nm ? nm[0].length : m[1].length);
    if (used.some(([a, b]) => start < b && end > a)) continue;
    if (guard && !guard(text.slice(0, m.index))) continue;
    const unit = canonUnit(m[2]);
    used.push([start, end]);
    return { value: Number(m[1]), unit, typed: numText, start, end };
  }
  return null;
}

function toRead(h: Hit | null, defaultUnit: string): ReadValue | undefined {
  if (!h) return undefined;
  const unit = h.unit ?? defaultUnit;
  const scale = UNIT_SCALE[unit] ?? 0.01;
  return { si: h.value * scale, typed: h.unit ? h.typed.replace(/\s+/g, " ") : `${h.typed} ${unit}` };
}

export function readOptics(device: Device, raw: string): OpticsRead | null {
  const text = normalise(raw);
  if (!text) return null;
  const hasMirror = /\bmirrors?\b/.test(text);
  const hasLens = /\blens(?:es)?\b/.test(text);
  if (device === "mirror" ? !hasMirror || hasLens : !hasLens || hasMirror) return null;
  if (/\b(?:plane|flat)\s+mirror/.test(text)) return null;

  let kind: "concave" | "convex" | null = null;
  const concaveWord = /\bconcave\b/.test(text);
  const convexWord = /\bconvex\b/.test(text);
  if (concaveWord && !convexWord) kind = "concave";
  else if (convexWord && !concaveWord) kind = "convex";
  else if (!concaveWord && !convexWord) {
    const converging = /\bconverging\b/.test(text);
    const diverging = /\bdiverging\b/.test(text);
    if (converging && !diverging) kind = device === "mirror" ? "concave" : "convex";
    else if (diverging && !converging) kind = device === "mirror" ? "convex" : "concave";
  } else {
    return null; // both words: not a single device
  }
  const kindWord = kind !== null;

  const used: Array<[number, number]> = [];
  const notes: string[] = [];

  // focal length, or a radius of curvature (f = R / 2)
  let fHit = take(text, `focal\\s*length[^0-9]{0,30}?${NU}`, used);
  let fNote = fHit ? "optics.how.f_words" : "";
  if (!fHit) {
    fHit = take(text, `\\bf\\s*=\\s*${NU}`, used);
    if (fHit) fNote = "optics.how.f_eq";
  }
  if (!fHit) {
    fHit = take(text, `${NU}\\s*focal\\s*length`, used);
    if (fHit) fNote = "optics.how.f_before";
  }
  let fFromRadius = false;
  if (!fHit && device === "mirror") {
    fHit = take(text, `radius\\s+of\\s+curvature[^0-9]{0,30}?${NU}`, used) ?? take(text, `\\br\\s*=\\s*${NU}`, used);
    if (fHit) {
      fFromRadius = true;
      fNote = "optics.how.f_radius";
    }
  }

  if (device === "lens") take(text, `radius\\s+of\\s+curvature[^0-9]{0,30}?${NU}`, used); // not used for a lens: f needs the focal length

  // height of the object
  let hHit = take(text, `\\bh\\s*=\\s*${NU}`, used);
  if (!hHit) hHit = take(text, `${NU}\\s*(?:tall|high)\\b`, used);
  if (!hHit) hHit = take(text, `height[^0-9]{0,15}?${NU}`, used, (before) => !/image[^.?]{0,25}$/.test(before));

  // image distance, then object distance
  let uNote = "";
  let vNote = "";
  let vHit = take(text, `\\bv\\s*=\\s*${NU}`, used);
  if (vHit) vNote = "optics.how.v_eq";
  let uHit = take(text, `\\bu\\s*=\\s*${NU}`, used);
  if (uHit) uNote = "optics.how.u_eq";
  if (!uHit) {
    uHit = take(text, `object\\s+distance[^0-9]{0,30}?${NU}`, used);
    if (uHit) uNote = "optics.how.u_phrase";
  }
  if (!vHit) {
    vHit = take(text, `image\\s+distance[^0-9]{0,20}?${NU}`, used);
    if (vHit) vNote = "optics.how.v_phrase";
  }
  if (!vHit) {
    vHit = take(
      text,
      `image\\s+(?:is\\s+)?(?:formed|obtained|seen|found|observed|produced|appears?|lies)[^0-9.?]{0,25}?${NU}`,
      used,
      (before) => !/(?:find|calculate|determine|where|what|locate)\b[^.?]{0,15}$/.test(before),
    );
    if (vHit) vNote = "optics.how.v_phrase";
  }
  if (!vHit) {
    vHit = take(text, `(?:forms|formed|obtains?|produces?|gives?)\\s+(?:an?\\s+)?(?:real\\s+|virtual\\s+)?image[^0-9.?]{0,20}?${NU}`, used);
    if (vHit) vNote = "optics.how.v_phrase";
  }
  if (!uHit) {
    uHit = take(text, `${NU}\\s*(?:in\\s+front(?:\\s+of)?|from|away|before|ahead\\s+of|to\\s+the\\s+(?:left|right)\\s+of)`, used);
    if (uHit) uNote = "optics.how.u_phrase";
  }
  if (!uHit) {
    uHit = take(
      text,
      `\\b(?:placed|kept|put|located|situated|stands?|standing|positioned|held|at\\s+a\\s+distance\\s+of|at)\\s+(?:a\\s+distance\\s+of\\s+)?${NU}`,
      used,
    );
    if (uHit) uNote = "optics.how.u_phrase";
  }
  if (!uHit && !(vHit && !fHit)) {
    // when f is known, a lone remaining number is the object distance
    uHit = take(text, NU, used);
    if (uHit) uNote = "optics.how.u_other";
  }
  if (!fHit && uHit && !vHit) {
    const other = take(text, NU, used);
    if (other) {
      fHit = other;
      fNote = "optics.how.f_other";
    }
  }

  const hadNumbers = /\d/.test(text);
  if (!fHit && !uHit && !vHit && !hHit) return null;

  // the unit the student typed: the first one found; numbers without a unit take it
  const typedUnits = [fHit, uHit, vHit, hHit].map((h) => h?.unit).filter((x): x is string => !!x);
  const unitTyped = typedUnits.length > 0;
  const unit = typedUnits[0] ?? "cm";
  if (!unitTyped) notes.push("optics.how.no_unit");

  const cartesian = (uHit?.value ?? 0) < 0;
  const vVirtual = /\bvirtual\b|behind (?:the|a) mirror|behind it/.test(text);

  for (const n of [fNote, uNote, vNote]) if (n) notes.push(n);
  if (cartesian) notes.push("optics.how.cartesian");
  const out: OpticsRead = {
    device,
    kind,
    kindWord,
    fFromRadius,
    vVirtual,
    cartesian,
    unit,
    unitTyped,
    wantM: /magnif|how (?:many times|big|large|tall)|height of (?:the )?image|size of (?:the )?image|enlarg/.test(text),
    hadNumbers,
    notes,
  };
  const f = toRead(fHit, unit);
  const u = toRead(uHit, unit);
  const v = toRead(vHit, unit);
  const h = toRead(hHit, unit);
  if (f) out.f = fFromRadius ? { si: f.si / 2, typed: f.typed } : f;
  if (u) out.u = u;
  if (v) out.v = v;
  if (h) out.h = h;
  return out;
}
