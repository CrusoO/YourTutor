/**
 * Read a typed answer for an "attempt" step: "12", "12 cm", "0,12 m" ... into SI. Pure; the text never leaves the caller.
 * A bare number or the displayed unit is multiplied by the step's scale; the SI unit itself is taken as it is.
 * Anything else (another unit, words, two numbers) is unreadable, so the tutor asks again instead of guessing.
 */
export interface AttemptSpec {
  unit: string; // SI unit text
  displayUnit: string; // unit the student was asked in
  scale: number; // displayed number * scale = SI
}

const NUMBER_THEN_UNIT = /^([+-]?(?:\d+(?:[.,]\d+)?|[.,]\d+))\s*(.*)$/;

function clean(n: number): number {
  return Number(n.toPrecision(12));
}

export function parseAttempt(text: string, spec: AttemptSpec): number | null {
  const t = text.replace(/−/g, "-").trim().toLowerCase().replace(/\s+/g, " ");
  const m = NUMBER_THEN_UNIT.exec(t);
  if (!m) return null;
  const n = Number(m[1].replace(",", "."));
  if (!Number.isFinite(n)) return null;
  const unit = m[2].replace(/\.$/, "").trim();
  const shown = spec.displayUnit.toLowerCase();
  const si = spec.unit.toLowerCase();
  if (unit === "" || unit === shown) return clean(n * spec.scale);
  if (unit === si) return clean(n);
  return null;
}
