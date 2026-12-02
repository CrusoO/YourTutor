import coverageFile from "../../../../../packages/shared/fixtures/scene_objects/coverage.json";

/**
 * Which syllabus topics have a checked drawing, read on the device from the one shared coverage list. A question that names a topic we have
 * not drawn yet is told so, honestly, instead of being offered a guessed drawing. Nothing here is sent anywhere: the text is matched in
 * the browser and only the topic's id could ever leave the device (and only if the learner taps "tell the team").
 */
export const STATUS_LADDER = coverageFile.statuses as readonly string[];

interface Row { topicId: string; name?: string; words?: string[]; status: string }
const ROWS = coverageFile.rows as Row[];

export const statusRank = (status: string): number => STATUS_LADDER.indexOf(status);
/** A topic with no drawing at all yet (queued, or not even queued). */
export const isUndrawn = (row: { status: string }): boolean => statusRank(row.status) < statusRank("building");

export interface Gap { topicId: string; name: string }

const normalise = (text: string): string =>
  ` ${text
    .toLowerCase()
    .replace(/['’]/g, "'")
    .replace(/[^\p{L}\p{N}']+/gu, " ")
    .trim()} `;

/**
 * The undrawn topic a question is about, or null. Matches whole words and phrases from the list's own `words` for each undrawn row; the row
 * with the most matches wins and a tie goes to the first listed, so the answer is the same every time.
 */
export function findGap(text: string): Gap | null {
  return findGapScored(text)?.gap ?? null;
}

/** The same, with how strong the match is: a phrase ("glass prism") counts double a single word, so a specific name can be told from a shared word. */
export function findGapScored(text: string): { gap: Gap; score: number } | null {
  if (typeof text !== "string" || !text.trim()) return null;
  const hay = normalise(text);
  let best: { row: Row; n: number } | null = null;
  for (const row of ROWS) {
    if (!isUndrawn(row) || !row.words?.length || !row.name) continue;
    const n = row.words.reduce((sum, w) => (hay.includes(normalise(w)) ? sum + (w.includes(" ") ? 2 : 1) : sum), 0);
    if (n > 0 && (!best || n > best.n)) best = { row, n };
  }
  return best ? { gap: { topicId: best.row.topicId, name: best.row.name! }, score: best.n } : null;
}

/** Every topic id the list knows: the only ids a request to the team may carry. */
export const KNOWN_TOPIC_IDS: ReadonlySet<string> = new Set(ROWS.map((r) => r.topicId));
