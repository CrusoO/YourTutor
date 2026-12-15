import { fileURLToPath } from "node:url";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vitest/config";

export default defineConfig({
  plugins: [react()],
  resolve: {
    alias: {
      "@": fileURLToPath(new URL(".", import.meta.url)),
    },
  },
  test: {
    environment: "jsdom",
    setupFiles: ["./tests/setup.ts"],
    include: ["tests/**/*.test.{ts,tsx}"],
    // Component tests that render a whole screen take a few seconds when the suite runs in parallel on a
    // busy machine; the 5 s default turned that into failures that passed when run alone.
    testTimeout: 20_000,
    // The 3D tests build dozens of meshes and the screen tests wait on timers. With every core busy the screen tests miss their waits and
    // fail though they pass alone, so the number of files run at once is capped (vitest 2: the forks pool).
    // The CI runner has two cores: run two files at once there, and retry a screen test that missed a wait on a starved core.
    retry: process.env.CI ? 2 : 0,
    poolOptions: {
      forks: { maxForks: process.env.CI ? 2 : 3, minForks: 1 },
      threads: { maxThreads: process.env.CI ? 2 : 3, minThreads: 1 },
    },
  },
});
