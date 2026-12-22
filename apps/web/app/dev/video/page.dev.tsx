"use client";

import { notFound, useSearchParams } from "next/navigation";
import { Suspense } from "react";
import VideoStage from "@/components/jarvis/VideoStage";
import { JARVIS_CSS } from "@/lib/jarvis/ui/css";
import { devToolsEnabled } from "@/lib/dev";

/**
 * Dev only: the three states of the Ask panel's Video tab on their own, for screenshots and layout checks.
 * /dev/video?state=empty | loading | playing. "playing" uses a small inline page in the sandboxed frame; no real video is wired into /ask.
 */
const DEMO = "data:text/html;charset=utf-8," + encodeURIComponent('<body style="margin:0;display:grid;place-items:center;height:100vh;font:600 20px system-ui;background:#0e1320;color:#eef2fb">Playing state fixture</body>');

function Fixture() {
  const state = useSearchParams().get("state") ?? "empty";
  return (
    <main className="jv" style={{ padding: 16, maxWidth: 640, margin: "0 auto" }}>
      <style>{JARVIS_CSS}</style>
      <div className="jv-vis" style={{ position: "static", margin: 0 }}>
        <div className="jv-board">
          <VideoStage src={null} loading={state === "loading"} embed={state === "playing" ? { src: DEMO, title: "Fixture video" } : null} />
        </div>
      </div>
    </main>
  );
}

export default function VideoFixturePage() {
  if (!devToolsEnabled()) notFound();
  return (
    <Suspense fallback={null}>
      <Fixture />
    </Suspense>
  );
}
