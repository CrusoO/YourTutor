import type { NextConfig } from "next";

// Phone preview: hosts (no scheme or port) allowed to load dev resources, e.g. "192.168.1.20".
const allowedDevOrigins = (process.env.NEXT_ALLOWED_DEV_ORIGINS || "")
  .split(",")
  .map((host) => host.trim())
  .filter(Boolean);

// The /dev preview pages live in files named page.dev.tsx. They are routes only when NEXT_PUBLIC_DEV_TOOLS is on or
// the server is not a production build, so a production build without the flag does not contain them at all.
const devToolsOn = process.env.NEXT_PUBLIC_DEV_TOOLS === "true" || process.env.NODE_ENV !== "production";

const nextConfig: NextConfig = {
  // Lets a second dev server run beside the first without sharing (and corrupting) the .next cache: NEXT_DIST_DIR=.next-b npx next dev --port 3011
  ...(process.env.NEXT_DIST_DIR ? { distDir: process.env.NEXT_DIST_DIR } : {}),
  pageExtensions: devToolsOn ? ["tsx", "ts", "jsx", "js", "dev.tsx"] : ["tsx", "ts", "jsx", "js"],
  allowedDevOrigins,
  async headers() {
    return [
      {
        source: "/checkpoints/:path*",
        headers: [{ key: "Referrer-Policy", value: "no-referrer" }],
      },
      // The guided tutor's on-device voice runs a model in WebAssembly. Browsers give that several threads (much faster) only on a
      // "cross-origin isolated" page, so /ask asks for it. "credentialless" keeps ordinary cross-origin loads working.
      {
        source: "/ask/:path*",
        headers: [
          { key: "Cross-Origin-Opener-Policy", value: "same-origin" },
          { key: "Cross-Origin-Embedder-Policy", value: "credentialless" },
        ],
      },
      // A worker script must carry the same header as the page that starts it. It does nothing for ordinary files.
      {
        source: "/_next/static/:path*",
        headers: [{ key: "Cross-Origin-Embedder-Policy", value: "credentialless" }],
      },
      {
        source: "/ask",
        headers: [
          { key: "Cross-Origin-Opener-Policy", value: "same-origin" },
          { key: "Cross-Origin-Embedder-Policy", value: "credentialless" },
        ],
      },
    ];
  },
};

export default nextConfig;
