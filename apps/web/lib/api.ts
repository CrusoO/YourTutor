const API =
  typeof window === "undefined"
    ? process.env.API_URL || process.env.NEXT_PUBLIC_API_URL || "http://localhost:8000"
    : process.env.NEXT_PUBLIC_API_URL || "/api";

import type { ActionRules } from "./chat/actions";
import type { FinderRules } from "./chat/finder";
import type { AiBlock, LessonOpeningResult, LessonRestResult, LessonResult } from "./lessons/ai-lesson";
import type { Lesson } from "./lessons/types";
import { setLocale } from "./locale";

export type ActionPayload = {
  type: string;
  lesson?: Lesson;
  rejected?: boolean;
  /** Approved sources of an explanation, shown as chips. */
  sources?: { id: string; title: string }[];
  /** The server's verdict on a lesson beat answer (faded example, scene question). */
  lesson_correct?: boolean | null;
  item_id?: string | null;
  skill_id?: string | null;
  hint_level?: number | null;
  text?: string | null;
  correct?: boolean | null;
  ended_reason?: string | null;
  reason?: string | null;
  resumable?: boolean;
  extras?: Record<string, unknown>;
  /** The formative grade of an explain-back (never part of mastery): good, partly or not_yet. */
  grade?: string | null;
  session_type?: string;
  phase?: string;
  hint_level_shown?: number;
  allow_hint?: boolean;
  can_request_help?: boolean;
  /** Deprecated: use can_request_help. */
  can_request_hint?: boolean;
  can_show_solution?: boolean;
  dont_know_option?: boolean;
  item?: {
    id: string;
    type: string;
    stem: string;
    prediction?: string;
    options?: { id: string; label: string }[];
    steps?: string[];
    answer?: string;
    /** Rights labels, sent only for an original, calculation-checked practice question. */
    labels?: ItemLabels;
    skill_ids?: string[];
    /** "checked" only when the item's verification record is calculation-checked and intact. */
    check?: "checked" | "not_checked";
  } | null;
};

export type ItemLabels = {
  question: string;
  badge: string;
  reviewed?: string;
  pattern?: string;
};

export type SessionView = {
  id: string;
  type: string;
  student_id: string;
  action: ActionPayload;
  progress: {
    items_completed: number;
    active_ms: number;
    resumable: boolean;
    ended_reason?: string | null;
  };
};

/**
 * Storage that never throws. Order: localStorage, then sessionStorage, then an in-memory map. Some browsers
 * (private mode, blocked site data) make window.localStorage throw on access or on write; the app must still work.
 */
const memory = new Map<string, string>();

const memoryStore: Storage = {
  get length() {
    return memory.size;
  },
  clear: () => memory.clear(),
  getItem: (key) => memory.get(key) ?? null,
  key: (index) => [...memory.keys()][index] ?? null,
  removeItem: (key) => void memory.delete(key),
  setItem: (key, value) => void memory.set(key, String(value)),
};

function usable(pick: () => Storage): Storage | null {
  try {
    const candidate = pick();
    const probe = "yt_probe";
    candidate.setItem(probe, "1");
    candidate.removeItem(probe);
    return candidate;
  } catch {
    return null;
  }
}

/** The one safe browser store: the device, else this tab, else memory. It never throws. */
export function safeStorage(): Storage | null {
  return store();
}

export type StorageMode = "device" | "tab" | "memory";

/** Where sign-in is kept right now: the device, only this tab, or only until the page reloads. */
export function storageMode(): StorageMode {
  if (typeof window === "undefined") return "device";
  if (usable(() => window.localStorage)) return "device";
  return usable(() => window.sessionStorage) ? "tab" : "memory";
}

function store(): Storage | null {
  if (typeof window === "undefined") return null;
  return (
    usable(() => window.localStorage) ?? usable(() => window.sessionStorage) ?? memoryStore
  );
}

/** An anonymous guest is kept for this tab only: closing the tab forgets them. A real sign-in uses the device store. */
function tab(): Storage | null {
  if (typeof window === "undefined") return null;
  return usable(() => window.sessionStorage) ?? memoryStore;
}

function read(key: string): string {
  return tab()?.getItem(key) || store()?.getItem(key) || "";
}

function token(): string {
  return read("yt_token");
}

/** Is a student (or guest) token stored on this device? */
export function hasStudentToken(): boolean {
  return token() !== "";
}

export function setToken(value: string) {
  tab()?.removeItem("yt_token"); // a real sign-in replaces any guest of this tab
  tab()?.removeItem("yt_student");
  store()?.setItem("yt_token", value);
}

/** Forget the student (or guest) on this device. */
export function clearStudent() {
  store()?.removeItem("yt_token");
  store()?.removeItem("yt_student");
  tab()?.removeItem("yt_token");
  tab()?.removeItem("yt_student");
}

export function setStudentId(value: string) {
  store()?.setItem("yt_student", value);
}

export function studentId(): string {
  return read("yt_student");
}

/** The interface language and its setter live in lib/locale.ts (one store, live languages only); re-exported here. */
export { currentLocale as locale, setLocale } from "./locale";

async function authedFetch(path: string, init: RequestInit = {}) {
  const headers = new Headers(init.headers);
  headers.set("Content-Type", "application/json");
  const auth = token();
  if (auth) headers.set("Authorization", `Bearer ${auth}`);
  return fetch(`${API}${path}`, { ...init, headers });
}

