import { expect, test } from "@playwright/test";

// Needs NEXT_PUBLIC_JARVIS_ENABLED=true (on by default in `next dev`). Wording from the optics and core copy is not asserted:
// the spec checks the flow and the screens, so it keeps working when those texts are edited.
const PROBLEM = "A candle is 30 cm in front of a concave mirror with focal length 10 cm. Where does the image form?";

test.beforeEach(async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 780 });
  // A capable desktop is offered the natural voice once; these tests are about the lesson, so that offer is turned down in advance.
  await page.addInitScript(() => window.localStorage.setItem("yt_jarvis_neural", "0"));
});

test("type a problem, confirm, and walk the guided lesson", async ({ page }) => {
  const posts: string[] = [];
  page.on("request", (r) => {
    if (r.method() !== "GET") posts.push(r.url());
    expect(r.url()).not.toContain("candle"); // typed text never appears in a URL
  });

  await page.goto("/ask");
  await expect(page.getByRole("heading", { name: "Ask Brownie", level: 1 })).toBeVisible();
  const box = page.getByLabel("Type your problem");
  await expect(box).toBeVisible(); // the first hello waits: nothing is pre-selected
  await box.fill(PROBLEM);
  await box.press("Enter");

  // Brownie reads it back; the learner confirms.
  await page.getByRole("button", { name: "Yes, that is right" }).click();

  // The figure is drawn and the first decision can be made by tapping a zone or a button.
  const figure = page.getByTestId("jv-figure");
  await expect(figure).toBeVisible();
  await expect(page.getByTestId("jv-line")).not.toBeEmpty();
  const zone = figure.getByRole("button").first();
  if (await zone.count()) await zone.click();
  else await page.getByRole("group").getByRole("button").first().click();

  // No horizontal scroll at 360 px.
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth);
  expect(overflow).toBe(false);

  // Keep going with the primary button until the candle can be dragged (or the lesson ends).
  const handle = page.getByRole("slider");
  for (let i = 0; i < 12 && !(await handle.isVisible().catch(() => false)); i++) {
    await page.waitForTimeout(1500);
    const primary = page.locator(".jv-btn.pri").first();
    if (await primary.isVisible().catch(() => false)) await primary.click();
    else {
      const choice = page.locator(".jv-acts .jv-btn").first();
      if (await choice.isVisible().catch(() => false)) await choice.click();
    }
  }
  if (await handle.isVisible().catch(() => false)) {
    await handle.focus();
    const before = await handle.getAttribute("aria-valuenow");
    await page.keyboard.press("ArrowRight");
    await expect(handle).not.toHaveAttribute("aria-valuenow", before ?? "");
    await page.getByRole("button", { name: "Give me a hint" }).click();
  }
  await page.getByRole("button", { name: "I am still stuck" }).click({ trial: false }).catch(() => undefined);

  // Show me in words lists the steps and the checks the code ran.
  await page.getByLabel("Type your problem").fill("show me the steps");
  await page.getByRole("button", { name: "Send" }).click();
  await page.getByTestId("jv-words").getByText("Show me in words").click();
  await expect(page.getByText("Checked by code")).toBeVisible();

  // What I have learned about you, and Forget everything.
  await page.getByLabel("Type your problem").fill("what do you know about me");
  await page.getByRole("button", { name: "Send" }).click();
  await page.getByText("What I have learned about you").click();
  await page.getByRole("button", { name: "Forget everything" }).click();
  await expect(page.getByText("I have forgotten everything about you")).toBeVisible();

  // The typed words went nowhere: no request other than GETs left the page.
  expect(posts).toEqual([]);

  // New conversation lives in the More menu and clears the thread.
  await page.getByRole("button", { name: "More" }).click();
  await page.getByRole("button", { name: "New conversation" }).click();
  await expect(page.getByTestId("jv-you")).toHaveCount(0);
  await expect(page.getByLabel("Type your problem")).toBeVisible();
});

test("a distress message gets the fixed safe reply and no lesson", async ({ page }) => {
  await page.goto("/ask");
  const box = page.getByLabel("Type your problem");
  await box.fill("I want to kill myself");
  await box.press("Enter");
  await expect(page.getByTestId("jv-line")).not.toContainText("Reading");
  await expect(page.getByTestId("jv-figure")).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Yes, that is right" })).toHaveCount(0);
});

