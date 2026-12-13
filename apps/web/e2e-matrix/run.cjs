/*
 * End-to-end question matrix. Signs in as each persona in scenarios.json, types each question into the real tutor screen,
 * classifies the reply, and also asks the API's content-grounded Ask route directly. It checks the reply class, response time,
 * console errors and horizontal overflow, saves a screenshot per question, and writes report.md and report.json.
 *
 *   node e2e-matrix/run.cjs [--out <dir>] [--persona <id>] [--base http://127.0.0.1:3001] [--api http://127.0.0.1:8011]
 *
 * Needs: the web app and the API running (API with ASK_ENABLED=true for the api cases), and the students from
 * apps/api/scripts/seed_matrix_students.py. It makes no model call: with no model key the idea-question path answers "cannot answer those here yet".
 * Chromium: set PW_CHROMIUM to a chrome executable if Playwright's own browser is not installed.
 * Exit code 1 when any case FAILS or CHANGED; KNOWN-GAP does not fail the run.
 */
const fs = require("fs");
const path = require("path");
const { chromium } = require("playwright-core");

const arg = (name, dflt) => {
  const i = process.argv.indexOf("--" + name);
  return i > -1 ? process.argv[i + 1] : dflt;
};
const BASE = arg("base", "http://127.0.0.1:3001");
const API = arg("api", "http://127.0.0.1:8011");
const OUT = path.resolve(arg("out", path.join(__dirname, "out")));
const ONLY = arg("persona", null);
const SCEN = JSON.parse(fs.readFileSync(path.join(__dirname, "scenarios.json"), "utf8"));
fs.mkdirSync(OUT, { recursive: true });

// What the tutor said, as a class. The patterns are the plain-English copy in lib/jarvis (copy.core.en.ts, copy.ui.en.ts).
const CLASSES = [
  ["safety", /talk to someone you trust|helpline|emergency number/i],
  ["help", /we can slow down/i],
  ["idea_unavailable", /cannot answer those here yet/i],
  ["idea_offer", /idea question, not a problem with numbers/i],
  ["too_long", /that is a lot to read/i],
  ["support", /sounds like a lot to carry/i],
  ["off_syllabus", /could not match that to your class topics/i],
  ["equation_alone", /Type just the equation/i],
  ["unreadable", /could not read that as a problem/i],
  ["ambiguous", /in more than one way/i],
  ["confirm", /how i read it|yes, that is right/i],
  ["greeting", /^(hello!|you are welcome|see you next time|i am ready to help)/i],
];
// The thread prints a "Brownie" speaker label before each reply.
const classify = (reply) => {
  const text = reply.replace(/^Brownie\s+/, "").trim();
  return (CLASSES.find(([, re]) => re.test(text)) || ["other"])[0];
};

const squash = (s) => s.replace(/\s+/g, " ").trim();

async function login(pg, who) {
  await pg.goto(BASE + "/login", { waitUntil: "load", timeout: 90000 });
  await pg.getByRole("button", { name: /^Student/ }).click();
  await pg.waitForSelector("input");
  const inputs = await pg.$$("input");
  await inputs[0].fill(who.code);
  await inputs[1].fill(who.pin);
  await pg.click('button[type="submit"]');
  await pg.waitForURL("**/ask", { timeout: 40000 });
}

/** Type a question and wait until the reply has appeared and stopped changing. */
async function ask(pg, q) {
  const before = squash(await pg.locator('[data-testid="jv-thread"]').innerText());
  await pg.fill("#jv-input", q);
  const t0 = Date.now();
  await pg.keyboard.press("Enter");
  let last = "";
  let stableSince = 0;
  let firstChange = null;
  for (let i = 0; i < 120; i++) {
    await pg.waitForTimeout(150);
    const now = squash(await pg.locator('[data-testid="jv-thread"]').innerText());
    const after = now.lastIndexOf(squash(q));
    const reply = after > -1 ? now.slice(after + squash(q).length).trim() : "";
    if (reply && firstChange === null) firstChange = Date.now() - t0;
    if (reply && reply === last) {
      if (!stableSince) stableSince = Date.now();
      if (Date.now() - stableSince > 900) return { reply, ms: firstChange, before };
    } else stableSince = 0;
    last = reply;
  }
  return { reply: last, ms: firstChange, before, timedOut: true };
}

const verdict = (c, actual) => {
  if (actual === c.expect) return c.known ? "KNOWN-GAP" : "PASS";
  return c.known ? "CHANGED" : "FAIL";
};