async function req(path: string, init: RequestInit = {}) {
  const response = await authedFetch(path, init);
  if (!response.ok) {
    const detail = await response.text();
    throw Object.assign(new Error(detail || response.statusText), { status: response.status });
  }
  const ctype = response.headers.get("content-type") || "";
  if (ctype.includes("text/html")) {
    return response.text();
  }
  return response.json();
}

/**
 * A child signs in with the family code, or the short username a guardian made, and a PIN. The two look
 * alike on a keyboard, so the likelier one is tried first and the other once if the answer is "no".
 */
export async function studentLogin(family_code: string, pin: string) {
  const name = family_code.trim();
  const asCode = { family_code: name.toUpperCase() };
  const asName = { username: name.toLowerCase() };
  const order = name.length === 8 ? [asName, asCode] : [asCode, asName];
  let body: { access_token: string } | null = null;
  let failure: Error = new Error("login failed");
  for (const who of order) {
    const response = await authedFetch("/auth/student-login", { method: "POST", body: JSON.stringify({ ...who, pin }) });
    if (response.ok) {
      body = await response.json();
      break;
    }
    failure = Object.assign(new Error((await response.text()) || response.statusText), { status: response.status });
    // Only a plain "no such login" (401, 404) tries the other name form. A lockout (423), a rate limit (429)
    // or any other error is surfaced as it is, never retried.
    if (response.status !== 401 && response.status !== 404) break;
  }
  if (!body) throw failure;
  setStaffToken(""); // one role per device: a student sign-in replaces any guardian or teacher sign-in
  setToken(body.access_token);
  return body;
}

export type ContextOptions = {
  /** Every class the product knows about (from config), so empty ones can say "coming soon". */
  grades?: number[];
  curricula: {
    id: string;
    titles?: Record<string, string>;
    grades: { grade: number; subjects: { id: string; books: { id: string; medium: string | null }[] }[] }[];
  }[];
  languages: { code: string; name: string }[];
};

export type GuestStartBody = {
  curriculum_id: string;
  grade: number;
  subject: string;
  home_language: string;
  device_timezone: string;
};

/** The context picker's choices: curriculum, grade, subject and language. No login needed. */
export async function getContextOptions(): Promise<ContextOptions> {
  return req("/context/options");
}

/** A support line the API may show (config/helplines.yaml). Hours are null until the owner confirms them. */
export type Helpline = { id: string; kind: string; name: string; number: string; hours: string | null; verified: boolean };

/** The checks the topic finder runs in the browser on typed text (a GET: no user text is sent). */
export async function getFinderRules(language: string): Promise<FinderRules> {
  return req(`/context/finder-rules?language=${encodeURIComponent(language)}`);
}

/** The words of this student's class topics (a GET: no user text is sent). */
export async function getScopeTable() {
  return req("/students/me/scope-table");
}

/** Start as a guest: no name, email or school; the reply carries the student's token. */
export async function guestStart(body: GuestStartBody) {
  const out = await req("/guest/start", { method: "POST", body: JSON.stringify(body) });
  store()?.removeItem("yt_token");
  store()?.removeItem("yt_student");
  tab()?.setItem("yt_token", out.token);
  tab()?.setItem("yt_student", out.student_id);
  setLocale(body.home_language);
  return out;
}

/** Keep a learner session (a limited-mode child's, or an adult's) for this tab, as a guest's is. */
export function keepTabSession(token: string, studentId: string) {
  store()?.removeItem("yt_token");
  store()?.removeItem("yt_student");
  tab()?.setItem("yt_token", token);
  tab()?.setItem("yt_student", studentId);
}

/** Answer the first-run or warm-up re-offer. Resolves with the kind of session to start. */
export async function answerOnboarding(
  choice: "warmup" | "start_beginning" | "not_now",
): Promise<{ next: { session_type: string } }> {
  return req("/students/me/onboarding", { method: "POST", body: JSON.stringify({ choice }) });
}

export async function today() {
  return req("/students/me/today");
}

export type DevScenario = {
  name: string;
  title: string;
  description: string;
  family_code: string;
  pin: string;
  seeded: boolean;
};

/** Dev only: re-create every scenario (takes up to a minute). */
export async function seedDevScenarios(): Promise<{ ok: boolean; output: string }> {
  return req("/dev/seed", { method: "POST" });
}

export type DevLessonRow = {
  id: string;
  skill_id: string;
  title: string;
  source_ref: string;
  status: string;
  beats: string[];
};

/** Dev only (no login): list lessons, fetch one, and let the server check a widget result. */
export async function listDevLessons(): Promise<{ lessons: DevLessonRow[] }> {
  return req("/dev/lessons");
}

export async function getDevLesson(id: string): Promise<Lesson> {
  return req(`/dev/lessons/${encodeURIComponent(id)}`);
}

export async function verifyDevWidget(
  lesson_id: string,
  widget_id: string,
  final_state: unknown,
): Promise<{ ok: boolean; code: string | null }> {
  return req("/dev/widgets/verify", {
    method: "POST",
    body: JSON.stringify({ lesson_id, widget_id, final_state }),
  });
}

