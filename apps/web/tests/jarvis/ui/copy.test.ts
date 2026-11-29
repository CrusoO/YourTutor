import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { copy, copyTables } from "@/lib/jarvis/copy";
import { uiCopy } from "@/lib/jarvis/copy.ui.en";
import { lesson, problem, renderFigure, figureSpec, TEST_COPY } from "./fixtures";
import type { Say } from "@/lib/jarvis/types";

function files(dir: string): string[] {
  return readdirSync(dir).flatMap((f) => {
    const p = join(dir, f);
    return statSync(p).isDirectory() ? files(p) : /\.(tsx?|ts)$/.test(f) ? [p] : [];
  });
}

describe("ui copy", () => {
  const root = join(__dirname, "..", "..", "..");
  const sources = [...files(join(root, "components", "jarvis")), ...files(join(root, "lib", "jarvis", "ui")), join(root, "app", "ask", "page.tsx"), join(root, "components", "chat", "HomeCards.tsx"), join(root, "components", "chat", "IconSidebar.tsx")];

  it("defines every ui.* key that the code uses", () => {
    const used = new Set<string>();
    for (const f of sources) for (const m of readFileSync(f, "utf8").matchAll(/["'](ui\.[a-zA-Z0-9.]+)["']/g)) used.add(m[1]);
    expect(used.size).toBeGreaterThan(30);
    const missing = [...used].filter((k) => !(k in uiCopy));
    expect(missing).toEqual([]);
  });

  it("uses only the ui namespace in the ui table and resolves every key to text", () => {
    for (const [k, v] of Object.entries(uiCopy)) {
      expect(k.startsWith("ui.")).toBe(true);
      expect(copy({ key: k })).toBe(v.replace(/\{(\w+)\}/g, "{$1}"));
      expect(copy({ key: k, params: { n: 1, unit: "cm" } })).not.toBe(k);
    }
    expect(copyTables()["ui.title"]).toBe("Ask Brownie");
  });

  it("names no country, board, exam or class level", () => {
    const text = Object.values(uiCopy).join(" ").toLowerCase();
    for (const w of ["india", "nepal", "cbse", "ncert", "jee", "neet", "class 8", "class 9", "grade", "board exam"]) expect(text).not.toContain(w);
  });

  it("resolves every Say in the fixtures (no raw keys leak)", () => {
    const table = { ...copyTables(), ...TEST_COPY };
    const l = lesson("figure");
    const says: Say[] = [];
    const walk = (v: unknown) => {
      if (!v || typeof v !== "object") return;
      const o = v as Record<string, unknown>;
      if (typeof o.key === "string" && Object.keys(o).every((k) => k === "key" || k === "params")) says.push(o as unknown as Say);
      else Object.values(o).forEach(walk);
    };
    walk(l);
    walk(problem(true));
    walk(renderFigure(figureSpec, { params: { u: 0.2 }, cues: ["ray", "readouts"] }));
    expect(says.length).toBeGreaterThan(15);
    for (const s of says) expect(copy(s, table), s.key).not.toBe(s.key);
  });
});
