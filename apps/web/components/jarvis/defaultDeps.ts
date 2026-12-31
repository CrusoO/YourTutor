import { answerBrownie, reportMistake } from "@/lib/jarvis/answer";
import { askBrownie } from "@/lib/jarvis/ask";
import { askDemo, drawDemo } from "@/lib/jarvis/demo";
import { improveStatus, sendDeviceSignal, sendImproveEvent, setImprove } from "@/lib/api";
import { jarvisConverseEnabled, jarvisDemoEnabled, jarvisImproveEnabled } from "@/lib/flags";
import { converseBrownie } from "@/lib/jarvis/converse";
import { drawBrownie } from "@/lib/jarvis/draw";
import { FAMILIES } from "@/lib/jarvis/families";
import { renderFigure } from "@/lib/jarvis/figures";
import { applyLearn, loadLearner, resetLearner, saveLearner } from "@/lib/jarvis/learner";
import { practiceVariant } from "@/lib/jarvis/practice";
import { resolveChoice, routeText } from "@/lib/jarvis/router";
import { startSession, step } from "@/lib/jarvis/session";
import type { Family, ParsedProblem } from "@/lib/jarvis/types";
import type { JarvisDeps } from "@/lib/jarvis/ui/deps";
import { asrModelFor, LocalAsr } from "@/lib/jarvis/ui/local-listen";
import { currentLocale } from "@/lib/locale";
import { NarrationClips } from "@/lib/jarvis/ui/narration";
import { NeuralVoice } from "@/lib/jarvis/ui/neural";
import { loadScope, loadScreen } from "@/lib/jarvis/ui/screen";

/** The real wiring. Assumes FAMILIES is a record or list of Family; see the report for the other signatures assumed. */
function family(id: string): Family {
  const all = FAMILIES as unknown as Record<string, Family> | Family[];
  const f = Array.isArray(all) ? all.find((x) => x.id === id) : all[id];
  if (!f) throw new Error(`unknown family ${id}`);
  return f;
}

export function defaultDeps(): JarvisDeps {
  return {
    // An ambiguous read is settled by the tapped choice, using the same text again (it is still only in memory).
    route: (text, ctx) => {
      const rc = { screen: ctx.screen, families: FAMILIES, scope: ctx.scope };
      return ctx.prefer ? resolveChoice(ctx.prefer, text, rc) : routeText(text, rc);
    },
    // The screen already scaled the typed number to SI, so the family is asked directly (the router helper would scale twice).
    complete: (problem: ParsedProblem, key, valueSi) => family(problem.family).complete(problem, key, valueSi),
    readBack: (p) => family(p.family).readBack(p),
    buildLesson: (p) => family(p.family).lesson(p),
    diagnose: (lesson, stepId, answer) => family(lesson.family).diagnose(lesson, stepId, answer),
    startSession,
    improve: jarvisImproveEnabled()
      ? {
          status: improveStatus,
          set: setImprove,
          send: (event) => {
            void sendImproveEvent(event).catch(() => undefined);
          },
        }
      : undefined,
    // The runner binds the lesson into `diagnose`, so the reducer's lesson argument is dropped here.
    step: (session, event, diagnose) => step(session, event, (_lesson, stepId, answer) => diagnose(stepId, answer)),
    renderFigure,
    learner: {
      load: loadLearner,
      apply: (state, effect) => applyLearn(state, effect.diagnosis, effect.hintsUsed),
      save: saveLearner,
      reset: resetLearner,
    },
    loadScreen,
    signalDistress: sendDeviceSignal,
    loadScope,
    // Only variants whose lesson the code has fully checked are offered.
    practice: (problem, n) => {
      for (let k = 0; k < 4; k++) {
        const v = practiceVariant(problem, n + k);
        if (!v) return null;
        try {
          if (family(v.family).lesson(v).solution.verified) return v;
        } catch {
          /* try the next numbers */
        }
      }
      return null;
    },
    // Demo mode swaps the two model calls for one fixed example; everything after the call is the real code.
    ask: jarvisDemoEnabled() ? askDemo : askBrownie,
    draw: jarvisDemoEnabled() ? drawDemo : drawBrownie,
    answer: jarvisDemoEnabled() ? undefined : answerBrownie,
    report: jarvisDemoEnabled() ? undefined : reportMistake,
    converse: jarvisConverseEnabled() ? converseBrownie : undefined,
    neural: new NeuralVoice(),
    clips: new NarrationClips(),
    intro: true,
    local: new LocalAsr(asrModelFor(currentLocale())),
  };
}