/** Dev only: the API answers 404 unless DEV_TOOLS and ALLOW_DRAFT_CONTENT are on. */
export async function listDevScenarios(): Promise<{ scenarios: DevScenario[] }> {
  return req("/dev/scenarios");
}

export async function startSession(
  type: string,
  sid: string,
  chapterId?: string,
): Promise<SessionView> {
  return req("/sessions", {
    method: "POST",
    body: JSON.stringify({ student_id: sid, type, ...(chapterId ? { chapter_id: chapterId } : {}) }),
  });
}

export type ChapterStatus =
  | "not_started"
  | "learning"
  | "can_do_it"
  | "solid"
  | "review_due"
  | "coming_soon";

export type ChapterCard = {
  id: string;
  title: string;
  live: boolean;
  status: ChapterStatus;
  recommended: boolean;
  skills_total: number;
  skills_can_do_it: number;
};

export type SkillStatus = Exclude<ChapterStatus, "coming_soon">;

export type PathSkill = {
  id: string;
  title: string;
  level: number;
  status: SkillStatus;
  unlocked: boolean;
  current: boolean;
  has_lesson: boolean;
};

export async function getChapters(
  sid: string,
): Promise<{ student_id: string; subject: string; chapters: ChapterCard[] }> {
  return req(`/students/${sid}/chapters`);
}

export async function getChapterSkills(
  sid: string,
  chapterId: string,
): Promise<{ chapter: Omit<ChapterCard, "recommended">; skills: PathSkill[] }> {
  return req(`/students/${sid}/chapters/${encodeURIComponent(chapterId)}/skills`);
}

export async function startSkipAhead(
  sid: string,
  chapterId: string,
  skillId: string,
): Promise<SessionView> {
  return req(
    `/students/${sid}/chapters/${encodeURIComponent(chapterId)}/skills/${encodeURIComponent(skillId)}/skip-ahead`,
    { method: "POST" },
  );
}

export async function getSession(id: string): Promise<SessionView> {
  return req(`/sessions/${id}`);
}

export async function postEvent(
  sessionId: string,
  event_type: string,
  payload: Record<string, unknown> = {},
  item_id?: string | null,
): Promise<SessionView & { session_id: string }> {
  return req(`/sessions/${sessionId}/events`, {
    method: "POST",
    body: JSON.stringify({
      client_event_id: crypto.randomUUID(),
      event_type,
      item_id: item_id || null,
      payload,
    }),
  });
}

// ── video jobs ────────────────────────────────────────────────────────────────

export type VideoJobTopic = {
  node_id: string;
  chapter_title: string;
  section_title: string;
  page_start: number | null;
  page_end: number | null;
};

export type VideoJob = {
  id: string;
  node_id: string;
  status: "queued" | "running" | "done" | "failed" | "cancelled";
  stage: string | null;
  stage_label: string | null;
  error_code: string | null;
  error_message: string | null;
  events: unknown[];
  created_at: string;
  started_at: string | null;
  completed_at: string | null;
};

export async function getVideoJobTopics(
  nodePrefix = "cbse.10.maths",
): Promise<{ topics: VideoJobTopic[] }> {
  return req(`/video-jobs/topics?node_prefix=${encodeURIComponent(nodePrefix)}`);
}

export async function createVideoJob(
  nodeId: string,
  idempotencyKey: string,
): Promise<VideoJob> {
  return req("/video-jobs", {
    method: "POST",
    body: JSON.stringify({ node_id: nodeId, idempotency_key: idempotencyKey }),
  });
}

export type VideoSource = { title: string; sections: { heading: string; body: string }[] };

/** A video made from the explanation just written: the API accepts only text it signed for this student. */
export async function createSourceVideoJob(video: { source: VideoSource; proof: string }, idempotencyKey: string): Promise<VideoJob> {
  return req("/video-jobs", {
    method: "POST",
    body: JSON.stringify({ source: video.source, source_proof: video.proof, idempotency_key: idempotencyKey }),
  });
}

export type StoryResult =
  | { kind: "story"; story: Record<string, unknown>; proof: string }
  | { kind: "unavailable"; reason: string }
  | { kind: "refused" | "distress" | "out_of_scope"; message: string; helplines?: Helpline[] }
  | { kind: "empty" };

/** The question planned as an animated story and written scene by scene (shapes, motion and narration). */
export async function explainStory(prompt: string, language: "en" | "hi"): Promise<StoryResult> {
  return req("/explain/story", { method: "POST", body: JSON.stringify({ prompt, language }) });
}

/**
 * The one network call of the optional doubt server check (ADR 0005). `body` is the JSON text of a `doubt-expr/1`
 * built by lib/doubt/send.ts; nothing else may be passed. Never logged; errors carry no body.
 */
export async function doubtSolve(body: string): Promise<{ status: number; json: unknown }> {
  const response = await authedFetch("/doubt/solve", { method: "POST", body });
  let json: unknown = null;
  try {
    json = await response.json();
  } catch {
    json = null;
  }
  return { status: response.status, json };
}

/**
 * The one network call of the step check (practice loop, slice 1). `body` is the JSON text of a `step-check/1` built by
 * lib/practice/steps.ts, sent only after the student taps Check step. Never logged; errors carry no body.
 */
