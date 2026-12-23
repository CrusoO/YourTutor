import AxeBuilder from "@axe-core/playwright";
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
  test(`landing at ${width}px: no sideways scroll and every control is 44px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 800 });
    await page.goto("/");
    await settle(page);
    await noSidewaysScroll(page);
    const small = await smallTargets(page, "main");
    expect(small, JSON.stringify(small)).toEqual([]);
  });
}

// ---------------------------------------------------------------------------------------------------------------------
// Ask screen (signed out, on-device lesson): defects 3, 4, 6, 7 and the tap targets of the stage.
// ---------------------------------------------------------------------------------------------------------------------
const LENS = "A convex lens has focal length 10 cm. An object is placed 30 cm from it. Where does the image form?";

async function openLens(page: Page, width: number, height = 800, theme: "light" | "dark" = "light") {
  await page.addInitScript((t) => {
    localStorage.setItem("yt.comfort", JSON.stringify({ theme: t }));
    localStorage.setItem("yt_jarvis_neural", "0");
  }, theme);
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
      if (mode) await page.getByTestId("jv-modes").getByRole("tab", { name: mode }).click();
      await page.waitForTimeout(700);
      const r = await page.evaluate(() => {
        const out: string[] = [];
        const bar = document.querySelector(".jv-board-bar") as HTMLElement | null;
        const cut = (e: Element) => (e as HTMLElement).scrollWidth > (e as HTMLElement).clientWidth + 1;
        if (bar) {
          const barBox = bar.getBoundingClientRect();
          for (const e of bar.querySelectorAll(".jv-modes [role=tab]")) {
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

async function classicChecks(page: Page, label: string, width: number) {
  await settle(page);
  await noSidewaysScroll(page);
  const r = await page.evaluate(() => {
    const nav = document.querySelector("[data-testid=app-nav]") as HTMLElement | null;
    const vis = (e: Element) => {
      const r = e.getBoundingClientRect();
      const s = getComputedStyle(e);
      return r.width > 0 && r.height > 0 && s.visibility !== "hidden" && s.display !== "none";
    };
    const items = nav ? [...nav.querySelectorAll("ul > li")].map((li) => li.getBoundingClientRect()) : [];
    const small = [...document.querySelectorAll(".phone a[href], .phone button, [data-testid=app-nav] a, [data-testid=app-nav] button")]
      .filter(vis)
      .map((e) => {
        const b = e.getBoundingClientRect();
        return { t: ((e as HTMLElement).innerText || e.getAttribute("aria-label") || "").trim().slice(0, 28), w: Math.round(b.width), h: Math.round(b.height) };
      })
      .filter((x) => x.w < 44 || x.h < 44);
    return {
      navShown: !!nav && vis(nav),
      count: items.length,
      sameRow: new Set(items.map((b) => Math.round(b.top))).size === 1,
      sameColumn: new Set(items.map((b) => Math.round(b.left))).size === 1,
      small,
    };
  });
  expect(r.navShown, `${label}: the navigation is missing`).toBe(true);
  expect(r.count).toBe(4);
  // a bottom bar on a phone (one row), a side rail from 768 px (one column): never wrapped
  expect(width < 768 ? r.sameRow : r.sameColumn, `${label}: the navigation wraps`).toBe(true);
  expect(r.small, `${label}: ${JSON.stringify(r.small)}`).toEqual([]);
}

for (const width of WIDTHS) {
  test(`signed-out classic pages at ${width}px: one navigation that never wraps, 44px links`, async ({ page }) => {
    await page.setViewportSize({ width, height: 800 });
    for (const path of ["/privacy", "/this-page-does-not-exist", "/settings/agreements"]) {
      await page.goto(path);
      await classicChecks(page, path, width);
    }
  });

  test(`signed-in classic pages at ${width}px: one navigation that never wraps, 44px links`, async ({ page }) => {
    await page.setViewportSize({ width, height: 800 });
    await loginMid(page);
    for (const path of ["/subjects", "/chapters", "/today", "/join", "/offline"]) {
      await page.goto(path);
      await page.waitForTimeout(1500);
      await classicChecks(page, path, width);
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

// ---------------------------------------------------------------------------------------------------------------------
// UI polish step 5: the Ask screen as designed (rail, header with steps, Your way, panel tabs, notice slot, composer, phone nav).
// ---------------------------------------------------------------------------------------------------------------------
for (const width of WIDTHS) {
  test(`ask at ${width}px: no sideways scroll, equal whole tabs, one primary, steps in the header, question whole`, async ({ page }) => {
    await openLens(page, width, width >= 1000 ? 900 : 800);
    await noSidewaysScroll(page);
    const r = await page.evaluate(() => {
      const vis = (e: Element) => {
        const b = e.getBoundingClientRect();
        const st = getComputedStyle(e);
        return b.width > 0 && b.height > 0 && st.visibility !== "hidden" && st.display !== "none";
      };
      const box = (e: Element) => e.getBoundingClientRect();
      const tabs = [...document.querySelectorAll(".jv-modes [role=tab]")];
      const widths = tabs.map((t) => Math.round(box(t).width));
      const cut = tabs.filter((t) => (t as HTMLElement).scrollWidth > (t as HTMLElement).clientWidth + 1).map((t) => t.textContent);
      const primaries = [...document.querySelectorAll(".jv .jv-btn.pri")].filter((e) => vis(e) && !e.closest(".jv-notice") && !e.classList.contains("jv-send")).map((e) => (e as HTMLElement).innerText.trim());
      const track = document.querySelector(".jv-track");
      const top = document.querySelector(".jv-top")!;
      const thread = document.querySelector("[data-testid=jv-thread]") as HTMLElement;
      const lines = [...document.querySelectorAll("[data-testid=jv-line]")];
      const q = lines[lines.length - 1]!;
      const tr = thread.getBoundingClientRect();
      const qr = q.getBoundingClientRect();
      const notice = [...document.querySelectorAll(".jv-notice")].filter(vis);
      const composer = document.querySelector("[data-testid=jv-composer]")!.getBoundingClientRect();
      const quick = document.querySelector(".jv-quick")?.getBoundingClientRect();
      return {
        tablists: document.querySelectorAll("[role=tablist]").length,
        tabs: tabs.length,
        widths,
        heights: tabs.map((t) => Math.round(box(t).height)),
        cut,
        primaries,
        trackInHeader: !!track && top.contains(track),
        trackInThread: !!track && thread.contains(track),
        trackBottomAboveThread: track ? box(track).bottom <= tr.top + 1 : false,
        headerBottomAboveThread: box(top).bottom <= tr.top + 1 || window.innerWidth < 960,
        questionWhole: q.querySelectorAll("[aria-hidden=true]").length === 0 && qr.top >= tr.top - 1 && qr.bottom <= Math.max(tr.bottom, window.innerHeight) + 1,
        questionWide: (q as HTMLElement).scrollWidth <= (q as HTMLElement).clientWidth + 1,
        notices: notice.length,
        noticeAboveComposer: notice.every((n) => box(n).bottom <= composer.top + 1),
        noticeBelowChoices: !quick || notice.every((n) => box(n).top >= quick.bottom - 1),
        noticeInChoices: notice.some((n) => !!n.closest(".jv-quick")),
      };
    });
    expect(r.tablists).toBe(1);
    expect(r.tabs).toBe(3);
    expect(Math.max(...r.widths) - Math.min(...r.widths), `tab widths ${r.widths}`).toBeLessThanOrEqual(2);
    expect(Math.min(...r.heights), `tab heights ${r.heights}`).toBeGreaterThanOrEqual(44);
    expect(r.cut, `cut tabs ${r.cut}`).toEqual([]);
    expect(r.primaries.length, `primaries ${JSON.stringify(r.primaries)}`).toBeLessThanOrEqual(1);
    expect(r.trackInHeader && !r.trackInThread).toBe(true);
    expect(r.trackBottomAboveThread, "the steps overlap the thread").toBe(true);
    expect(r.headerBottomAboveThread, "the header overlaps the thread").toBe(true);
    expect(r.questionWhole, "the question is cut or half revealed").toBe(true);
    expect(r.questionWide).toBe(true);
    expect(r.notices).toBeLessThanOrEqual(1);
    expect(r.noticeAboveComposer && r.noticeBelowChoices && !r.noticeInChoices).toBe(true);
  });

  test(`ask at ${width}px: the right navigation shows (rail from 960, bottom nav below), with the current place marked`, async ({ page }) => {
    await openLens(page, width, width >= 1000 ? 900 : 800);
    const r = await page.evaluate(() => {
      const vis = (e: Element | null) => !!e && getComputedStyle(e).display !== "none" && e.getBoundingClientRect().width > 0;
      const rail = document.querySelector("[data-testid=jv-rail]");
      const nav = document.querySelector("[data-testid=jv-phonenav]");
      const items = nav ? [...nav.querySelectorAll("li > a, li > button")].map((e) => ({ w: Math.round(e.getBoundingClientRect().width), h: Math.round(e.getBoundingClientRect().height), t: (e as HTMLElement).innerText.trim() })) : [];
      const comp = document.querySelector("[data-testid=jv-composer]")!.getBoundingClientRect();
      const navBox = nav?.getBoundingClientRect();
      return {
        railShown: vis(rail),
        navShown: vis(nav),
        railCurrent: rail?.querySelector("[aria-current=page]")?.textContent?.trim() ?? null,
        navCurrent: nav?.querySelector("[aria-current=page]")?.textContent?.trim() ?? null,
        items,
        composerBottom: comp.bottom,
        navTop: navBox?.top ?? 99999,
      };
    });
    if (width >= 960) {
      expect(r.railShown).toBe(true);
      expect(r.navShown).toBe(false);
      expect(r.railCurrent).toBe("Ask");
    } else {
      expect(r.railShown).toBe(false);
      expect(r.navShown).toBe(true);
      expect(r.navCurrent).toBe("Ask");
      expect(r.items.map((i) => i.t)).toEqual(["Ask", "Learn", "Practice", "Progress"]);
      expect(Math.max(...r.items.map((i) => i.w)) - Math.min(...r.items.map((i) => i.w))).toBeLessThanOrEqual(2);
      expect(Math.min(...r.items.map((i) => i.h))).toBeGreaterThanOrEqual(44);
      expect(r.composerBottom, "the bottom nav covers the composer").toBeLessThanOrEqual(r.navTop + 1);
    }
  });
}

for (const width of WIDTHS) {
  test(`ask at ${width}px: a notice sits in the one slot, between the choices and the composer, never among the choices`, async ({ page }) => {
    await openLens(page, width, width >= 1000 ? 900 : 800);
    await page.getByTestId("jv-mic").click(); // the first press asks for the microphone: a consent notice
    const notice = page.getByTestId("jv-mic-notice");
    await expect(notice).toBeVisible();
    await expect(page.locator(".jv-notice")).toHaveCount(1);
    const r = await page.evaluate(() => {
      const n = document.querySelector("[data-testid=jv-mic-notice]")!.getBoundingClientRect();
      const c = document.querySelector("[data-testid=jv-composer]")!.getBoundingClientRect();
      const quickEl = document.querySelector(".jv-quick");
      const nEl = document.querySelector("[data-testid=jv-mic-notice]")!;
      const cEl = document.querySelector("[data-testid=jv-composer]")!;
      // in reading order the notice comes after the choices and before the composer (the dock is sticky on a phone, so its box can float over them)
      const after = (a: Element, b: Element) => !!(a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING);
      const btns = [...document.querySelectorAll("[data-testid=jv-mic-notice] button")].map((b) => ({ w: b.getBoundingClientRect().width, h: b.getBoundingClientRect().height }));
      return { above: n.bottom <= c.top + 1, below: !quickEl || (after(quickEl, nEl) && after(nEl, cEl)), inChoices: !!document.querySelector(".jv-quick .jv-notice"), btns, scroll: document.documentElement.scrollWidth - document.documentElement.clientWidth };
    });
    expect(r.above, "the notice is not above the composer").toBe(true);
    expect(r.below, "the notice is not below the choices").toBe(true);
    expect(r.inChoices).toBe(false);
    expect(r.scroll).toBeLessThanOrEqual(0);
    for (const b of r.btns) expect(b.h).toBeGreaterThanOrEqual(44);
  });
}

test("ask: the screen-reader names are in place (tablist and tabs, steps list, composer label, current place)", async ({ page }) => {
  await openLens(page, 1440, 900);
  await expect(page.getByRole("tablist", { name: "What to show" })).toBeVisible();
  await expect(page.getByRole("tab", { name: "Picture" })).toHaveAttribute("aria-selected", "true");
  await expect(page.getByRole("tabpanel")).toBeVisible();
  await expect(page.getByRole("list", { name: "Lesson progress" })).toBeVisible();
  await expect(page.getByRole("heading", { level: 1, name: "Ask Brownie" })).toBeVisible();
  await expect(page.getByLabel("Type your problem")).toBeVisible();
  await expect(page.getByRole("group", { name: "Your way" })).toBeVisible();
  await expect(page.getByTestId("jv-rail").locator("[aria-current=page]")).toHaveText(/Ask/);
});

test("ask at 1440px: keyboard order is rail, header, panel tabs, thread actions, composer", async ({ page }) => {
  await openLens(page, 1440, 900);
  await page.getByTestId("jv-rail").getByRole("link").first().focus(); // start at the top of the page: the first rail link
  const seen: string[] = ["rail"];
  for (let i = 0; i < 30; i++) {
    await page.keyboard.press("Tab");
    const where = await page.evaluate(() => {
      const e = document.activeElement as HTMLElement | null;
      if (!e || e === document.body) return "";
      if (e.closest("[data-testid=jv-rail]")) return "rail";
      if (e.closest("[data-testid=jv-top]")) return "header";
      if (e.closest("[role=tablist]")) return "tabs";
      if (e.closest(".jv-vis")) return "panel";
      if (e.closest("[data-testid=jv-composer]")) return "composer";
      if (e.closest(".jv-chat")) return "thread";
      return "other";
    });
    if (where && seen[seen.length - 1] !== where) seen.push(where);
  }
  const order = ["rail", "header", "tabs", "panel", "thread", "composer"];
  const filtered = seen.filter((w) => order.includes(w));
  const firstAt = (w: string) => filtered.indexOf(w);
  for (let i = 1; i < order.length; i++) {
    if (firstAt(order[i]!) >= 0 && firstAt(order[i - 1]!) >= 0) expect(firstAt(order[i]!), `${order[i]} should come after ${order[i - 1]} in ${JSON.stringify(seen)}`).toBeGreaterThan(firstAt(order[i - 1]!));
  }
  for (const w of ["rail", "header", "tabs", "thread", "composer"]) expect(seen, `Tab never reached the ${w}: ${JSON.stringify(seen)}`).toContain(w);
});

test("the theme menu in the rail offers Light, Dark and Match my device, and the choice sticks after a reload", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/ask");
  await settle(page);
  await page.getByRole("button", { name: "Theme" }).click();
  await expect(page.getByRole("menuitemradio")).toHaveText([/Light/, /Dark/, /Match my device/]);
  await page.getByRole("menuitemradio", { name: "Dark" }).click();
  await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
  await page.reload();
  await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
});

for (const state of ["empty", "loading", "playing"] as const) {
  for (const width of WIDTHS) {
    test(`video fixture ${state} at ${width}px: a 16:9 frame that fits`, async ({ page }) => {
      await page.setViewportSize({ width, height: 800 });
      await page.goto(`/dev/video?state=${state}`);
      await settle(page);
      await noSidewaysScroll(page);
      const f = await page.evaluate(() => {
        const b = document.querySelector(".jv-video-frame")!.getBoundingClientRect();
        const parent = document.querySelector(".jv-video")!.getBoundingClientRect();
        return { ratio: b.width / b.height, w: b.width, pw: parent.width, iframe: document.querySelector(".jv-video-frame iframe")?.getAttribute("sandbox") ?? null };
      });
      expect(f.ratio).toBeGreaterThan(1.75);
      expect(f.ratio).toBeLessThan(1.8);
      expect(f.w).toBeLessThanOrEqual(f.pw + 1);
      if (state === "playing") expect(f.iframe).toBe("allow-scripts allow-same-origin");
    });
  }
}

// ---------------------------------------------------------------------------------------------------------------------
// UI polish step 6a: the landing page as designed (light by default, theme switch, one language menu, no sideways scroll).
// ---------------------------------------------------------------------------------------------------------------------
async function axeViolations(page: Page) {
  await page.addScriptTag({ path: require.resolve("axe-core") });
  return page.evaluate(async () => {
    const r = await (window as unknown as { axe: { run: (c: Document, o: object) => Promise<{ violations: Array<{ id: string; nodes: Array<{ target: string[] }> }> }> } }).axe.run(document, { runOnly: ["wcag2a", "wcag2aa", "best-practice"] });
    return r.violations.map((v) => v.id + ": " + v.nodes.slice(0, 3).map((n) => n.target.join(" ")).join(" | "));
  });
}

for (const theme of ["default", "light", "dark", "auto"] as const) {
  for (const width of [390, 1440]) {
    test(`landing axe at ${width}px, theme ${theme}: no violations`, async ({ page }) => {
      await page.addInitScript((t) => {
        if (t !== "default") localStorage.setItem("yt.comfort", JSON.stringify({ theme: t }));
      }, theme);
      await page.setViewportSize({ width, height: 800 });
      await page.goto("/");
      await settle(page);
      await expect(page.locator("html")).toHaveAttribute("data-theme", theme === "default" ? "light" : theme);
      expect(await axeViolations(page)).toEqual([]);
    });
  }
}

test("landing: no theme choice means light; a saved text size is not a theme choice", async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem("yt.comfort", JSON.stringify({ text: "l" })));
  await page.goto("/");
  await expect(page.locator("html")).toHaveAttribute("data-theme", "light");
  await page.getByTestId("landing-theme-toggle").click();
  await page.keyboard.press("Escape");
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem("yt.comfort") ?? "{}").theme)).toBeUndefined();
});

test("landing: the theme switch offers Light, Dark and Match my device and the choice sticks after a reload", async ({ page }) => {
  await page.goto("/");
  await page.getByTestId("landing-theme-toggle").click();
  await expect(page.getByRole("menuitemradio")).toHaveText(["Light✓", "Dark", "Match my device"]);
  await page.getByRole("menuitemradio", { name: "Dark" }).click();
  await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
  await expect(page.getByTestId("brownie-landing")).toHaveCSS("background-color", "rgb(7, 11, 22)");
  await page.reload();
  await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
  await page.getByTestId("landing-theme-toggle").click();
  await page.getByRole("menuitemradio", { name: "Match my device" }).click();
  await expect(page.locator("html")).toHaveAttribute("data-theme", "auto");
  await page.reload();
  await expect(page.locator("html")).toHaveAttribute("data-theme", "auto");
  await page.getByTestId("landing-theme-toggle").click();
  await page.getByRole("menuitemradio", { name: "Light" }).click();
  await page.reload();
  await expect(page.locator("html")).toHaveAttribute("data-theme", "light");
});

test("landing: keyboard order is brand, links, theme, language, sign in, Ask Brownie, then the page", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/");
  await settle(page);
  const order: string[] = [];
  for (let i = 0; i < 9; i++) {
    await page.keyboard.press("Tab");
    order.push(await page.evaluate(() => {
      const e = document.activeElement as HTMLElement;
      return (e.getAttribute("aria-label") || e.innerText || "").trim().replace(/\s+/g, " ").slice(0, 24);
    }));
  }
  expect(order).toEqual(["Brownie home", "Your way", "The voice", "How it adapts", "Theme: Light. Change to ", "Language: English", "Sign in", "Ask Brownie", "Try one question"]);
});

test("landing: the language menu shows Hindi as coming and the frame tabs follow the arrow keys", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: "Language: English" }).click();
  await expect(page.getByTestId("landing-language-hi")).toBeDisabled();
  await page.keyboard.press("Escape");
  await page.getByRole("tab", { name: "Video" }).focus();
  await page.keyboard.press("ArrowRight");
  await expect(page.getByRole("tab", { name: "Steps" })).toHaveAttribute("aria-selected", "true");
  await expect(page.getByRole("tabpanel")).toContainText("I = 0.2 A");
});

// ---------------------------------------------------------------------------------------------------------------------
// UI polish step 6b: the app screens (one navigation, quiet cards, serif titles, one filled button, axe in light and dark).
// ---------------------------------------------------------------------------------------------------------------------
const SIGNED_OUT = ["/start", "/start/child", "/join", "/privacy", "/terms", "/grievance", "/settings/agreements", "/staff/login", "/login", "/agreement", "/guardian", "/teacher", "/groups", "/approve", "/staff/review", "/this-page-does-not-exist"];
const SIGNED_IN = ["/subjects", "/chapters", "/today", "/join", "/offline"];

for (const theme of ["light", "dark"] as const) {
  test(`app screens, signed out, ${theme}: no axe violations at 390 and 1440`, async ({ page }) => {
    await page.addInitScript((t) => localStorage.setItem("yt.comfort", JSON.stringify({ theme: t })), theme);
    for (const width of [390, 1440]) {
      await page.setViewportSize({ width, height: 800 });
      for (const path of SIGNED_OUT) {
        await page.goto(path);
        await settle(page);
        expect(await axeViolations(page), `${path} at ${width} (${theme})`).toEqual([]);
      }
    }
  });

  test(`app screens, signed in, ${theme}: no axe violations at 390 and 1440`, async ({ page }) => {
    await page.addInitScript((t) => localStorage.setItem("yt.comfort", JSON.stringify({ theme: t })), theme);
    await loginMid(page);
    for (const width of [390, 1440]) {
      await page.setViewportSize({ width, height: 800 });
      for (const path of SIGNED_IN) {
        await page.goto(path);
        await page.waitForTimeout(1500);
        expect(await axeViolations(page), `${path} at ${width} (${theme})`).toEqual([]);
      }
    }
  });
}

test("navigation before sign-in: Learn, Practice and Progress are locked, Ask works", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 800 });
  await page.goto("/privacy");
  const nav = page.getByTestId("app-nav");
  await expect(nav.getByRole("link", { name: "Ask" })).toHaveAttribute("href", "/ask");
  for (const name of ["Learn", "Practice", "Progress"]) {
    await expect(nav.getByRole("button", { name })).toBeDisabled();
    await expect(nav.getByRole("button", { name })).toHaveAttribute("title", "Sign in to use this");
  }
});

test("navigation after sign-in marks the current place, on a phone and on a wide screen", async ({ page }) => {
  await loginMid(page);
  for (const width of [390, 1440]) {
    await page.setViewportSize({ width, height: 800 });
    for (const [path, name] of [["/subjects", "Learn"], ["/today", "Practice"], ["/chapters", "Progress"]] as const) {
      await page.goto(path);
      await expect(page.getByTestId("app-nav").locator("[aria-current=page]")).toHaveText(name);
    }
  }
});

test("Learn shows Maths and three Coming next subjects; Practice has exactly one filled button; titles are serif", async ({ page }) => {
  await loginMid(page);
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/subjects");
  await expect(page.getByTestId("subject-math")).toBeVisible();
  for (const id of ["physics", "chemistry", "biology"]) await expect(page.getByTestId(`subject-${id}`)).toContainText("Coming next");
  expect(await page.locator("h1").evaluate((e) => getComputedStyle(e).fontFamily)).toContain("Instrument Serif");
  await page.goto("/today");
  await page.waitForTimeout(1200);
  const filled = await page.evaluate(() => {
    const bg = (e: Element) => getComputedStyle(e).backgroundColor;
    const accent = getComputedStyle(document.documentElement).getPropertyValue("--c-accent").trim();
    const probe = document.createElement("span");
    probe.style.color = accent;
    document.body.appendChild(probe);
    const accentRgb = getComputedStyle(probe).color;
    probe.remove();
    return [...document.querySelectorAll(".phone button")].filter((b) => bg(b) === accentRgb).length;
  });
  expect(filled).toBe(1);
});

test("keyboard order on Practice: the rail first, then the page's actions in reading order", async ({ page }) => {
  await loginMid(page);
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/today");
  await page.waitForTimeout(1200);
  const order: string[] = [];
  for (let i = 0; i < 8; i++) {
    await page.keyboard.press("Tab");
    order.push(await page.evaluate(() => ((document.activeElement as HTMLElement).getAttribute("aria-label") || (document.activeElement as HTMLElement).innerText || "").trim().replace(/\s+/g, " ").slice(0, 30)));
  }
  expect(order.slice(0, 5)).toEqual(["Brownie, go to Ask", "Ask", "Learn", "Practice", "Progress"]);
  expect(order.slice(5)).toEqual(expect.arrayContaining([expect.stringMatching(/practice|continue|resume/i)]));
});

test("the setup flow has no navigation, so it stays distraction-free", async ({ page }) => {
  for (const width of [390, 1440]) {
    await page.setViewportSize({ width, height: 800 });
    for (const path of ["/start", "/start/child", "/staff/login"]) {
      await page.goto(path);
      await settle(page);
      await expect(page.getByTestId("app-nav"), path).toHaveCount(0);
    }
  }
});

// Step 7 walk: the pulsing "Tap anywhere to hear Brownie" hint faded to 35% opacity, which fails contrast at that frame.
for (const theme of ["light", "dark"] as const) {
  test(`ask intro hint stays readable at its faintest frame (${theme})`, async ({ page }) => {
    await page.addInitScript((t) => {
      localStorage.setItem("yt.comfort", JSON.stringify({ theme: t }));
      localStorage.setItem("yt_jarvis_neural", "0");
    }, theme);
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto("/ask");
    await settle(page);
    // the hint only shows when the browser blocks the first voice, so make sure one is on the page, styled by the app's own CSS
    await page.evaluate(() => {
      if (document.querySelector(".jv-introtap")) return;
      const span = document.createElement("span");
      span.className = "jv-introtap";
      span.textContent = "Tap anywhere to hear Brownie";
      (document.querySelector(".jv-top, .jv") as HTMLElement).appendChild(span);
    });
    // freeze every animation on its first frame (the faintest one) and measure there
    await page.evaluate(() => document.getAnimations().forEach((a) => { a.pause(); a.currentTime = 0; }));
    const result = await new AxeBuilder({ page }).include(".jv-introtap").withRules(["color-contrast"]).analyze();
    expect(result.violations.map((v) => v.id + ": " + v.nodes.map((n) => n.target.join(" ")).join(", "))).toEqual([]);
  });
}
