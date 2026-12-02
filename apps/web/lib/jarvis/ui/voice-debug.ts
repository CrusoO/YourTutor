import { authFetch } from "@/lib/api";

/**
 * A local diagnostics trail for the voice chain, for finding out why a learner cannot hear Brownie. It does nothing unless the build
 * sets NEXT_PUBLIC_VOICE_DEBUG=1, and the API only keeps it when VOICE_DEBUG is on and it is not production. It sends event names, status
 * codes and error types, never anything anyone said or Brownie said: callers pass a kind and a short technical detail.
 */
const on = () => process.env.NEXT_PUBLIC_VOICE_DEBUG === "1";

let buffer: { t: number; kind: string; detail: string }[] = [];
let timer: ReturnType<typeof setTimeout> | null = null;
let dead = false; // the API said the log is off: stop sending
let started = false;

async function flush(): Promise<void> {
  timer = null;
  const events = buffer.splice(0, 50);
  if (!events.length) return;
  try {
    const r = await authFetch("/voice/debug", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ events, agent: typeof navigator === "undefined" ? "" : navigator.userAgent.slice(0, 120) }),
    });
    if (r.status === 404) dead = true;
  } catch {
    /* the log must never get in the way of the page */
  }
  if (buffer.length && !dead && !timer) timer = setTimeout(() => void flush(), 800);
}

/** One event. `detail` must be technical (a status, an error name, a count), never text a person said or heard. */
export function vlog(kind: string, detail: string | number | boolean = ""): void {
  if (!on() || dead) return;
  buffer.push({ t: Date.now() % 1_000_000, kind: kind.slice(0, 40), detail: String(detail).slice(0, 300) });
  if (!timer) timer = setTimeout(() => void flush(), 800);
}

/** Once per page: the facts that decide whether sound can play at all, and any error the page throws. */
export function startVoiceDebug(extra: Record<string, string | number | boolean> = {}): void {
  if (!on() || started || typeof window === "undefined") return;
  started = true;
  const nav = navigator as Navigator & { userActivation?: { hasBeenActive: boolean } };
  vlog(
    "env",
    [
      `visibility=${document.visibilityState}`,
      `userActivated=${nav.userActivation?.hasBeenActive ?? "unknown"}`,
      `speechSynthesis=${"speechSynthesis" in window}`,
      `audioContext=${typeof AudioContext !== "undefined"}`,
      ...Object.entries(extra).map(([k, v]) => `${k}=${v}`),
    ].join(" "),
  );
  void navigator.mediaDevices?.enumerateDevices?.().then(
    (d) => vlog("outputs", `audio outputs=${d.filter((x) => x.kind === "audiooutput").length}`),
    () => vlog("outputs", "unknown"),
  );
  window.addEventListener("error", (e) => vlog("page-error", String(e.message).slice(0, 200)));
  window.addEventListener("unhandledrejection", (e) => vlog("page-rejection", String((e.reason && (e.reason.name || e.reason.message)) || e.reason).slice(0, 200)));
  document.addEventListener("visibilitychange", () => vlog("visibility", document.visibilityState));
}

/** For tests. */
export function resetVoiceDebug(): void {
  buffer = [];
  timer = null;
  dead = false;
  started = false;
}