export async function practiceCheckSteps(body: string): Promise<{ status: number; json: unknown }> {
  const response = await authedFetch("/practice/check-steps", { method: "POST", body });
  let json: unknown = null;
  try {
    json = await response.json();
  } catch {
    json = null;
  }
  return { status: response.status, json };
}

/** A video from a story this API wrote and signed for this student: the engine draws and animates it. */
export async function createStoryVideoJob(story: Record<string, unknown>, proof: string, idempotencyKey: string): Promise<VideoJob> {
  return req("/video-jobs", {
    method: "POST",
    body: JSON.stringify({ story, story_proof: proof, idempotency_key: idempotencyKey }),
  });
}

export type Explanation =
  | {
      kind: "explanation";
      title: string;
      sections: { heading: string; body: string }[];
      /**
       * The video content signed by the API for this student.
       * `story` = animated story (preferred, ADR 0091); `source` = text-card fallback.
       */
      video?: { story: Record<string, unknown>; proof: string } | { source: VideoSource; proof: string };
    }
  | { kind: "unavailable"; reason: string }
  | { kind: "refused" | "distress" | "out_of_scope"; message: string; reason?: string; helplines?: Helpline[] }
  | { kind: "empty" };

/** The in-depth, first-principles explanation of a typed question. The question is never kept by the page. */
export async function explainQuestion(prompt: string, language: "en" | "hi"): Promise<Explanation> {
  return req("/explain", { method: "POST", body: JSON.stringify({ prompt, language }) });
}

/** The question built as an interactive lesson: hook, predict, widgets, checks, recap (see lib/lessons/ai-lesson.ts). */
export async function explainLesson(prompt: string, language: "en" | "hi"): Promise<LessonResult> {
  return req("/explain/lesson", { method: "POST", body: JSON.stringify({ prompt, language }) });
}

/** Just a hook and a prediction, fast, so the first question is on screen within seconds. */
export async function explainLessonOpening(prompt: string, language: "en" | "hi"): Promise<LessonOpeningResult> {
  return req("/explain/lesson/opening", { method: "POST", body: JSON.stringify({ prompt, language }) });
}

/** The rest of the lesson, written knowing the opening the student has already seen. */
export async function explainLessonRest(prompt: string, language: "en" | "hi", opening: AiBlock[]): Promise<LessonRestResult> {
  return req("/explain/lesson", { method: "POST", body: JSON.stringify({ prompt, language, opening }) });
}

export type GroupLesson = {
  code: string;
  prompt: string;
  language: "en" | "hi";
  blocks: AiBlock[];
  closed: boolean;
  /** Whether this page may offer to send results back (off while there is no age gate to rely on). */
  results_open: boolean;
};

/** A shared lesson, opened by its code. No sign-in and no model: it is the lesson the organiser checked. */
export async function openGroup(code: string): Promise<GroupLesson> {
  return req(`/groups/${encodeURIComponent(code)}`);
}

export type GroupAnswer = { question: string; kind: "predict" | "check"; right: boolean; confidence: "sure" | "unsure" | null; idea: string | null };

/** How the learner did, with no name or account. Sending again replaces the earlier answer. */
export async function sendGroupResults(code: string, items: GroupAnswer[]): Promise<{ accepted: number }> {
  return req(`/groups/${encodeURIComponent(code)}/results`, { method: "POST", body: JSON.stringify({ items }) });
}

export async function publishGroup(prompt: string, language: "en" | "hi", blocks: AiBlock[]): Promise<{ code: string; path: string }> {
  return req("/groups", { method: "POST", body: JSON.stringify({ prompt, language, blocks }) });
}

export type GroupListing = { code: string; path: string; prompt: string; created_at: string; closed: boolean; participants: number };

export async function myGroups(): Promise<{ groups: GroupListing[] }> {
  return req("/groups");
}

export type GroupSummary = {
  code: string;
  prompt: string;
  participants: number;
  minimum: number;
  cell: number;
  ready: boolean;
  questions: { question: string; kind: string; answered: number; wrong: number | null; sure_wrong: number | null; ideas: { idea: string; count: number }[] }[];
};

export async function groupSummary(code: string): Promise<GroupSummary> {
  return req(`/groups/${encodeURIComponent(code)}/summary`);
}

export async function closeGroup(code: string): Promise<{ closed: boolean }> {
  return req(`/groups/${encodeURIComponent(code)}/close`, { method: "POST" });
}

export type TutorTurn = { role: "user" | "assistant"; content: string };
/** What Brownie says when it cannot answer: an authored line and the next choices (ids the client knows). */
export type TutorFallback = { reason: string; text: string; offers: { id: string; label: string }[] };
export type TutorReply =
  | { kind: "reply"; text: string; language?: string }
  | { kind: "unavailable"; reason: string; fallback?: TutorFallback }
  | { kind: "refused" | "distress" | "out_of_scope"; message: string; reason?: string; helplines?: Helpline[] }
  | { kind: "empty" };

/**
 * A short Socratic reply to a follow-up question. The client sends the conversation each time; nothing is kept.
 * With `onDelta` the reply arrives as it is written, one checked sentence at a time; the returned reply is
 * always the final one and replaces whatever was shown (it differs only if the server had to step in).
 */
