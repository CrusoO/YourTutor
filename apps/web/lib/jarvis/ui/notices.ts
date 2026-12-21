/**
 * The five notices that can ask the learner something before a voice or an AI reply is used (listen on this device, AI conversation,
 * made-to-order voice, natural-voice download, microphone). Each keeps its own wording and consent logic; this only decides which one
 * is on screen. At most one is shown, in this order of priority, and the next appears once the first is answered.
 */
export const NOTICE_ORDER = ["local", "converse", "live", "neural", "mic"] as const;
export type NoticeId = (typeof NOTICE_ORDER)[number];

export function activeNotice(pending: Record<NoticeId, boolean>): NoticeId | null {
  return NOTICE_ORDER.find((id) => pending[id]) ?? null;
}
