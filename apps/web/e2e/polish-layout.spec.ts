import { expect, test, type Page } from "@playwright/test";

/**
 * UI polish step 3: layout checks that a unit test cannot make (real widths, real fonts).
 * Run against a dev server (API on preview data): npx playwright test -c playwright.polish.config.ts
 */
const WIDTHS = [320, 390, 768, 1440] as const;

async function settle(page: Page) {
  await page.evaluate(() => document.fonts.ready);
  await page.waitForTimeout(500);
}

async function noSidewaysScroll(page: Page) {
  const m = await page.evaluate(() => ({ sw: document.documentElement.scrollWidth, cw: document.documentElement.clientWidth }));
  expect(m.sw, `scrollWidth ${m.sw} > clientWidth ${m.cw}`).toBeLessThanOrEqual(m.cw);
}

/** Visible controls whose hit area is under 44 px in either direction. */
async function smallTargets(page: Page, scope = "body") {
  return page.evaluate((root) => {
    const vis = (e: Element) => {
      const r = e.getBoundingClientRect();
      const s = getComputedStyle(e);
      return r.width > 0 && r.height > 0 && s.visibility !== "hidden" && s.display !== "none";
    };
    return [...document.querySelectorAll(`${root} a[href], ${root} button, ${root} [role=tab]`)]
      .filter(vis)
      .map((e) => {
        const r = e.getBoundingClientRect();
        return { t: ((e as HTMLElement).innerText || e.getAttribute("aria-label") || "").trim().slice(0, 24), w: Math.round(r.width), h: Math.round(r.height) };
      })
      .filter((x) => x.w < 44 || x.h < 44);
  }, scope);
}