export async function explainChat(
  prompt: string,
  language: "en" | "hi",
  history: TutorTurn[],
  onDelta?: (text: string) => void,
): Promise<TutorReply> {
  const body = JSON.stringify({ prompt, language, history });
  if (!onDelta) return req("/explain/chat", { method: "POST", body });
  return streamChat(body, onDelta);
}

const DELIM = String.fromCharCode(10, 10); // a blank line ends one server-sent event

async function streamChat(body: string, onDelta: (text: string) => void): Promise<TutorReply> {
  const response = await authedFetch("/explain/chat/stream", { method: "POST", body });
  if (!response.ok) throw new Error((await response.text()) || response.statusText);
  if (!response.body || !(response.headers.get("content-type") || "").includes("text/event-stream")) {
    return response.json(); // a server or proxy that does not stream: the plain reply
  }
  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let pending = "";
  let result: TutorReply | null = null;
  for (;;) {
    const { done, value } = await reader.read();
    pending += decoder.decode(value, { stream: !done });
    const events = pending.split(DELIM);
    pending = done ? "" : (events.pop() ?? "");
    for (const raw of events) {
      const line = raw.trim();
      if (!line.startsWith("data:")) continue;
      let event: { type?: string; text?: string; result?: TutorReply };
      try {
        event = JSON.parse(line.slice(5));
      } catch {
        continue;
      }
      if (event.type === "delta" && typeof event.text === "string") onDelta(event.text);
      else if (event.type === "final" && event.result) result = event.result;
    }
    if (done) break;
  }
  if (!result) throw new Error("the reply stopped early");
  return result;
}

/** The words that mean a command, matched in the browser on typed text (a GET: no user text is sent). */
export async function getActionRules(language: string): Promise<ActionRules> {
  return req(`/actions/rules?language=${encodeURIComponent(language)}`);
}

export type ImproveStatus = { available: boolean; on: boolean };

/** "Help improve Brownie": whether this learner may choose it (an adult, signed in) and whether it is on. */
export async function improveStatus(): Promise<ImproveStatus> {
  return req("/students/me/improve");
}

export async function setImprove(on: boolean): Promise<ImproveStatus> {
  return req("/students/me/improve", { method: "PUT", body: JSON.stringify({ on }) });
}

/** One anonymous practice outcome: the kind of problem and two yes/no facts, plus an optional mistake id. Never text. */
export async function sendImproveEvent(event: { family: string; helped: boolean; correct: boolean; gap: string | null }): Promise<void> {
  await authFetch("/improve/events", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(event) });
}

/** The learning card a signed-in learner chose to keep in their account (a guest is refused). */
export async function keepLessonRecords(records: unknown[]): Promise<{ saved: number }> {
  return req("/students/me/lesson-records", { method: "POST", body: JSON.stringify({ records }) });
}

export async function clearLessonRecords(): Promise<{ cleared: boolean }> {
  return req("/students/me/lesson-records", { method: "DELETE" });
}

export async function getVideoJob(jobId: string): Promise<VideoJob> {
  return req(`/video-jobs/${jobId}`);
}

export async function cancelVideoJob(jobId: string): Promise<VideoJob> {
  return req(`/video-jobs/${jobId}/cancel`, { method: "POST" });
}

/**
 * Low-level authenticated fetch for non-JSON responses (e.g. MP4 blobs).
 * Caller is responsible for checking response.ok.
 */
export async function authFetch(path: string, init: RequestInit = {}): Promise<Response> {
  const headers = new Headers(init.headers);
  const auth = token();
  if (auth) headers.set("Authorization", `Bearer ${auth}`);
  return fetch(`${API}${path}`, { ...init, headers });
}

// ── pilot enrol ───────────────────────────────────────────────────────────────

export async function enrolPilot(body: Record<string, unknown>) {
  return req("/admin/pilot/enrol", {
    method: "POST",
    headers: { "X-Pilot-Key": process.env.NEXT_PUBLIC_PILOT_KEY || "dev-pilot" },
    body: JSON.stringify(body),
  });
}

/** The offline pack for the signed-in student's chapter. */
export async function getPack() {
  return req("/students/me/pack");
}

/** Send queued offline events; the reply carries the server's recomputed learner state. */
export async function postSync(body: unknown) {
  return req("/sync/events", { method: "POST", body: JSON.stringify(body) });
}

// ---- guardians and teachers (their own sign-in; the student token is left alone) -------------

const STAFF_KEY = "yt_staff_token";

export function staffToken(): string {
  return store()?.getItem(STAFF_KEY) || "";
}

export function setStaffToken(value: string) {
  if (value) store()?.setItem(STAFF_KEY, value);
  else store()?.removeItem(STAFF_KEY);
}

export async function staffReq(path: string, init: RequestInit = {}) {
  const headers = new Headers(init.headers);
  headers.set("Content-Type", "application/json");
  const auth = staffToken();
  if (auth) headers.set("Authorization", `Bearer ${auth}`);
  const response = await fetch(`${API}${path}`, { ...init, headers });
  if (!response.ok) throw await apiError(response);
  return response.json();
}

/** A failed API call. `code` is the API's machine code when it sent one, e.g. "email_unavailable". */
export class ApiError extends Error {
  constructor(
    message: string,
    readonly status: number,
    readonly code: string = "",
  ) {
    super(message);
  }
}

