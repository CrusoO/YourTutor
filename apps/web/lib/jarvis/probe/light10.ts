/**
 * A small "meet you" check for Class 10 science, chapter Light. Three questions; each wrong choice is tied to one known
 * misconception, so a single tap shows where the idea slipped, not just that it was wrong. Our own words, plain code, no model.
 * Status: draft, unreviewed by a science teacher.
 */
export interface ProbeOption {
  id: string;
  text: string;
  /** Set on a wrong choice: which misconception it shows. */
  gap?: string;
}
export interface ProbeQuestion {
  id: string;
  ask: string;
  options: ProbeOption[];
  /** Said after a right answer. */
  right: string;
}
export interface Gap {
  id: string;
  name: string;
  /** What Brownie says to fix it: short, spoken, one idea. */
  fix: string;
}

export const GAPS: Record<string, Gap> = {
  "light-straight-back": {
    id: "light-straight-back",
    name: "which way reflected light goes",
    fix: "Light does not bounce straight back. It leaves the mirror at the same angle it arrived, on the other side of the straight line standing up from the mirror. Think of a ball rolled at a wall at a slant: it goes off at a slant too.",
  },
  "light-sticks": {
    id: "light-sticks",
    name: "what a mirror does to light",
    fix: "A mirror does not hold light. It sends it away again, almost all of it, in one clear direction. That is why you can see a clear picture in it.",
  },
  "image-on-surface": {
    id: "image-on-surface",
    name: "where a mirror image is",
    fix: "Your image is not painted on the glass. Your eye sees the reflected light as if it came from a point behind the mirror, so the picture seems to sit inside it.",
  },
  "image-double-distance": {
    id: "image-double-distance",
    name: "how far the image is behind a flat mirror",
    fix: "In a flat mirror the image is exactly as far behind the glass as you are in front of it. Stand one metre away and your image seems one metre behind, so you and it are two metres apart.",
  },
  "object-really-bends": {
    id: "object-really-bends",
    name: "why things look bent in water",
    fix: "The pencil is still straight. The light coming from the part under water changes direction as it leaves the water into air, so your eye places that part in the wrong spot. That change of direction is called refraction.",
  },
  "water-magnifies": {
    id: "water-magnifies",
    name: "why things look bent in water",
    fix: "Magnifying would make the pencil look bigger, not broken. What you see is light changing direction as it passes from water into air, which is called refraction.",
  },
};

export const QUESTIONS: ProbeQuestion[] = [
  {
    id: "reflect",
    ask: "A torch beam hits a flat mirror at a slant. Where does the light go?",
    right: "Yes. It leaves at the same angle it arrived, on the other side.",
    options: [
      { id: "a", text: "It bounces off at the same slant, the other way" },
      { id: "b", text: "It goes straight back to the torch", gap: "light-straight-back" },
      { id: "c", text: "It sticks to the mirror and spreads out", gap: "light-sticks" },
    ],
  },
  {
    id: "image",
    ask: "You stand 1 metre in front of a flat mirror. Where does your image seem to be?",
    right: "Right. One metre behind the glass, as far behind as you are in front.",
    options: [
      { id: "a", text: "1 metre behind the mirror" },
      { id: "b", text: "On the surface of the mirror", gap: "image-on-surface" },
      { id: "c", text: "2 metres behind the mirror", gap: "image-double-distance" },
    ],
  },
  {
    id: "bent",
    ask: "A pencil in a glass of water looks bent where it meets the water. Why?",
    right: "Exactly. Light changes direction between water and air.",
    options: [
      { id: "a", text: "Light changes direction when it goes from water into air" },
      { id: "b", text: "The water really bends the pencil", gap: "object-really-bends" },
      { id: "c", text: "The water magnifies the pencil", gap: "water-magnifies" },
    ],
  },
];

/** The wrong choice behind an answer, if any. */
export function gapOf(questionId: string, optionId: string): Gap | null {
  const q = QUESTIONS.find((x) => x.id === questionId);
  const gap = q?.options.find((o) => o.id === optionId)?.gap;
  return gap ? GAPS[gap] : null;
}

/** Gaps found, in the order met, without repeats. */
export function gapsFound(answers: Record<string, string>): Gap[] {
  const seen = new Set<string>();
  const out: Gap[] = [];
  for (const q of QUESTIONS) {
    const g = answers[q.id] ? gapOf(q.id, answers[q.id]) : null;
    if (g && !seen.has(g.id)) {
      seen.add(g.id);
      out.push(g);
    }
  }
  return out;
}

export function summary(answers: Record<string, string>): string {
  const gaps = gapsFound(answers);
  if (!gaps.length) return "You got all three. Your ideas about light are solid, so we can go straight to the harder parts, like curved mirrors and lenses.";
  const names = gaps.map((g) => g.name);
  const list = names.length === 1 ? names[0] : `${names.slice(0, -1).join(", ")} and ${names[names.length - 1]}`;
  return `Good, now I know where to start. The thing to fix first is ${list}. That is quite normal, and it is quick to put right.`;
}