for (const width of WIDTHS) {
  test(`landing at ${width}px: no sideways scroll, header, footer and research links are 44px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 800 });
    await page.goto("/");
    await settle(page);
    await noSidewaysScroll(page);
    const small = [...(await smallTargets(page, "header")), ...(await smallTargets(page, "footer")), ...(await smallTargets(page, "[data-testid=trust]"))];
    expect(small, JSON.stringify(small)).toEqual([]);
  });
}

// ---------------------------------------------------------------------------------------------------------------------
// Ask screen (signed out, on-device lesson): defects 3, 4, 6, 7 and the tap targets of the stage.
// ---------------------------------------------------------------------------------------------------------------------
const LENS = "A convex lens has focal length 10 cm. An object is placed 30 cm from it. Where does the image form?";

async function openLens(page: Page, width: number, height = 800) {
  await page.addInitScript(() => {
    localStorage.setItem("yt.comfort", JSON.stringify({ theme: "light" }));
    localStorage.setItem("yt_jarvis_neural", "0");
  });
  await page.setViewportSize({ width, height });
  await page.goto("/ask");
  await settle(page);
  const box = page.getByLabel("Type your problem");
  await box.fill(LENS);
  await box.press("Enter");
  await page.getByRole("button", { name: "Yes, that is right" }).click({ timeout: 30_000 });
  await page.getByTestId("jv-figure").waitFor({ timeout: 30_000 });
  await page.waitForTimeout(1500);
}

type Box = { x0: number; y0: number; x1: number; y1: number };
const hit = (a: Box, b: Box) => a.x0 < b.x1 && a.x1 > b.x0 && a.y0 < b.y1 && a.y1 > b.y0;

for (const width of WIDTHS) {
  test(`lens picture at ${width}px: labels and zones clear of the lens, labels not cut`, async ({ page }) => {
    await openLens(page, width, width >= 1000 ? 900 : 800);
    const r = await page.evaluate(() => {
      const svg = document.querySelector("[data-testid=jv-figure]")!;
      const box = (e: Element) => {
        const b = e.getBoundingClientRect();
        return { x0: b.left, y0: b.top, x1: b.right, y1: b.bottom };
      };
      const lens = box(svg.querySelector(".jv-s-lens")!);
      const texts = [...svg.querySelectorAll("text")].map((t) => ({ t: t.textContent, b: box(t) }));
      const zones = [...svg.querySelectorAll(".jv-zone")].map((z) => ({ id: z.getAttribute("data-zone"), r: box(z.querySelector("rect")!), tx: box(z.querySelector("text")!) }));
      return { lens, texts, zones };
    });
    for (const t of r.texts) expect(hit(t.b, r.lens), `label "${t.t}" overlaps the lens`).toBe(false);
    for (const z of r.zones) {
      expect(hit(z.r, r.lens), `zone ${z.id} overlaps the lens`).toBe(false);
      expect(z.tx.x0, `zone ${z.id} text starts left of its box`).toBeGreaterThanOrEqual(z.r.x0 - 0.5);
      expect(z.tx.x1, `zone ${z.id} text runs past its box`).toBeLessThanOrEqual(z.r.x1 + 0.5);
    }
  });

  test(`ask stage at ${width}px: full titles, no ellipsis, 44px controls`, async ({ page }) => {
    await openLens(page, width, width >= 1000 ? 900 : 800);
    for (const mode of [null, /board/i, /video/i]) {
      if (mode) await page.getByTestId("jv-modes").getByRole("button", { name: mode }).click();
      await page.waitForTimeout(700);
      const r = await page.evaluate(() => {
        const out: string[] = [];
        const bar = document.querySelector(".jv-board-bar") as HTMLElement | null;
        const cut = (e: Element) => (e as HTMLElement).scrollWidth > (e as HTMLElement).clientWidth + 1;
        if (bar) {
          const barBox = bar.getBoundingClientRect();
          for (const e of bar.querySelectorAll(".jv-board-name,.jv-modes button")) {
            if (cut(e)) out.push(`cut: ${e.textContent}`);
            const b = e.getBoundingClientRect();
            if (b.right > barBox.right + 1 || b.left < barBox.left - 1) out.push(`outside bar: ${e.textContent}`);
            const st = getComputedStyle(e);
            if (st.textOverflow === "ellipsis" && cut(e)) out.push(`ellipsis: ${e.textContent}`);
          }
        }
        return out;
      });
      expect(r, JSON.stringify(r)).toEqual([]);
      const small = await page.evaluate(() => {
        const vis = (e: Element) => {
          const r = e.getBoundingClientRect();
          const s = getComputedStyle(e);
          return r.width > 0 && r.height > 0 && s.visibility !== "hidden" && s.display !== "none";
        };
        return [...document.querySelectorAll(".jv button, .jv summary, .jv a[href], .jv input[type=range]")]
          .filter(vis)
          .map((e) => {
            const lab = e.closest("label");
            const r = (lab && e.tagName === "INPUT" ? lab : e).getBoundingClientRect();
            return { t: ((e as HTMLElement).innerText || e.getAttribute("aria-label") || e.className || "").toString().trim().slice(0, 30), w: Math.round(r.width), h: Math.round(r.height) };
          })
          .filter((x) => x.w < 44 || x.h < 44);
      });
      expect(small, JSON.stringify(small)).toEqual([]);
    }
  });
}

test("ask at 1440px: the thread is never clipped under the header, and the question is whole", async ({ page }) => {
  await openLens(page, 1440, 900);
  const r = await page.evaluate(() => {
    const th = document.querySelector("[data-testid=jv-thread]") as HTMLElement;
    const top = document.querySelector(".jv-top, .jv-track")!;
    const tb = th.getBoundingClientRect();
    const hb = document.querySelector(".jv-top")!.getBoundingClientRect();
    return { clipped: th.scrollHeight - th.clientHeight, threadTop: tb.top, headerBottom: hb.bottom, sr: !!top };
  });
  expect(r.threadTop).toBeGreaterThanOrEqual(r.headerBottom - 1);
  expect(r.clipped, "the thread has content scrolled out of sight under the header").toBeLessThanOrEqual(2);
});

test("ask: the lesson question shows whole straight away while the voice is on", async ({ page }) => {
  await openLens(page, 390);
  const lines = page.getByTestId("jv-line");
  // the last Brownie line is the question; none of it is hidden behind a word-by-word reveal
  const hiddenSpans = await lines.last().locator("[aria-hidden=true]").count();
  expect(hiddenSpans).toBe(0);
  await expect(lines.last()).toContainText("Where do you think the image");
});

// ---------------------------------------------------------------------------------------------------------------------
// Classic pages (top bar, links, practice): defects 8, 9 and the tap targets of the classic screens.
// ---------------------------------------------------------------------------------------------------------------------
async function loginMid(page: Page) {
  await page.goto("/login");
  await page.getByTestId("role-student").click();
  await page.getByLabel(/family code/i).fill("DEVMID");
  await page.getByLabel(/^pin$/i).fill("1234");
  await page.getByRole("button", { name: /^sign in$/i }).click();
  await page.waitForURL((u) => !/login/.test(u.pathname), { timeout: 60_000 });
  await page.waitForTimeout(1500);
}

async function classicChecks(page: Page, label: string) {
  await settle(page);
  await noSidewaysScroll(page);
  const r = await page.evaluate(() => {
    const bar = document.querySelector(".st-bar") as HTMLElement | null;
    if (!bar) return { rows: -1, small: [] as unknown[] };
    const tops = new Set([...bar.children].map((c) => Math.round(c.getBoundingClientRect().top)));
    const vis = (e: Element) => {
      const r = e.getBoundingClientRect();
      const s = getComputedStyle(e);
      return r.width > 0 && r.height > 0 && s.visibility !== "hidden" && s.display !== "none";
    };
    const small = [...document.querySelectorAll(".phone a[href], .phone button")]
      .filter(vis)
      .map((e) => {
        const b = e.getBoundingClientRect();
        return { t: ((e as HTMLElement).innerText || e.getAttribute("aria-label") || "").trim().slice(0, 28), w: Math.round(b.width), h: Math.round(b.height) };
      })
      .filter((x) => x.w < 44 || x.h < 44);
    return { rows: tops.size, small };
  });
  expect(r.rows, `${label}: the top bar wraps onto ${r.rows} rows`).toBe(1);
  expect(r.small, `${label}: ${JSON.stringify(r.small)}`).toEqual([]);
}

for (const width of WIDTHS) {
  test(`signed-out classic pages at ${width}px: one-row top bar, 44px links`, async ({ page }) => {
    await page.setViewportSize({ width, height: 800 });
    for (const path of ["/privacy", "/start", "/this-page-does-not-exist", "/settings/agreements"]) {
      await page.goto(path);
      await classicChecks(page, path);
    }
  });

  test(`signed-in classic pages at ${width}px: one-row top bar, 44px links, one primary on Practice`, async ({ page }) => {
    await page.setViewportSize({ width, height: 800 });
    await loginMid(page);
    for (const path of ["/subjects", "/chapters", "/today", "/join", "/offline"]) {
      await page.goto(path);
      await page.waitForTimeout(1500);
      await classicChecks(page, path);
    }
  });
}

test("practice has exactly one filled primary button and the quiet checkpoint button is readable", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 800 });
  await loginMid(page);
  await page.goto("/today");
  await page.waitForTimeout(2500);
  const r = await page.evaluate(() => {
    const lum = (c: string) => {
      const m = c.match(/[\d.]+/g)!.map(Number);
      const [r, g, b] = m.slice(0, 3).map((v) => {
        const s = v / 255;
        return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
      });
      return 0.2126 * r + 0.7152 * g + 0.0722 * b;
    };
    const ratio = (a: string, b: string) => {
      const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p);
      return (x + 0.05) / (y + 0.05);
    };
    const bg = getComputedStyle(document.body).backgroundColor;
    const filled: string[] = [];
    const quiet: Array<{ t: string; ratio: number; faded: boolean }> = [];
    for (const b of document.querySelectorAll(".phone main button, .phone button")) {
      const s = getComputedStyle(b);
      const t = (b as HTMLElement).innerText.trim();
      if (!t) continue;
      const accent = getComputedStyle(document.documentElement).getPropertyValue("--accent").trim();
      const solid = s.backgroundColor !== "rgba(0, 0, 0, 0)" && s.borderTopWidth === "0px" && !(b as HTMLElement).className.match(/secondary|ghost/);
      if (solid) filled.push(t);
      else quiet.push({ t, ratio: Math.round(ratio(s.color, s.backgroundColor === "rgba(0, 0, 0, 0)" ? bg : s.backgroundColor) * 100) / 100, faded: Number(s.opacity) < 1 });
      void accent;
    }
    return { filled, quiet };
  });
  expect(r.filled, `filled buttons: ${JSON.stringify(r.filled)}`).toHaveLength(1);
  for (const q of r.quiet) expect(q.ratio, `${q.t} contrast ${q.ratio}`).toBeGreaterThanOrEqual(4.5);
  for (const q of r.quiet) expect(q.faded, `${q.t} is faded with opacity`).toBe(false);
});

// ---------------------------------------------------------------------------------------------------------------------
// Focus rings (defect 11): every control reached by Tab shows a visible indicator.
// ---------------------------------------------------------------------------------------------------------------------
async function tabRings(page: Page, count: number) {
  const bad: string[] = [];
  for (let i = 0; i < count; i++) {
    await page.keyboard.press("Tab");
    const r = await page.evaluate(() => {
      const e = document.activeElement as HTMLElement | null;
      if (!e || e === document.body) return null;
      const s = getComputedStyle(e);
      const ring = (s.outlineStyle !== "none" && parseFloat(s.outlineWidth) > 0) || (!!e.closest(".jv-comp") && getComputedStyle(e.closest(".jv-comp")!).boxShadow !== "none");
      const b = e.getBoundingClientRect();
      return { ring, t: `${e.tagName.toLowerCase()}.${(e.className || "").toString().slice(0, 30)} ${(e.innerText || e.getAttribute("aria-label") || "").trim().slice(0, 24)}`, visible: b.width > 0 && b.height > 0 };
    });
    if (r && r.visible && !r.ring) bad.push(r.t);
  }
  return bad;
}

test("keyboard focus is visible on the landing, the Ask screen and the classic pages", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  for (const [path, n] of [["/", 14], ["/ask", 16], ["/privacy", 10], ["/start", 10]] as const) {
    await page.goto(path);
    await settle(page);
    const bad = await tabRings(page, n);
    expect(bad, `${path}: no focus indicator on ${JSON.stringify(bad)}`).toEqual([]);
  }
});