export async function apiError(response: Response): Promise<ApiError> {
  const text = await response.text();
  let code = "";
  try {
    const detail = JSON.parse(text)?.detail;
    if (detail && typeof detail === "object" && typeof detail.code === "string") code = detail.code;
  } catch {
    /* not JSON */
  }
  return new ApiError(text || response.statusText, response.status, code);
}

/** True when the sign-in code could not be sent (the API answered 503 email_unavailable). */
export function isEmailUnavailable(error: unknown): boolean {
  return error instanceof ApiError && error.code === "email_unavailable";
}

/** True when a text-message code could not be sent (503 sms_unavailable). */
export function isSmsUnavailable(error: unknown): boolean {
  return error instanceof ApiError && error.code === "sms_unavailable";
}

/** A sign-in contact: an email, or a phone number. */
export type Contact = { email: string } | { phone: string };

export async function requestStaffCode(contact: string | Contact) {
  const body = typeof contact === "string" ? { email: contact } : contact;
  return staffReq("/auth/request-otp", { method: "POST", body: JSON.stringify(body) });
}

export async function verifyStaffCode(contact: string | Contact, code: string) {
  const who = typeof contact === "string" ? { email: contact } : contact;
  const out = await staffReq("/auth/verify-otp", {
    method: "POST",
    body: JSON.stringify({ ...who, code }),
  });
  clearStudent(); // one role per device: a guardian or teacher sign-in replaces any student sign-in
  setStaffToken(out.access_token);
  return out;
}

export const whoAmI = () => staffReq("/auth/me");
export const familyExport = () => staffReq("/parents/me/export");
export type NewChild = { display_name: string; grade: number; board: string; home_language: string; pin: string };
/** A guardian adds a child. The PIN is saved with the child or not at all (409 pin_in_use when a sibling has it). */
export const addChild = (child: NewChild): Promise<{ id: string; family_code: string }> =>
  staffReq("/students", { method: "POST", body: JSON.stringify(child) });
export const deleteFamily = () => staffReq("/parents/me", { method: "DELETE" });
export type SafetyNotice = {
  student_id: string;
  student_name: string;
  flag_ids: string[];
  last_at: string;
  paused: boolean;
};
/** The Ask page screens typed text on the device and never sends it. After a worrying message it sends this one signal: a category and nothing else. A failure is ignored; the child already has the reply. */
export const sendDeviceSignal = (category: "abuse" | "other"): void => {
  void req("/safety/device-signal", { method: "POST", body: JSON.stringify({ category }) }).catch(() => undefined);
};
export const safetyNotices = (): Promise<{ notices: SafetyNotice[]; helplines: Helpline[] }> =>
  staffReq("/parents/me/safety-notices");
export const acknowledgeSafetyFlag = (studentId: string, flagId: string) =>
  staffReq(`/students/${studentId}/safety-flags/${flagId}/acknowledge`, { method: "POST" });
export const guardianView = (studentId: string, lang?: string) =>
  staffReq(`/students/${studentId}/guardian-view${lang ? `?lang=${encodeURIComponent(lang)}` : ""}`);
export const setChildLanguage = (studentId: string, home_language: string) =>
  staffReq(`/students/${studentId}/language`, { method: "PUT", body: JSON.stringify({ home_language }) });
export const teacherClasses = () => staffReq("/teacher/classes");
export const classView = (classId: string, kind: "heatmap" | "stuck" | "alerts") =>
  staffReq(`/teacher/classes/${classId}/${kind}`);
export type Mistake = {
  misconception_id: string;
  label: string;
  explanation: string;
  students: number;
  occurrences: number;
  skill_title: string;
  chapter: string;
  example: { stem: string; steps: string[] } | null;
};
export type MistakeList = {
  state: "ok" | "none" | "not_enough_students";
  window_days: number;
  minimum_students: number;
  mistakes: Mistake[];
};
export type WarmupItem = {
  item_id: string;
  skill_title: string;
  stem: string;
  options: { id: string; text: string }[];
  answer: string;
  steps: string[];
  targets: { misconception_id: string; label: string };
};
export type Warmup = {
  state: "ok" | "no_items" | "none" | "not_enough_students";
  seed: string;
  size: number;
  short_by: number;
  items: WarmupItem[];
  targets: { misconception_id: string; label: string }[];
};
export const classMistakes = (classId: string, days = 14): Promise<MistakeList> =>
  staffReq(`/teacher/classes/${classId}/mistakes?days=${days}`);
export const classWarmup = (classId: string, seed: string, days = 14): Promise<Warmup> =>
  staffReq(`/teacher/classes/${classId}/warmup?days=${days}&seed=${encodeURIComponent(seed)}`);
export const reviewQueue = () => staffReq("/teacher/review-queue");
export const decideReview = (id: string, decision: "ok" | "bad") =>
  staffReq(`/teacher/review-queue/${id}`, { method: "POST", body: JSON.stringify({ decision }) });

