"use client";

import { useRef, useState } from "react";
import { reportMistake } from "@/lib/jarvis/answer";
import { REPORT_REASONS, type ReportFn } from "@/lib/jarvis/answer-types";
import { copy, say } from "@/lib/jarvis/copy";

/**
 * "Report a mistake" under a lesson, a written explanation or a shared lesson (ADR 0006). One reason code is sent,
 * never the lesson or the question. The first tap on a reason sends one report and closes the choices.
 */
export function ReportMistake({ report = reportMistake }: { report?: ReportFn }) {
  const [state, setState] = useState<"idle" | "choosing" | "sending" | "sent" | "failed">("idle");
  const sending = useRef(false);
  const pick = (code: (typeof REPORT_REASONS)[number]) => {
    if (sending.current) return;
    sending.current = true;
    setState("sending"); // the choices are gone before the answer comes back: no second tap, no thanks yet
    void report(code).then((ok) => {
      sending.current = false;
      setState(ok ? "sent" : "failed");
    });
  };
  const t = (key: string) => copy(say(key));
  if (state === "sending") return null;
  if (state === "sent") return <p className="m-0 text-[0.75rem] text-muted" role="status" data-testid="report-thanks">{t("ui.answer.report.thanks")}</p>;
  if (state === "idle" || state === "failed")
    return (
      <div className="flex flex-wrap items-center gap-2" data-testid="report-mistake">
        {state === "failed" ? <p className="m-0 text-[0.75rem] text-muted" role="status">{t("ui.answer.report.fail")}</p> : null}
        <button type="button" className="text-[0.75rem] text-muted underline" onClick={() => setState("choosing")}>
          {t("ui.answer.report")}
        </button>
      </div>
    );
  return (
    <div className="flex flex-col gap-2" role="group" aria-label={t("ui.answer.report")} data-testid="report-choices">
      <p className="m-0 text-[0.75rem] text-muted">{t("ui.answer.report.ask")}</p>
      <div className="flex flex-wrap gap-2">
        {REPORT_REASONS.map((code) => (
          <button key={code} type="button" className="rounded-full border border-line px-3 py-1 text-[0.75rem]" onClick={() => pick(code)}>
            {t(`ui.answer.report.${code}`)}
          </button>
        ))}
        <button type="button" className="text-[0.75rem] text-muted underline" onClick={() => setState("idle")}>
          {t("ui.answer.report.cancel")}
        </button>
      </div>
    </div>
  );
}
