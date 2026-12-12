/*
 * One command for the whole matrix: start the preview API (Ask on, no model key) and the web app, seed the matrix students,
 * run run.cjs, and stop what it started. Local development only: it uses the preview database and refuses anything else.
 *
 *   node e2e-matrix/launch.cjs [--out <dir>] [--persona <id>]
 *
 * Environment overrides: POSTGRES_HOST, POSTGRES_USER, POSTGRES_PASSWORD, POSTGRES_DB (must end _preview or _test),
 * PW_CHROMIUM (chrome executable), API_PORT (8011), WEB_PORT (3001), PYTHON (python).
 * If a port already answers, that server is reused and left running.
 */
const { spawn, spawnSync } = require("child_process");
const path = require("path");

const WEB = path.resolve(__dirname, "..");
const API = path.resolve(WEB, "..", "api");
const API_PORT = process.env.API_PORT || "8011";
const WEB_PORT = process.env.WEB_PORT || "3001";
const PYTHON = process.env.PYTHON || "python";
const DB = process.env.POSTGRES_DB || "yourtutor_preview";
if (!/_(preview|test)$/.test(DB)) {
  console.error(`refusing to run against database ${DB}: only *_preview or *_test`);
  process.exit(2);
}
const apiEnv = {
  ...process.env,
  PYTHONUTF8: "1",
  PYTHONPATH: ".",
  POSTGRES_HOST: process.env.POSTGRES_HOST || "127.0.0.1",
  POSTGRES_USER: process.env.POSTGRES_USER || "tutor",
  POSTGRES_PASSWORD: process.env.POSTGRES_PASSWORD || "tutor",
  POSTGRES_DB: DB,
  ALLOW_DRAFT_CONTENT: "true",
  DEV_TOOLS: "true",
  APP_ENV: "development",
  ASK_ENABLED: "true",
  ANTHROPIC_API_KEY: "",
};
const started = [];

const up = async (url) => {
  try {
    const r = await fetch(url, { signal: AbortSignal.timeout(3000) });
    return r.status < 500;
  } catch {
    return false;
  }
};
const waitFor = async (url, what, seconds) => {
  for (let i = 0; i < seconds; i++) {
    if (await up(url)) return;
    await new Promise((r) => setTimeout(r, 1000));
  }
  throw new Error(`${what} did not come up within ${seconds}s`);
};
const stopAll = () => {
  for (const p of started) {
    if (process.platform === "win32") spawnSync("taskkill", ["/F", "/T", "/PID", String(p.pid)], { stdio: "ignore" });
    else try { process.kill(-p.pid); } catch { /* already gone */ }
  }
};

(async () => {
  const apiUrl = `http://127.0.0.1:${API_PORT}`;
  const webUrl = `http://127.0.0.1:${WEB_PORT}`;
  const seed = spawnSync(PYTHON, ["scripts/seed_matrix_students.py"], { cwd: API, env: apiEnv, stdio: "inherit" });
  if (seed.status !== 0) throw new Error("seeding failed (is the preview database up and content loaded?)");

  if (!(await up(apiUrl + "/health"))) {
    started.push(spawn(PYTHON, ["-m", "uvicorn", "app.main:app", "--port", API_PORT], { cwd: API, env: apiEnv, stdio: "ignore", shell: false }));
    await waitFor(apiUrl + "/health", "the API", 60);
  } else console.log("reusing the API on", API_PORT, "(it must have ASK_ENABLED=true)");

  if (!(await up(webUrl + "/login"))) {
    const npm = process.platform === "win32" ? "npm.cmd" : "npm";
    started.push(spawn(npm, ["run", "dev", "--", "--port", WEB_PORT], { cwd: WEB, env: { ...process.env, NEXT_PUBLIC_API_URL: apiUrl }, stdio: "ignore", shell: process.platform === "win32" }));
    await waitFor(webUrl + "/login", "the web app", 120);
  } else console.log("reusing the web app on", WEB_PORT);

  const args = ["e2e-matrix/run.cjs", "--base", webUrl, "--api", apiUrl, ...process.argv.slice(2)];
  const run = spawnSync(process.execPath, args, { cwd: WEB, stdio: "inherit" });
  stopAll();
  process.exit(run.status ?? 1);
})().catch((e) => {
  console.error("launch failed:", e.message);
  stopAll();
  process.exit(2);
});

process.on("SIGINT", () => {
  stopAll();
  process.exit(130);
});