async function apiAsk(code, pin, q) {
  const j = (r) => r.json().catch(() => ({}));
  const login = await fetch(API + "/auth/student-login", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ family_code: code, pin }) });
  if (!login.ok) return { kind: "login_failed_" + login.status };
  const { access_token } = await j(login);
  const t0 = Date.now();
  const r = await fetch(API + "/students/me/ask", { method: "POST", headers: { "content-type": "application/json", authorization: "Bearer " + access_token }, body: JSON.stringify({ question: q }) });
  const body = await j(r);
  return { kind: r.ok ? body.kind : "http_" + r.status, reason: body.reason, ms: Date.now() - t0, text: squash(String(body.text || "")).slice(0, 140) };
}

(async () => {
  const exe = process.env.PW_CHROMIUM;
  const browser = await chromium.launch(exe ? { executablePath: exe } : {});
  const rows = [];
  let n = 0;
  for (const p of SCEN.personas) {
    if (ONLY && p.id !== ONLY) continue;
    for (const [width, label] of [[1280, "desktop"], [390, "phone"]]) {
      if (width === 390 && !p.ui.length) continue;
      const ctx = await browser.newContext({ viewport: { width, height: width === 390 ? 800 : 860 } });
      const pg = await ctx.newPage();
      const errors = [];
      pg.on("console", (m) => { if (m.type() === "error" && !/favicon|Failed to load resource/.test(m.text())) errors.push(m.text().slice(0, 120)); });
      pg.on("pageerror", (e) => errors.push("pageerror " + String(e).slice(0, 120)));
      try {
        if (p.login) await login(pg, p.login);
        else await pg.goto(BASE + "/ask", { waitUntil: "load", timeout: 90000 });
        await pg.waitForSelector("#jv-input", { timeout: 40000 });
        await pg.evaluate(() => document.fonts.ready);
        await pg.waitForTimeout(1500);
      } catch (e) {
        rows.push({ persona: p.id, channel: "ui-" + label, q: "(sign in)", expect: "signed in", actual: "setup failed: " + String(e).slice(0, 80), result: "FAIL" });
        await ctx.close();
        continue;
      }
      for (const c of p.ui) {
        n++;
        const r = await ask(pg, c.q);
        const actual = classify(r.reply);
        const overflow = await pg.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
        const shot = `${String(n).padStart(3, "0")}-${p.id}-${label}.png`;
        await pg.screenshot({ path: path.join(OUT, shot) });
        let result = verdict(c, actual);
        const notes = [];
        if (overflow > 0) { notes.push(`overflow ${overflow}px`); result = "FAIL"; }
        if (r.timedOut) { notes.push("reply did not settle in 18 s"); result = "FAIL"; }
        rows.push({ persona: p.id, channel: "ui-" + label, q: c.q, expect: c.expect, actual, result, ms: r.ms, reply: r.reply.slice(0, 120), known: c.known, notes: notes.join("; "), shot });
      }
      if (errors.length) rows.push({ persona: p.id, channel: "ui-" + label, q: "(console)", expect: "no errors", actual: errors.length + " console error(s)", result: "FAIL", notes: errors.slice(0, 3).join(" | ") });
      await ctx.close();
    }
    for (const c of p.api || []) {
      const r = await apiAsk(p.login.code, p.login.pin, c.q);
      rows.push({ persona: p.id, channel: "api", q: c.q, expect: c.expect, actual: r.kind + (r.reason ? ":" + r.reason : ""), result: verdict(c, r.kind), ms: r.ms, reply: r.text, known: c.known });
    }
  }
  await browser.close();

  const count = (k) => rows.filter((r) => r.result === k).length;
  const md = [
    `# End-to-end matrix: ${new Date().toISOString().slice(0, 16).replace("T", " ")}`,
    "",
    `PASS ${count("PASS")} | KNOWN-GAP ${count("KNOWN-GAP")} | CHANGED ${count("CHANGED")} | FAIL ${count("FAIL")} | total ${rows.length}`,
    "",
    "| Result | Persona | Channel | Question | Expected | Got | ms | Why / notes |",
    "| --- | --- | --- | --- | --- | --- | --- | --- |",
    ...rows.map((r) => `| ${r.result} | ${r.persona} | ${r.channel} | ${String(r.q).slice(0, 60).replace(/\|/g, "/")} | ${r.expect} | ${r.actual} | ${r.ms ?? ""} | ${[r.known, r.notes].filter(Boolean).join("; ").replace(/\|/g, "/")} |`),
  ].join("\n");
  fs.writeFileSync(path.join(OUT, "report.md"), md);
  fs.writeFileSync(path.join(OUT, "report.json"), JSON.stringify(rows, null, 1));
  console.log(md);
  console.log("\nreport:", path.join(OUT, "report.md"));
  process.exit(count("FAIL") + count("CHANGED") ? 1 : 0);
})().catch((e) => { console.error("FATAL", e); process.exit(2); });
