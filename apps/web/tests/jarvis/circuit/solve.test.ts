import { describe, expect, it } from "vitest";
import { parallelResistance, seriesResistance, solveCircuit, type Part, type Solved } from "@/lib/jarvis/circuit/solve";

const solved = (parts: Part[], ground?: string): Solved => {
  const r = solveCircuit(parts, ground);
  if (!r.ok) throw new Error(r.reason);
  return r;
};
const close = (a: number, b: number, eps = 1e-9) => expect(Math.abs(a - b), `${a} vs ${b}`).toBeLessThan(eps);

describe("textbook circuits, worked by hand and by the solver", () => {
  it("two resistors in series across a battery: one current, voltages that share the supply", () => {
    // 12 V across 4 ohm and 6 ohm in series: I = 12 / 10 = 1.2 A, drops 4.8 V and 7.2 V
    const r = solved([
      { id: "B", type: "battery", from: "0", to: "a", value: 12 },
      { id: "R1", type: "resistor", from: "a", to: "b", value: 4 },
      { id: "R2", type: "resistor", from: "b", to: "0", value: 6 },
    ]);
    close(r.current.B, 1.2);
    close(r.current.R1, 1.2);
    close(r.current.R2, 1.2);
    close(r.voltage.a - r.voltage.b, 4.8);
    close(r.voltage.b - r.voltage["0"], 7.2);
    close(r.power.B, 14.4);
    close(r.power.R1 + r.power.R2, 14.4);
    close(seriesResistance(4, 6), 10);
  });

  it("two resistors in parallel: the same voltage across each, currents that add up", () => {
    // 6 V across 6 ohm and 3 ohm side by side: 1 A and 2 A, 3 A in all, equivalent resistance 2 ohm
    const r = solved([
      { id: "B", type: "battery", from: "0", to: "a", value: 6 },
      { id: "R1", type: "resistor", from: "a", to: "0", value: 6 },
      { id: "R2", type: "resistor", from: "a", to: "0", value: 3 },
    ]);
    close(r.current.R1, 1);
    close(r.current.R2, 2);
    close(r.current.B, 3);
    close(parallelResistance(6, 3), 2);
    close(6 / parallelResistance(6, 3), r.current.B);
  });

  it("a series part and a parallel pair together", () => {
    // 9 V, 3 ohm in series with (6 ohm parallel 3 ohm = 2 ohm): total 5 ohm, I = 1.8 A, 5.4 V across the 3 ohm, 3.6 V across the pair
    const r = solved([
      { id: "B", type: "battery", from: "0", to: "a", value: 9 },
      { id: "R1", type: "resistor", from: "a", to: "b", value: 3 },
      { id: "R2", type: "resistor", from: "b", to: "0", value: 6 },
      { id: "R3", type: "resistor", from: "b", to: "0", value: 3 },
    ]);
    close(r.current.B, 1.8);
    close(r.voltage.a - r.voltage.b, 5.4);
    close(r.voltage.b, 3.6);
    close(r.current.R2, 0.6);
    close(r.current.R3, 1.2);
  });

  it("a balanced bridge passes no current through the middle resistor", () => {
    const r = solved([
      { id: "B", type: "battery", from: "0", to: "t", value: 10 },
      { id: "R1", type: "resistor", from: "t", to: "l", value: 2 },
      { id: "R2", type: "resistor", from: "l", to: "0", value: 4 },
      { id: "R3", type: "resistor", from: "t", to: "r", value: 3 },
      { id: "R4", type: "resistor", from: "r", to: "0", value: 6 },
      { id: "Rm", type: "resistor", from: "l", to: "r", value: 5 },
    ]);
    close(r.current.Rm, 0, 1e-9);
    close(r.voltage.l, r.voltage.r);
  });

  it("batteries in series add, and one turned the other way subtracts", () => {
    const add = solved([
      { id: "B1", type: "battery", from: "0", to: "a", value: 3 },
      { id: "B2", type: "battery", from: "a", to: "b", value: 3 },
      { id: "R", type: "resistor", from: "b", to: "0", value: 6 },
    ]);
    close(add.current.R, 1);
    const subtract = solved([
      { id: "B1", type: "battery", from: "0", to: "a", value: 5 },
      { id: "B2", type: "battery", from: "b", to: "a", value: 2 },
      { id: "R", type: "resistor", from: "b", to: "0", value: 6 },
    ]);
    close(subtract.current.R, 0.5);
  });

  it("a bulb is a resistor, a closed switch and an ammeter pass the current without changing it, an open switch stops it", () => {
    const base = (open: boolean): Part[] => [
      { id: "B", type: "battery", from: "0", to: "a", value: 6 },
      { id: "S", type: "switch", from: "a", to: "b", open },
      { id: "A", type: "ammeter", from: "b", to: "c" },
      { id: "L", type: "bulb", from: "c", to: "0", value: 12 },
    ];
    const on = solved(base(false));
    close(on.current.A, 0.5);
    close(on.current.S, 0.5);
    close(on.power.L, 3);
    const off = solved(base(true));
    close(off.current.L, 0, 1e-9);
    close(off.current.B, 0, 1e-9);
  });

  it("the solver does not care which way round a part is written or which point is the reference", () => {
    const parts: Part[] = [
      { id: "B", type: "battery", from: "0", to: "a", value: 12 },
      { id: "R1", type: "resistor", from: "a", to: "b", value: 4 },
      { id: "R2", type: "resistor", from: "b", to: "0", value: 6 },
    ];
    const flipped = parts.map((p) => (p.id === "R1" ? { ...p, from: "b", to: "a" } : p));
    close(solved(flipped).current.B, 1.2);
    close(Math.abs(solved(flipped).current.R1), 1.2);
    close(solved(parts, "b").voltage.a - solved(parts, "b").voltage.b, 4.8);
  });
});

