import type { BeatChip, ExploreGoal, FigureSpec, Lesson, LessonStep, ParsedProblem, RevealBeat } from "../types";
import { SK_FORMULA, SK_RAY, SK_SIZE, SK_WHERE } from "../diagnosis/optics";
import { jarvisConfrontEnabled } from "@/lib/flags";
import { DRAG_MAX, dragMinFor } from "./figure";
import { FOCUS_TOL, TWO_F_TOL, imageFor } from "./math";
import { RAY_CHOICES, ZONE_IDS, NOTHING_ID } from "./regions";
import { buildSolution, contextOf, say, type Ctx } from "./solve";

type GoalId = "real" | "small" | "big" | "close" | "tiny";

const GOAL_PREDICATE: Record<GoalId, string> = {
  real: "imageReal",
  small: "imageSmaller",
  big: "imageRealBigger",
  close: "imageCloseInSize",
  tiny: "imageTiny",
};

/** Which explore goal fits the starting position: one that is not already true. */
export function goalFor(ctx: Ctx): GoalId {
  const { f, u } = ctx;
  if (!ctx.conv) return Math.abs(imageFor(f, u, FOCUS_TOL).m) >= 0.75 ? "tiny" : "close";
  if (u < f * (1 + FOCUS_TOL)) return "real";
  if (u < 2 * f * (1 - TWO_F_TOL)) return "small";
  return "big";
}

function bandFor(goal: GoalId, f: number, lo: number, hi: number): { from: number; to: number } {
  const a = Math.abs(f);
  switch (goal) {
    case "real":
      return { from: 1.2 * a, to: hi };
    case "small":
      return { from: 2.1 * a, to: hi };
    case "big":
      return { from: 1.2 * a, to: 1.9 * a };
    case "close":
      return { from: lo, to: a / 3 };
    case "tiny":
      return { from: 2.5 * a, to: hi };
  }
}

function exploreGoal(ctx: Ctx, lo: number, hi: number): ExploreGoal {
  const g = goalFor(ctx);
  const c = ctx.device === "mirror" ? "C" : "2F";
  const k = (n: string) => `optics.goal.${g}.${n}`;
  return {
    id: g,
    ask: say(k("ask"), { c }),
    hints: [say(k("h1"), { c }), say(k("h2"), { c }), say(k("h3"), { c })],
    win: say(k("win"), { c }),
    predicate: GOAL_PREDICATE[g],
    band: bandFor(g, ctx.f, lo, hi),
    skill: SK_SIZE,
  };
}

function revealBeats(ctx: Ctx): RevealBeat[] {
  const img = imageFor(ctx.f, ctx.u);
  const nature = img.none ? "none" : img.real ? "real" : "virtual";
  const chips: BeatChip[] = [];
  if (!img.none) {
    chips.push({ say: say(img.real ? "optics.chip.real" : "optics.chip.virtual") });
    chips.push({ say: say(img.upright ? "optics.chip.upright" : "optics.chip.inverted") });
    chips.push({ say: say(`optics.chip.size.${img.size}`) });
  } else {
    chips.push({ say: say("optics.chip.parallel_out") }, { say: say("optics.chip.no_image") });
  }
  chips.push({ say: say(ctx.conv ? "optics.rule.parallel_conv" : "optics.rule.parallel_div"), rule: true });
  return [
    {
      say: say(`optics.ray1.${ctx.variant}`),
      cues: ["focus", "ray1_in", "ray1_out"],
      chips: [{ say: say("optics.chip.parallel_ray") }, { say: say("optics.chip.focus") }],
      holdMs: 3200,
    },
    {
      say: say(`optics.ray3.${ctx.device}`),
      cues: ["ray3_in", "ray3_out"],
      chips: [{ say: say(ctx.device === "mirror" ? "optics.chip.pole" : "optics.chip.centre") }, { say: say("optics.chip.same_angle") }],
      holdMs: 3000,
    },
    {
      say: say(`optics.image.${ctx.variant}.${nature}`),
      cues: ["image", "readouts"],
      chips,
      holdMs: 1500,
    },
  ];
}