export type ReviewCard = {
  id: string;
  content_hash: string;
  stem: string;
  answer: string;
  answer_text: string | null;
  verification: { state: "verified" | "unchecked" | "mismatch"; detail: string };
  /** `explanation` is the sentence the student is told for this choice; "" when there is none. */
  wrong_options: { answer: string; text: string; misconceptions: string[]; explanation?: string }[];
  hindi: { stem: string | null; options: Record<string, string> };
  approvals: number;
  approvals_needed: number;
  blocked: boolean;
  notes: { reviewer: string; decision: string; note: string }[];
  my_decision: { decision: string; note: string | null } | null;
};
export type ReviewDecision = "approve" | "reject" | "fix";
/** Staff only: draft content items still waiting for review, one page at a time. */
export const reviewItems = (offset = 0): Promise<{ total: number; items: ReviewCard[] }> =>
  staffReq(`/staff/review/items?status=pending&limit=10&offset=${offset}`);
export const decideItem = (
  id: string,
  body: { content_hash: string; decision: ReviewDecision; note?: string },
): Promise<ReviewCard> =>
  staffReq(`/staff/review/items/${encodeURIComponent(id)}/decision`, {
    method: "POST",
    body: JSON.stringify(body),
  });

/* ---- Reviewer desk (NEXT_PUBLIC_REVIEWER_DESK; the API needs REVIEWER_DESK_ENABLED) ---- */
export type DeskSeverity = "blocker" | "must_fix" | "nice_to_fix";
export type DeskDecision = ReviewDecision | "skip";
export type DeskFixNote = { question_index: number; text: string };
/** A decision as the API keeps it (yours, or another reviewer's by pseudonym). */
export type DeskOther = {
  reviewer: string;
  decision: string;
  note: string | null;
  severity: DeskSeverity | null;
  reason_code: string | null;
  checks: (boolean | null)[] | null;
  fix_notes: DeskFixNote[];
};
/** A card with the reviewer desk on. `approvals`, `blocked`, `others` stay null or empty until you have decided. */
export type DeskCard = {
  id: string;
  skill_ids: string[];
  type: string;
  content_hash: string;
  stem: string;
  answer: string;
  answer_text: string | null;
  verification: ReviewCard["verification"];
  wrong_options: ReviewCard["wrong_options"];
  solution_steps: string[];
  hints: string[];
  hindi: ReviewCard["hindi"];
  approvals: number | null;
  approvals_needed: number;
  blocked: boolean | null;
  notes: { reviewer: string; decision: string; note: string | null }[];
  others: DeskOther[];
  my_decision: (Pick<DeskOther, "severity" | "reason_code" | "checks" | "fix_notes"> & { decision: string; note: string | null }) | null;
  my_history: { decision: string; severity: DeskSeverity | null; created_at: string; changed_after_seeing?: boolean }[];
  /** How the answer was checked: a machine (factory-stamped) or a person must do it. Absent from older API builds. */
  check_tag?: "machine_checked" | "needs_person";
  check_label?: string;
  /** Plain-text description of a diagram the question needs (model-drafted items only). */
  diagram_note?: string | null;
  /** Only when template approval is on: which sample of its question type this is, or null when it is not a sample. */
  template?: { template_id: string; sample_index: number; sample_count: number; questions: number } | null;
};
export type DeskDecisionBody = {
  content_hash: string;
  /** "withdraw" is Undo: it ends your own standing decision (the API keeps it as a new row). */
  decision: DeskDecision | "withdraw";
  note?: string;
  severity?: DeskSeverity;
  reason_code?: string;
  checks?: (boolean | null)[];
  fix_notes?: DeskFixNote[];
  active_seconds?: number;
};
/** Which chapter to review: from `deskChapters`. Left out, every chapter. */
export type DeskScope = { class: number; subject: string; chapter: string };
/** The first `limit` questions you have not decided yet (the API's `todo` filter), so there is no offset to keep in step. `total` is how many you have left. */
export const deskItems = (limit = 10, scope?: DeskScope | null): Promise<{ total: number; items: DeskCard[] }> => {
  const query = new URLSearchParams({ status: "todo", limit: String(limit) });
  if (scope) {
    query.set("class", String(scope.class));
    query.set("subject", scope.subject);
    query.set("chapter", scope.chapter);
  }
  return staffReq(`/staff/review/items?${query.toString()}`);
};
/** One class / subject / chapter that has questions to review; `pending` counts what is left for you. */
export type DeskChapter = { class: number | null; subject: string | null; chapter: string; title: string; in_curriculum: boolean; total: number; pending: number; templates_pending?: number };
export const deskChapters = (): Promise<{ groups: DeskChapter[]; template_mode?: boolean }> => staffReq("/staff/review/chapters");
/** Admin only, template approval on (404 otherwise): question types by state, in total and per chapter. */
export type DeskTemplateSummary = {
  totals: { in_review: number; ready: number; blocked: number; escalated: number; total: number };
  chapters: { chapter: string; title: string; in_review: number; ready: number; blocked: number; escalated: number; total: number }[];
  blocked: { template_id: string; template_hash: string; generator_version: string; state: string; chapter: string; questions: number; samples: string[] }[];
};
export const deskTemplateSummary = (): Promise<DeskTemplateSummary> => staffReq("/staff/review/templates/summary");
/** Active review seconds you have logged today (UTC) and the daily cap. Shown, never enforced. */
export const deskToday = (): Promise<{ active_seconds_today: number; daily_cap_seconds: number }> =>
  staffReq("/staff/review/me/today");
