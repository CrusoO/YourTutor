import type { Helpline } from "@/lib/api";

/** The helplines a distress or paused reply carries; anything that is not a complete entry is left out. Never made up here: only what the server sent. */
export function helplinesOf(value: unknown): Helpline[] {
  if (!Array.isArray(value)) return [];
  return value.filter((h): h is Helpline => !!h && typeof h === "object" && typeof (h as Helpline).id === "string" && typeof (h as Helpline).name === "string" && typeof (h as Helpline).number === "string");
}