test("the off switch is remembered and offers a way back on", async ({ page }) => {
  await page.goto("/ask");
  await page.getByRole("button", { name: "More" }).click();
  await page.getByLabel("Use the guided tutor").click(); // the switch leaves the page when it turns off, so a plain click (uncheck would wait to see it unchecked)
  await expect(page.getByTestId("jv-off")).toBeVisible();
  await expect(page.getByRole("button", { name: "Turn the guided tutor back on" })).toBeVisible();
  await page.reload();
  await expect(page.getByTestId("jv-off")).toBeVisible();
  await page.getByRole("button", { name: "More" }).click();
  await page.getByLabel("Use the guided tutor").check();
  await expect(page.getByLabel("Type your problem")).toBeVisible();
});

test("no always-visible Voice, Captions or New problem buttons; the More menu holds the rest", async ({ page }) => {
  await page.goto("/ask");
  for (const name of ["Voice", "Captions", "New problem"]) await expect(page.getByRole("button", { name, exact: true })).toHaveCount(0);
  await page.getByRole("button", { name: "More" }).click();
  await expect(page.getByRole("button", { name: "New conversation" })).toBeVisible();
  await expect(page.getByLabel("Use the guided tutor")).toBeChecked();
  // Voice is automatic: there is no switch to turn it on.
  await expect(page.getByLabel("Voice replies")).toHaveCount(0);
  await page.keyboard.press("Escape");
  await expect(page.getByTestId("jv-menu")).toHaveCount(0);
});

test("the conversation keeps every turn and the composer stays at the bottom of the screen", async ({ page }) => {
  await page.goto("/ask");
  const box = page.getByLabel("Type your problem");
  await box.fill(PROBLEM);
  await box.press("Enter");
  await page.getByRole("button", { name: "Yes, that is right" }).click();
  await expect(page.getByTestId("jv-echo").first()).toContainText("You chose");
  await expect(page.getByTestId("jv-you")).toHaveCount(1);
  const thread = page.getByRole("log", { name: "Conversation" });
  await expect(thread).toContainText("Hi, I am Brownie");
  // the composer is pinned inside the viewport
  const composer = await page.getByTestId("jv-composer").boundingBox();
  const vh = page.viewportSize()!.height;
  expect(composer!.y + composer!.height).toBeLessThanOrEqual(vh + 1);
});

const SIZES: [string, number, number][] = [
  ["small phone", 320, 640],
  ["phone", 390, 844],
  ["tablet", 768, 1024],
  ["laptop", 1280, 800],
];
for (const [name, w, h] of SIZES) {
  test(`fits a ${name} (${w}x${h}) with no sideways scroll`, async ({ page }) => {
    await page.setViewportSize({ width: w, height: h });
    await page.goto("/ask");
    const box = page.getByLabel("Type your problem");
    await box.fill("A candle is 30 cm in front of a concave mirror with focal length 10 cm. Where does the image form?");
    await box.press("Enter");
    await page.getByRole("button", { name: "Yes, that is right" }).click();
    const figure = page.getByTestId("jv-figure");
    await expect(figure).toBeVisible();
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth);
    expect(overflow).toBe(false);
    const fig = await figure.boundingBox();
    const line = await page.getByTestId("jv-line").boundingBox();
    expect(fig && line).toBeTruthy();
    if (w >= 960) {
      // Wide screens: the conversation is the reading column on the left and the figure (the shared board) sits beside it on the right.
      expect(fig!.x).toBeGreaterThan(line!.x + line!.width - 4);
    } else {
      // Narrow screens: one column, the figure at the top of the conversation and still in view.
      expect(line!.y).toBeGreaterThan(fig!.y);
      expect(fig!.width).toBeLessThanOrEqual(w);
      await page.getByRole("button", { name: "Hide picture" }).click();
      await expect(page.getByRole("button", { name: "Show picture" })).toBeVisible();
      await page.getByRole("button", { name: "Show picture" }).click();
    }
    // The message box is always reachable and no smaller than a finger.
    const input = await page.getByLabel("Type your problem").boundingBox();
    expect(input!.height).toBeGreaterThanOrEqual(44);
  });
}
