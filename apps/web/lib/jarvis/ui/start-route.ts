import { findGapScored, type Gap } from "../scene/coverage";
import { matchSubject, matchTopicScored, type SubjectId, type TopicId } from "./curriculum";

/**
 * Where a short message at the start of the chat goes. When the learner names a topic we have not drawn yet more specifically than any
 * topic we have (a phrase like "glass prism" against a shared word like "refraction"), that is said honestly ("not drawn yet"), so a
 * learner is never handed a stand-in lesson. A tie goes to the lesson we have. Then a subject.
 * Everything is matched on the device; nothing leaves it.
 */
export type StartRoute = { k: "gap"; gap: Gap } | { k: "topic"; id: TopicId } | { k: "subject"; id: SubjectId } | { k: "none" };

export function startRoute(text: string): StartRoute {
  const short = !/\d/.test(text) && text.trim().split(/\s+/).filter(Boolean).length <= 7;
  const topic = matchTopicScored(text);
  const gap = short ? findGapScored(text) : null;
  if (gap && (!topic || gap.score > topic.n)) return { k: "gap", gap: gap.gap };
  if (topic) return { k: "topic", id: topic.t.id };
  const subject = matchSubject(text);
  if (subject) return { k: "subject", id: subject };
  return { k: "none" };
}
