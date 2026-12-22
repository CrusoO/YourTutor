"use client";

import { useEffect, useMemo, useState } from "react";
import Scene3D from "@/components/jarvis/Scene3D";
import { PROCEDURAL } from "@/lib/jarvis/scene/objects-procedural";
import { PERSON_CHECKS, REF_MAX, factsHash, type Signature } from "@/lib/jarvis/scene/signature";
import { STRUCTURE, checkObject } from "@/lib/jarvis/scene/structure-check";
import { FALLBACK_PALETTE } from "@/lib/jarvis/scene/three-build";
import type { Object3DScene } from "@/lib/jarvis/scene/types";
import { JARVIS_CSS } from "@/lib/jarvis/ui/css";

/**
 * The reviewer's checklist for a built-by-maths object: the live 3D view beside every written structure fact. For each fact the reviewer
 * ticks "right" or flags it, and writes where they checked it (a short pointer: the book, class and figure, never text copied from it).
 * The facts the build already measures show their result beside them. Five things only a person can judge are ticked separately. When
 * everything is ticked, the page shows the signature to paste into signatures.json. Nothing here is sent anywhere.
 */
type Mark = "unset" | "ok" | "flag";
interface Draft { reviewer: string; marks: Mark[]; refs: string[]; person: string[] }

const text = (t: string) => ({ key: "scene.raw", params: { text: t } });
const today = () => new Date().toISOString().slice(0, 10);
const draftKey = (id: string) => `yt_object_review_${id}`;

function reviewScene(id: string, parts: readonly string[]): Object3DScene {
  return {
    id: `review:${id}`,
    subject: "review",
    topic: id,
    concept: "object3d",
    objectId: id,
    provenance: "unreviewed",
    title: text(id),
    parts: parts.map((p) => ({ id: p, label: text(p.replace(/-/g, " ")), meaning: text(p) })),
    beats: [{ say: text("review"), reveals: [...parts] }],
  };
}

/** A mark button: plain when off, solid green (right) or red (wrong) when on, so a tick can be told from no tick at a glance. */
const markStyle = (on: boolean, colour: string): React.CSSProperties => ({
  width: "auto",
  padding: "6px 14px",
  borderRadius: 8,
  border: `2px solid ${colour}`,
  background: on ? colour : "transparent",
  color: on ? "var(--c-bg)" : colour,
  fontWeight: 700,
  textTransform: "none",
  letterSpacing: 0,
});

const blank = (n: number): Draft => ({ reviewer: "", marks: Array(n).fill("unset"), refs: Array(n).fill(""), person: [] });

function loadDraft(id: string, n: number): Draft {
  try {
    const d = JSON.parse(window.localStorage.getItem(draftKey(id)) ?? "null") as Draft | null;
    if (d && d.marks?.length === n && d.refs?.length === n) return d;
  } catch {
    /* no saved draft */
  }
  return blank(n);
}

