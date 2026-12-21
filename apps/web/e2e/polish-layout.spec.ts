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
  test(`landing at ${width}px: no sideways scroll, header controls are 44px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 800 });
    await page.goto("/");
    await settle(page);
    await noSidewaysScroll(page);
    const small = await smallTargets(page, "header");
    expect(small, JSON.stringify(small)).toEqual([]);
  });
}
