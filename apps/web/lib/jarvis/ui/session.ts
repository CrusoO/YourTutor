import { getContextOptions, guestStart, hasStudentToken, type ContextOptions } from "@/lib/api";
import { currentLocale } from "@/lib/locale";
import { QUICK_START_DEFAULT_BOARD } from "@/lib/quick-start";
import { vlog } from "./voice-debug";

/**
 * The voice and the AI conversation both need a session on the server (an anonymous guest: no name, email or school). A visitor who opened
 * /ask directly, or in a new tab or a private window, has none, and every one of those requests came back 401. This starts a guest
 * session the first time one is needed, with the same default class the quick start uses, and only after the learner has said yes
 * to the notice that needs it.
 */
export interface GuestChoice {
  curriculum_id: string;
  grade: number;
  subject: string;
}

/** The default board and class if it has lessons, else the first board, class and subject on offer. Pure. */
export function pickGuestContext(ctx: Pick<ContextOptions, "curricula">): GuestChoice | null {
  const usable = ctx.curricula.filter((c) => c.grades.some((g) => g.subjects.length));
  const board = usable.find((c) => c.id === QUICK_START_DEFAULT_BOARD) ?? usable[0];
  if (!board) return null;
  const withSubjects = board.grades.filter((g) => g.subjects.length);
  const grade = withSubjects.find((g) => g.grade === 10) ?? withSubjects[0];
  return { curriculum_id: board.id, grade: grade.grade, subject: grade.subjects[0].id };
}

let pending: Promise<boolean> | null = null;

/** True when a session exists (or was just started). Calls made at the same time share one start. */
export function ensureSession(): Promise<boolean> {
  if (hasStudentToken()) return Promise.resolve(true);
  pending ??= (async () => {
    try {
      const pick = pickGuestContext(await getContextOptions());
      if (!pick) {
        vlog("session", "no class on offer, could not start a guest");
        return false;
      }
      await guestStart({ ...pick, home_language: currentLocale(), device_timezone: Intl.DateTimeFormat().resolvedOptions().timeZone });
      vlog("session", "started a guest session");
      return true;
    } catch (e) {
      vlog("session", `could not start a guest: ${e instanceof Error ? e.message.slice(0, 80) : "error"}`);
      return false;
    } finally {
      pending = null;
    }
  })();
  return pending;
}
