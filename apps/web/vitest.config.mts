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
    poolOptions: { forks: { maxForks: 3, minForks: 1 }, threads: { maxThreads: 3, minThreads: 1 } },
  },
});
