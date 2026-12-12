import { defineConfig } from "@playwright/test";

const webPort = process.env.PLAYWRIGHT_WEB_PORT || "3001";
// Two front ends side by side. The guided tutor is the only front door when its switch is on (the default), so the specs
// for the older home, chat and dashboards run against the same app with the switch off (the kill-switch configuration),
// on a second port with its own build folder so the two dev servers do not share a cache.
const legacyPort = process.env.PLAYWRIGHT_LEGACY_PORT || "3003";
const tutorSpecs = /jarvis\.spec\.ts$/;
const base = (port: string) => process.env.PLAYWRIGHT_BASE_URL || `http://127.0.0.1:${port}`;

export default defineConfig({
  testDir: "./e2e",
  // Screens go to test-results/screens/; keep artifacts apart so a new run does not wipe them.
  outputDir: "test-results/artifacts",
  timeout: 240_000,
  use: { viewport: { width: 360, height: 740 } },
  projects: [
    { name: "tutor", testMatch: tutorSpecs, use: { baseURL: base(webPort) } },
    { name: "legacy", testIgnore: tutorSpecs, use: { baseURL: base(legacyPort) } },
  ],
  webServer: process.env.PLAYWRIGHT_NO_WEB
    ? undefined
    : [
        server(webPort, "true"),
        server(legacyPort, "false", ".next-legacy"),
      ],
});

function server(port: string, tutor: "true" | "false", distDir?: string) {
  return {
    command: `npm run dev -- --port ${port}`,
    url: `http://127.0.0.1:${port}/api/health`,
    reuseExistingServer: process.env.PLAYWRIGHT_REUSE_SERVER === "true",
    timeout: 120_000,
    env: {
      ...process.env,
      ...(distDir ? { NEXT_DIST_DIR: distDir } : {}),
      NEXT_PUBLIC_JARVIS_ENABLED: tutor,
      NEXT_PUBLIC_API_URL: process.env.NEXT_PUBLIC_API_URL || "http://127.0.0.1:8000",
      NEXT_PUBLIC_DEV_TOOLS: process.env.NEXT_PUBLIC_DEV_TOOLS || "true",
      // Previews and tests show the draft Hindi strings; production shows Hindi only once locales/hi.json is reviewed.
      NEXT_PUBLIC_SHOW_DRAFT_LOCALES: process.env.NEXT_PUBLIC_SHOW_DRAFT_LOCALES || "true",
      NEXT_PUBLIC_IDLE_NUDGE_MS: process.env.NEXT_PUBLIC_IDLE_NUDGE_MS || "2500",
      NEXT_PUBLIC_HINT_DELAY_MS: process.env.NEXT_PUBLIC_HINT_DELAY_MS || "60000",
      // The existing specs walk the full setup (class, board, subject). Quick start has its own unit tests;
      // run these specs against it by setting NEXT_PUBLIC_QUICK_START_ENABLED=true.
      NEXT_PUBLIC_QUICK_START_ENABLED: process.env.NEXT_PUBLIC_QUICK_START_ENABLED || "false",
    },
  };
}