/** The API's plain-text refusal (`detail` as a string), or "" when it sent none. */
export function apiDetail(error: unknown): string {
  if (!(error instanceof ApiError)) return "";
  try {
    const detail = JSON.parse(error.message)?.detail;
    return typeof detail === "string" ? detail : "";
  } catch {
    return "";
  }
}
export const decideDesk = (id: string, body: DeskDecisionBody): Promise<DeskCard> =>
  staffReq(`/staff/review/items/${encodeURIComponent(id)}/decision`, {
    method: "POST",
    body: JSON.stringify(body),
  });
/** The API's 422 for a desk decision: `{code, errors:[{field,message}]}` inside `detail`. Empty when it is not that. */
export function deskErrors(error: unknown): { field: string; message: string }[] {
  if (!(error instanceof ApiError) || error.status !== 422) return [];
  try {
    const list = JSON.parse(error.message)?.detail?.errors;
    return Array.isArray(list)
      ? list.filter((e) => e && typeof e.field === "string" && typeof e.message === "string")
      : [];
  } catch {
    return [];
  }
}
export type DeskReviewer = { id: string; email: string; role: string; suspended: boolean };
/** Admin only: every invited reviewer with how much they have done. Facts about the account, no votes. */
export type DeskReviewerRow = DeskReviewer & {
  invited_at: string;
  last_decision_at: string | null;
  decision_count: number;
  terms_accepted?: boolean;
};
export const listReviewers = (): Promise<{ reviewers: DeskReviewerRow[] }> => staffReq("/staff/review/reviewers");
/** Admin only. The API answers each invite, suspend and reinstate with the account. */
export const inviteReviewer = (email: string): Promise<DeskReviewer> =>
  staffReq("/staff/review/reviewers", { method: "POST", body: JSON.stringify({ email }) });
export const setReviewerSuspended = (id: string, suspended: boolean): Promise<DeskReviewer> =>
  staffReq(`/staff/review/reviewers/${encodeURIComponent(id)}/${suspended ? "suspend" : "reinstate"}`, {
    method: "POST",
  });
/** Admin only. A one-time sign-in code to hand to the reviewer; the API returns it once and never again. */
export const issueReviewerSignInCode = (id: string): Promise<{ code: string; expires_at: string }> =>
  staffReq(`/staff/review/reviewers/${encodeURIComponent(id)}/sign-in-code`, { method: "POST" });

/** Dev only: a token for a preview guardian or teacher (404 unless DEV_TOOLS is on). */
export async function devStaffToken(role: "parent" | "teacher", scenario?: string) {
  const out = await staffReq("/dev/staff-token", {
    method: "POST",
    body: JSON.stringify({ role, scenario }),
  });
  clearStudent();
  setStaffToken(out.token);
  return out as { token: string; email: string; role: string };
}

// ---- class codes -------------------------------------------------------------------------------

export type JoinResult = { class_id: string; class_name: string; status: "pending" | "active"; shared: boolean };
export type MyClass = { class_id: string; name: string; status: "pending" | "active" };
export type CodeStatus = { enabled: boolean; expired: boolean; expires_at: string | null; pending_count: number };
export type ClassRequest = {
  student_id: string;
  student_name: string;
  class_id: string;
  class_name: string;
  teacher: string;
  requested_at: string | null;
};

/** Why a join failed, for one plain message: a wrong code, too many tries, or a guest. */
export type JoinFailure = "bad_code" | "slow" | "guest" | "signed_out";

export class JoinError extends Error {
  constructor(readonly reason: JoinFailure) {
    super(reason);
  }
}

/** A student joins a class by code. The reply never says which of unknown, off or expired it was. */
export async function joinClass(code: string, label: string): Promise<JoinResult> {
  const response = await authedFetch("/classes/join", {
    method: "POST",
    body: JSON.stringify(label.trim() ? { code, label } : { code }),
  });
  if (response.ok) return response.json();
  if (response.status === 429) throw new JoinError("slow");
  if (response.status === 409) throw new JoinError("guest");
  if (response.status === 401 || response.status === 403) throw new JoinError("signed_out");
  throw new JoinError("bad_code");
}
export const myClasses = (): Promise<{ classes: MyClass[] }> => req("/students/me/classes");
export const leaveClass = (classId: string) => req(`/students/me/classes/${classId}`, { method: "DELETE" });
export const classCodeStatus = (classId: string): Promise<CodeStatus> =>
  staffReq(`/classes/${classId}/join-code`);
export const makeClassCode = (
  classId: string,
  expiresInDays: number | null,
): Promise<{ code: string; expires_at: string | null }> =>
  staffReq(`/classes/${classId}/join-code`, {
    method: "POST",
    body: JSON.stringify({ expires_in_days: expiresInDays }),
  });
export const disableClassCode = (classId: string) =>
  staffReq(`/classes/${classId}/join-code`, { method: "DELETE" });
export const joinRequests = (classId: string): Promise<{ requests: { label: string }[]; count: number }> =>
  staffReq(`/classes/${classId}/join-requests`);
export const classRequests = (): Promise<{ requests: ClassRequest[] }> => staffReq("/parents/me/class-requests");
export const decideClassRequest = (classId: string, studentId: string, verb: "accept" | "decline") =>
  staffReq(`/parents/me/class-requests/${classId}/${studentId}/${verb}`, { method: "POST" });
