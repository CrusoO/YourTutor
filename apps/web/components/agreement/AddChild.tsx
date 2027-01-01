"use client";

import { useEffect, useState, type FormEvent } from "react";
import AgreementForm from "@/components/agreement/AgreementForm";
import { Choice } from "@/components/ui/choice";
import { addChildCopy as words, ui } from "@/lib/agreement-copy";
import { acceptAgreement, myAgreements } from "@/lib/agreements-api";
import { addChild, ApiError, getContextOptions, locale } from "@/lib/api";
import { stepOptions, type ContextLike } from "@/lib/chat/machine";
import { quickBoard, quickContext } from "@/lib/quick-start";

type Phase = "loading" | "failed" | "agree" | "fields" | "added";

/**
 * A guardian adds a child: a name, a class and a PIN. The board is filled in as in the quick start and is not
 * asked. The guardian agreement comes first when it is missing, because a child added without it has no consent
 * and cannot learn.
 */
export default function AddChild({ onDone, onCancel }: { onDone: (id: string) => void; onCancel?: () => void }) {
  const [phase, setPhase] = useState<Phase>("loading");
  const [ctx, setCtx] = useState<ContextLike | null>(null);
  const [name, setName] = useState("");
  const [grade, setGrade] = useState<number | null>(null);
  const [pin, setPin] = useState("");
  const [made, setMade] = useState<{ id: string; family_code: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function load() {
    setPhase("loading");
    try {
      const [options, mine] = await Promise.all([getContextOptions(), myAgreements()]);
      setCtx(quickContext({ grades: options.grades, curricula: options.curricula }));
      setPhase(mine.agreements.some((a) => a.role === "guardian" && a.complete) ? "fields" : "agree");
    } catch {
      setPhase("failed");
    }
  }

  useEffect(() => {
    void load();
  }, []);

  const grades = ctx ? stepOptions(ctx, {}, "grade").filter((o) => o.available && o.value !== "adult") : [];
  const ready = Boolean(name.trim() && grade !== null && /^[0-9]{4,6}$/.test(pin)) && !busy;

  async function agree(items: string[], version: string) {
    setBusy(true);
    setError("");
    try {
      await acceptAgreement("guardian", version, items);
      setPhase("fields");
    } catch (caught) {
      setError(caught instanceof ApiError && caught.status === 409 ? ui.versionChanged : ui.failed);
    }
    setBusy(false);
  }

  async function submit(event: FormEvent) {
    event.preventDefault();
    const board = ctx && grade !== null ? quickBoard(ctx, { grade }) : undefined;
    if (!ready || grade === null || !board) return;
    setBusy(true);
    setError("");
    try {
      setMade(await addChild({ display_name: name.trim(), grade, board, home_language: locale(), pin }));
      setPhase("added");
    } catch (caught) {
      setError(caught instanceof ApiError && caught.code === "pin_in_use" ? words.pinInUse : ui.failed);
    }
    setBusy(false);
  }

  return (
    <section className="stack" lang="en" data-testid="add-child">
      {phase === "loading" ? <p role="status">…</p> : null}
      {phase === "failed" ? (
        <>
          <p className="banner" role="alert">
            {words.loadFailed}
          </p>
          <button type="button" className="secondary" onClick={() => void load()}>
            {words.retry}
          </button>
        </>
      ) : null}
      {phase === "agree" ? <AgreementForm role="guardian" busy={busy} onSubmit={(i, v) => void agree(i, v)} /> : null}
      {phase === "fields" ? (
        <form className="stack" onSubmit={(e) => void submit(e)}>
          <h1>{words.title}</h1>
          <p>{words.intro}</p>
          <label>
            {words.name}
            <input value={name} maxLength={30} autoComplete="off" onChange={(e) => setName(e.target.value)} />
            <span className="muted">{words.nameHint}</span>
          </label>
          <div className="stack" role="group" aria-labelledby="add-child-class">
            <strong id="add-child-class">{words.grade}</strong>
            <div className="flex flex-wrap gap-2">
              {grades.map((o) => (
                <Choice key={o.value} selected={grade === Number(o.value)} onClick={() => setGrade(Number(o.value))}>
                  {`${words.grade} ${o.value}`}
                </Choice>
              ))}
            </div>
          </div>
          <label>
            {words.pin}
            <input
              value={pin}
              inputMode="numeric"
              maxLength={6}
              autoComplete="off"
              onChange={(e) => setPin(e.target.value.replace(/[^0-9]/g, ""))}
            />
            <span className="muted">{words.pinHint}</span>
          </label>
          <button type="submit" disabled={!ready}>
            {busy ? ui.saving : words.submit}
          </button>
        </form>
      ) : null}
      {phase === "added" && made ? (
        <div className="card stack" role="status" data-testid="child-added">
          <h1>{words.addedTitle.replace("{name}", name.trim())}</h1>
          <p>{words.addedIntro}</p>
          <p>
            {words.familyCode}: <strong data-testid="family-code">{made.family_code}</strong>
            <br />
            {words.pinLabel}: <strong>{pin}</strong>
          </p>
          <p className="muted">{words.lost}</p>
          <button type="button" onClick={() => onDone(made.id)}>
            {words.done}
          </button>
        </div>
      ) : null}
      {error ? (
        <p className="banner" role="alert">
          {error}
        </p>
      ) : null}
      {onCancel && phase !== "added" ? (
        <button type="button" className="secondary" onClick={onCancel}>
          {words.cancel}
        </button>
      ) : null}
    </section>
  );
}