describe("a circuit that has no single answer is refused, with a reason", () => {
  it("shorted, empty, or with nonsense values", () => {
    expect(solveCircuit([{ id: "B", type: "battery", from: "0", to: "a", value: 6 }, { id: "W", type: "switch", from: "a", to: "0" }]).ok).toBe(false); // a wire straight across the battery
    expect(solveCircuit([]).ok).toBe(false);
    expect(solveCircuit([{ id: "R", type: "resistor", from: "a", to: "0", value: -3 }]).ok).toBe(false);
    expect(solveCircuit([{ id: "R", type: "resistor", from: "a", to: "0", value: Number.NaN }]).ok).toBe(false);
    expect(solveCircuit([{ id: "R", type: "resistor", from: "a", to: "a", value: 3 }]).ok).toBe(false);
    expect(solveCircuit([{ id: "R", type: "resistor", from: "a", to: "0", value: 3 }, { id: "R", type: "resistor", from: "a", to: "0", value: 3 }]).ok).toBe(false);
    const r = solveCircuit([{ id: "B", type: "battery", from: "0", to: "a", value: 6 }, { id: "W", type: "switch", from: "a", to: "0" }]);
    expect(r.ok === false && r.reason).toMatch(/shorted|not closed/);
  });

  it("an open circuit is not an error: no loop, so no current, and the loose end sits at the battery's voltage", () => {
    const r = solved([{ id: "B", type: "battery", from: "0", to: "a", value: 6 }, { id: "R", type: "resistor", from: "a", to: "b", value: 6 }]);
    close(r.current.R, 0, 1e-12);
    close(r.current.B, 0, 1e-12);
    close(r.voltage.b, 6);
  });
});

describe("the two laws hold on every answer, whatever the circuit", () => {
  // a small seeded random number generator, so the same networks are tried every run
  const rng = (seed: number) => () => ((seed = (seed * 1664525 + 1013904223) % 4294967296) / 4294967296);

  it("current in equals current out at every junction, and the power supplied equals the power used (300 random circuits)", () => {
    const rand = rng(20261201);
    let solvedCount = 0;
    for (let t = 0; t < 300; t++) {
      const nodeCount = 3 + Math.floor(rand() * 4);
      const nodes = ["0", ...Array.from({ length: nodeCount - 1 }, (_, i) => `n${i}`)];
      const parts: Part[] = [{ id: "B", type: "battery", from: "0", to: nodes[1], value: 1 + Math.floor(rand() * 20) }];
      // a chain so every node is reached, then a few extra resistors across random pairs
      for (let i = 1; i < nodes.length; i++) parts.push({ id: `c${i}`, type: "resistor", from: nodes[i], to: nodes[(i + 1) % nodes.length], value: 1 + Math.floor(rand() * 30) });
      for (let k = 0; k < 3; k++) {
        const a = nodes[Math.floor(rand() * nodes.length)], bb = nodes[Math.floor(rand() * nodes.length)];
        if (a !== bb) parts.push({ id: `x${k}`, type: "resistor", from: a, to: bb, value: 1 + Math.floor(rand() * 30) });
      }
      const r = solveCircuit(parts);
      if (!r.ok) continue;
      solvedCount++;
      expect(r.kclResidual).toBeLessThan(1e-8);
      expect(r.powerImbalance).toBeLessThan(1e-7 * Math.max(1, r.power.B));
    }
    expect(solvedCount).toBeGreaterThan(250);
  });
});
