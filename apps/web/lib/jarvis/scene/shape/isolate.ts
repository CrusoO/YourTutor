import type { ShapeNode } from "./types";

/**
 * The surface of one named part on its own: the tree with everything that is not that part cut away, keeping the moves, turns and
 * bends above it so it stays exactly where it is in the whole object. A node carrying the part id is kept with everything inside it.
 * A cut (subtract) still applies to the part it dents. Returns null when the part is not in the tree.
 */
type Any = ShapeNode & Record<string, unknown>;

export function isolatePart(node: ShapeNode, id: string): ShapeNode | null {
  const n = node as Any;
  if (n.part === id) return node;
  switch (n.kind) {
    case "union":
    case "smoothUnion": {
      const kids = (n.children as ShapeNode[]).map((c) => isolatePart(c, id)).filter((c): c is ShapeNode => c !== null);
      if (!kids.length) return null;
      return kids.length === 1 ? kids[0] : ({ ...n, part: undefined, children: kids } as unknown as ShapeNode);
    }
    case "intersect": {
      const kids = n.children as ShapeNode[];
      const at = kids.findIndex((c) => isolatePart(c, id) !== null);
      if (at < 0) return null;
      const copy = kids.slice();
      copy[at] = isolatePart(kids[at], id) as ShapeNode;
      return { ...n, part: undefined, children: copy } as unknown as ShapeNode;
    }
    case "subtract": {
      const base = isolatePart(n.base as ShapeNode, id);
      return base ? ({ ...n, part: undefined, base } as unknown as ShapeNode) : null;
    }
    case "move":
    case "rotate":
    case "scale":
    case "taper":
    case "bend":
    case "twist": {
      const child = isolatePart(n.child as ShapeNode, id);
      return child ? ({ ...n, part: undefined, child } as unknown as ShapeNode) : null;
    }
    default:
      return null;
  }
}
