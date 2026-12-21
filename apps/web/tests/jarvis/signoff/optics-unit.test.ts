import { describe, expect, it } from "vitest";
import { copyTables } from "@/lib/jarvis/copy";
import { fingerprint, stampOf } from "@/lib/jarvis/signoff/unit";
import { OPTICS_SAMPLES, OPTICS_UNIT_ID, opticsUnitLines } from "@/lib/jarvis/signoff/optics-unit";

describe("the mirrors-and-lenses unit", () => {
  const lines = opticsUnitLines();

  it("collects lines in six groups, and every line has words", () => {
    expect(new Set(lines.map((l) => l.group)).size).toBe(6);
    for (const l of lines) expect(l.text.trim().length, l.label).toBeGreaterThan(0);
  });
  it("every sample problem is read and its answer is checked by exact calculation", () => {
    const checked = lines.filter((l) => l.label.endsWith(".checked"));
    expect(checked).toHaveLength(OPTICS_SAMPLES.length);
    for (const l of checked) expect(l.text, l.label).toBe("answer checked by exact calculation");
  });
  it("no line is a missing key, and only the drawing's own templates keep a {placeholder}", () => {
    const table = copyTables();
    for (const l of lines) {
      expect(Object.prototype.hasOwnProperty.call(table, l.text), `${l.label} shows a bare key`).toBe(false);
      // the drawing fills its numbers in when it draws; they are templates by design
      if (!l.label.startsWith("fig.")) expect(l.text, l.label).not.toMatch(/\{\w+\}/);
    }
  });
  it("every misconception, zone and ray choice of the four devices is on the sheet", () => {
    const labels = lines.map((l) => l.label);
    expect(labels.filter((l) => l.startsWith("mis.")).length).toBe(22);
    for (const v of ["mirror_conv", "mirror_div", "lens_conv", "lens_div"]) {
      expect(labels.some((l) => l.startsWith(`zone.${v}.`)), v).toBe(true);
      expect(labels.some((l) => l.startsWith(`ray.${v}.`)), v).toBe(true);
    }
  });
  it("the samples cover all four devices, an image that is real, virtual and absent, and all five explore goals", () => {
    const text = lines.map((l) => l.text).join("\n");
    for (const w of ["Concave mirror", "Convex mirror", "Convex lens", "Concave lens", "real and upside down", "virtual and upright", "no image forms"]) {
      expect(text, w).toContain(w);
    }
    for (const g of ["becomes real", "smaller than the object", "bigger than the object", "almost as big", "much smaller"]) expect(text, g).toContain(g);
  });
  it("wordings are boxed for review once, and later uses of the same wording are context only", () => {
    const boxed = lines.filter((l) => l.review).map((l) => l.label.replace(/^p\d+\.\w+\.\d+\./, ""));
    const keys = boxed.filter((l) => l.startsWith("optics."));
    expect(new Set(keys).size).toBe(keys.length);
  });
  it("has its own id and a stable 16-character stamp", async () => {
    expect(OPTICS_UNIT_ID).toBe("mirrors-and-lenses");
    const a = stampOf((await fingerprint(lines))!);
    const b = stampOf((await fingerprint(opticsUnitLines()))!);
    expect(a).toMatch(/^[0-9a-f]{16}$/);
    expect(a).toBe(b);
    const edited = lines.map((l, i) => (i === 0 ? { ...l, text: l.text + "!" } : l));
    expect(stampOf((await fingerprint(edited))!)).not.toBe(a);
  });
  it("review volume is reasonable for one sitting", () => {
    const boxes = lines.filter((l) => l.review).length;
    console.log("optics lines:", lines.length, "boxes:", boxes);
    expect(boxes).toBeLessThan(260);
  });
});