export default function ObjectReview() {
  const ids = PROCEDURAL.map((p) => p.id).filter((id) => STRUCTURE[id]);
  const [id, setId] = useState(ids[0]);
  const proc = PROCEDURAL.find((p) => p.id === id)!;
  const facts = STRUCTURE[id];
  const [draft, setDraft] = useState<Draft>(() => blank(facts.rules.length));
  const [measured, setMeasured] = useState<Array<string | null> | null>(null);
  const [hash, setHash] = useState("");
  const [hover, setHover] = useState<string | null>(null);
  const scene = useMemo(() => reviewScene(id, proc.parts), [id, proc]);

  useEffect(() => {
    setDraft(loadDraft(id, facts.rules.length));
    setMeasured(null);
    let off = false;
    void (async () => {
      setHash(await factsHash(facts.rules));
      try {
        const three = await import("three");
        const built = proc.build(three, FALLBACK_PALETTE);
        const results = checkObject(three, built, facts.rules);
        if (!off) setMeasured(results);
      } catch {
        if (!off) setMeasured(null);
      }
    })();
    return () => {
      off = true;
    };
  }, [id, proc, facts]);

  useEffect(() => {
    try {
      window.localStorage.setItem(draftKey(id), JSON.stringify(draft));
    } catch {
      /* a draft is a convenience */
    }
  }, [id, draft]);

  const set = (patch: Partial<Draft>) => setDraft((d) => ({ ...d, ...patch }));
  const setMark = (i: number, m: Mark) => set({ marks: draft.marks.map((x, k) => (k === i ? (x === m ? "unset" : m) : x)) });
  const setRef = (i: number, v: string) => set({ refs: draft.refs.map((x, k) => (k === i ? v.replace(/\s+/g, " ").slice(0, REF_MAX) : x)) });
  const togglePerson = (pid: string) => set({ person: draft.person.includes(pid) ? draft.person.filter((x) => x !== pid) : [...draft.person, pid] });

  const allMeasuredHold = measured !== null && measured.every((m) => m === null);
  const flagged = draft.marks.filter((m) => m === "flag").length;
  const missing: string[] = [];
  if (draft.reviewer.trim().length < 2) missing.push("your name");
  if (measured === null) missing.push("the measuring to finish");
  else if (!allMeasuredHold) missing.push("every measured fact to hold");
  if (draft.marks.some((m) => m !== "ok")) missing.push(flagged ? "the flagged facts to be fixed" : "every fact marked right");
  if (draft.refs.some((r) => r.trim().length < 3)) missing.push("a source pointer for every fact");
  if (PERSON_CHECKS.some((c) => !draft.person.includes(c.id))) missing.push("the five checks only a person can make");
  const ready = missing.length === 0;

  const signature: Signature = { reviewer: draft.reviewer.trim(), date: today(), factsHash: hash, refs: draft.refs.map((r) => r.trim()), personChecks: [...draft.person] };
  const json = JSON.stringify({ [id]: signature }, null, 2);
  const [copied, setCopied] = useState(false);
  const copyIt = async () => {
    try {
      await navigator.clipboard.writeText(json);
      setCopied(true);
    } catch {
      setCopied(false);
    }
  };

  return (
    <div className="jv" style={{ padding: 16, maxWidth: 1180, margin: "0 auto" }}>
      <style>{JARVIS_CSS}</style>
      <h1 style={{ fontSize: "1.3rem", margin: "0 0 4px" }}>Check an object against the real structure</h1>
      <p style={{ margin: "0 0 12px", color: "var(--c-muted)" }}>
        Open your book beside this page. For each fact, look at the picture and say whether it is right. Write where you checked it (a pointer such as the class,
        chapter and figure, never text from the book). Nothing on this page is sent anywhere.
      </p>
      <label>
        Object{" "}
        <select value={id} onChange={(e) => setId(e.target.value)} data-testid="object-pick">
          {ids.map((o) => (
            <option key={o} value={o}>
              {o}
            </option>
          ))}
        </select>
      </label>
      <p style={{ margin: "6px 0 12px", fontSize: ".85rem" }} data-testid="status">
        Status: facts {facts.reviewed ? "signed" : "not signed yet"}. Facts hash <code>{hash || "..."}</code>
      </p>
      <div style={{ display: "flex", gap: 20, flexWrap: "wrap", alignItems: "flex-start" }}>
        <div style={{ flex: "1 1 380px", minWidth: 0, position: "sticky", top: 8 }}>
          <Scene3D scene={scene} cues={["b0"]} ask={{ on: false, picked: hover, onPart: () => undefined }} fallback={<p>This page needs a browser with WebGL to show the object.</p>} />
          <p style={{ fontSize: ".8rem", color: "var(--c-muted)" }}>Drag to turn it. Move over a fact to light up the part it is about.</p>
        </div>
        <div style={{ flex: "1 1 460px", minWidth: 0 }}>
          <ol style={{ listStyle: "none", padding: 0, margin: 0, display: "grid", gap: 10 }} data-testid="facts">
            {facts.rules.map((r, i) => {
              const result = measured ? measured[i] : undefined;
              return (
                <li
                  key={i}
                  onMouseEnter={() => setHover(r.a)}
                  onFocus={() => setHover(r.a)}
                  onMouseLeave={() => setHover(null)}
                  style={{ border: "1px solid var(--c-line)", borderRadius: "var(--r-2)", padding: 10 }}
                >
                  <div style={{ fontWeight: 600 }}>{r.fact}</div>
                  <div style={{ fontSize: ".8rem", color: result === null ? "var(--c-success)" : result ? "var(--c-danger)" : "var(--c-muted)" }}>
                    {result === undefined ? "Measuring..." : result === null ? "Measured on the 3D model: holds" : `Measured on the 3D model: ${result}`}
                  </div>
                  <div style={{ display: "flex", gap: 8, margin: "8px 0", flexWrap: "wrap" }}>
                    <button type="button" aria-pressed={draft.marks[i] === "ok"} onClick={() => setMark(i, "ok")} data-testid={`ok-${i}`} style={markStyle(draft.marks[i] === "ok", "var(--c-success)")}>
                      Right
                    </button>
                    <button type="button" aria-pressed={draft.marks[i] === "flag"} onClick={() => setMark(i, "flag")} data-testid={`flag-${i}`} style={markStyle(draft.marks[i] === "flag", "var(--c-danger)")}>
                      Wrong or unsure
                    </button>
                  </div>
                  <input
                    value={draft.refs[i]}
                    onChange={(e) => setRef(i, e.target.value)}
                    maxLength={REF_MAX}
                    placeholder="Where you checked: class, chapter, figure (a pointer only)"
                    aria-label={`Source pointer for fact ${i + 1}`}
                    style={{ width: "100%" }}
                    data-testid={`ref-${i}`}
                  />
                </li>
              );
            })}
          </ol>
          <h2 style={{ fontSize: "1.05rem", margin: "18px 0 6px" }}>Five things only a person can judge</h2>
          <div style={{ display: "grid", gap: 6 }}>
            {PERSON_CHECKS.map((c) => (
              <label key={c.id} style={{ display: "flex", gap: 8, alignItems: "flex-start" }}>
                <input type="checkbox" checked={draft.person.includes(c.id)} onChange={() => togglePerson(c.id)} data-testid={`person-${c.id}`} /> <span>{c.text}</span>
              </label>
            ))}
          </div>
          <h2 style={{ fontSize: "1.05rem", margin: "18px 0 6px" }}>Sign</h2>
          <label>
            Your name <input value={draft.reviewer} onChange={(e) => set({ reviewer: e.target.value.slice(0, 60) })} data-testid="reviewer" />
          </label>
          {ready ? (
            <div data-testid="sign-out">
              <p style={{ fontSize: ".85rem" }}>
                Paste this into <code>packages/shared/fixtures/scene_objects/signatures.json</code> and set <code>reviewed</code> to <code>true</code> for {id} in{" "}
                <code>structure.json</code>. If the facts change later, the signature goes stale and the object drops back to checked.
              </p>
              <pre data-testid="signature" style={{ overflow: "auto", maxHeight: 260, padding: 8, background: "var(--c-surface-2)", borderRadius: 8 }}>
                {json}
              </pre>
              <button type="button" onClick={() => void copyIt()}>
                {copied ? "Copied" : "Copy"}
              </button>
            </div>
          ) : (
            <p data-testid="missing" style={{ fontSize: ".85rem", color: "var(--c-muted)" }}>
              Still needed: {missing.join("; ")}.
            </p>
          )}
        </div>
      </div>
    </div>
  );
}