/** The whole guided lesson for a mirror or lens problem. Throws when the problem is not complete. */
export function buildLesson(problem: ParsedProblem): Lesson {
  const ctx = contextOf(problem);
  const fa = Math.abs(ctx.f);
  const lo = dragMinFor(ctx.conv) * fa;
  const hi = DRAG_MAX * fa;
  const reverse = ctx.unknown === "f" || ctx.unknown === "u";
  const data: Record<string, string | number> = { kind: ctx.kind, unit: ctx.unit, unitScale: ctx.scale };
  if (ctx.unknown === "f") data.hidePoints = 1;
  if (ctx.unknown === "u") data.hideObject = 1;
  const figure: FigureSpec = {
    id: ctx.device,
    params: { f: ctx.f, u: ctx.u },
    data,
    drag: { param: "u", min: lo, max: hi, step: fa / 20, label: say("optics.drag.object") },
  };

  const steps: LessonStep[] = [];
  const skills = [SK_WHERE, SK_RAY, SK_SIZE];
  if (reverse) {
    skills.push(SK_FORMULA);
    steps.push({
      kind: "attempt",
      id: "attempt",
      prompt: say(`optics.attempt.${ctx.unknown}`, { unit: ctx.unit }),
      unit: "m",
      displayUnit: ctx.unit,
      scale: ctx.scale,
      skill: SK_FORMULA,
    });
  } else {
    steps.push({
      kind: "predict",
      id: "predict",
      prompt: say("optics.predict.prompt"),
      choices: ZONE_IDS[ctx.variant].map((id) => ({ id, label: say(`optics.zone.${id}`) })),
      tapZones: true,
      nothingChoice: { id: NOTHING_ID, label: say("optics.choice.none") },
      skill: SK_WHERE,
    });
    steps.push({
      kind: "test",
      id: "test",
      prompt: say(`optics.test.prompt.${ctx.variant}`),
      cues: ["ray1_in"],
      choices: RAY_CHOICES[ctx.variant].map((id) => ({ id, label: say(`optics.ray.${id}`) })),
      skill: SK_RAY,
    });
  }
  const confront = !reverse && ctx.variant === "mirror_conv" && jarvisConfrontEnabled();
  if (confront) {
    // a wrong guess is shown on the picture, the real rays are followed to show neither reaches it, and only then comes the true picture
    for (const [zone, mis] of [["behind", "JV.MIRROR.IMAGE_BEHIND"], ["pf", "JV.MIRROR.IMAGE_NEAR_POLE"]] as const) {
      steps.push({
        kind: "reveal",
        id: `confront.${zone}`,
        onlyFor: [mis],
        beats: [
          { say: say(`optics.confront.guess.${zone}`), seededSay: say(`optics.confront.seeded.${zone}`), cues: [`guess_${zone}`], chips: [{ say: say("optics.chip.your_guess") }], holdMs: 3200 },
          {
            say: say("optics.confront.rays"),
            cues: ["ray1_in", "ray1_out", "ray3_in", "ray3_out"],
            chips: [{ say: say("optics.chip.parallel_ray") }, { say: say("optics.chip.pole") }],
            holdMs: 3600,
          },
        ],
      });
    }
  }
  steps.push({ kind: "reveal", id: "reveal", beats: revealBeats(ctx), ...(confront ? { clear: ["guess_behind", "guess_pf"] } : {}) });
  steps.push({ kind: "explore", id: "explore", goal: exploreGoal(ctx, lo, hi) });
  steps.push({
    kind: "recap",
    id: "recap",
    say: say(`optics.recap.${ctx.variant}`),
    chips: [{ say: say("optics.chip.parallel_ray") }, { say: say("optics.chip.rays_cross") }, { say: say("optics.chip.position_size") }],
  });

  return {
    id: `optics.${ctx.variant}`,
    family: ctx.device,
    title: say(`optics.title.${ctx.variant}`),
    problem,
    solution: buildSolution(ctx),
    figure,
    steps,
    skills,
  };
}
