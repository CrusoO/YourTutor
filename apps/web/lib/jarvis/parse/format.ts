/** Number formatting for text the student sees. Pure; no locale, so output is the same everywhere. */
export function fmt(x: number, sig = 4): string {
  if (!Number.isFinite(x)) return String(x);
  if (x === 0) return "0";
  const a = Math.abs(x);
  if (a >= 1e6 || a < 1e-3) {
    const [mant, exp] = x.toExponential(sig - 1).split("e");
    const m = String(Number(mant));
    return `${m} × 10^${Number(exp)}`;
  }
  return String(Number(x.toPrecision(sig)));
}

/** Two numbers are the same for marking when they agree to a relative tolerance (typed answers are rounded). */
export function close(a: number, b: number, rel = 0.005): boolean {
  if (!Number.isFinite(a) || !Number.isFinite(b)) return false;
  if (a === b) return true;
  const scale = Math.max(Math.abs(a), Math.abs(b));
  return Math.abs(a - b) <= rel * scale;
}
