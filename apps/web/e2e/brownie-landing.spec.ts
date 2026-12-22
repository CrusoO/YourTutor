import { expect, test } from "@playwright/test";

test("the homepage presents the landing page with one way in", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/");

  await expect(page.getByTestId("brownie-landing")).toBeVisible();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("A tutor that learns you first.");
  await expect(page.getByRole("link", { name: "Sign in" })).toHaveAttribute("href", "/login");
  await expect(page.getByRole("link", { name: "Ask Brownie" })).toHaveAttribute("href", "/brownie-chat");
  await expect(page.getByRole("link", { name: "Try one question" }).first()).toHaveAttribute("href", "/brownie-chat");

  // Two columns on a wide screen: the words on the left, the frame on the right.
  const copy = await page.getByTestId("landing-hero-copy").boundingBox();
  const frame = await page.getByTestId("hero-frame").boundingBox();
  expect(copy).not.toBeNull();
  expect(frame).not.toBeNull();
  expect(frame!.x).toBeGreaterThan(copy!.x + copy!.width * 0.5);

  await expect(page.getByText("Sources")).toHaveCount(0);
  await expect(page.getByText("Drop your demo video")).toHaveCount(0);
});

test("the header shows the Brownie mark and follows the theme in light and dark mode", async ({ page }) => {
  await page.addInitScript(() => {
    window.localStorage.setItem("yt.comfort", JSON.stringify({ theme: "dark" }));
  });
  await page.goto("/");

  await expect(page.getByTestId("landing-brand")).toBeVisible();
  await expect(page.locator('link[rel="icon"]')).toHaveAttribute("href", /icon\.png/);
  await expect(page.getByTestId("brownie-landing")).toHaveCSS("background-color", "rgb(7, 11, 22)");

  await page.evaluate(() => {
    window.localStorage.setItem("yt.comfort", JSON.stringify({ theme: "light" }));
    document.documentElement.setAttribute("data-theme", "light");
  });

  await expect(page.getByTestId("landing-brand")).toBeVisible();
  await expect(page.getByTestId("brownie-landing")).toHaveCSS("background-color", "rgb(251, 252, 254)");
});

test("the landing shows Hindi as coming, never as a choice", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByTestId("voice-hindi")).toBeDisabled();
  await expect(page.getByTestId("voice-hindi")).toHaveText("हिन्दी · coming");
});

test("sign-in speaks Hindi and Nepali when asked, and goes back to English", async ({ page }) => {
  await page.goto("/login?lang=hi");
  await expect(page.getByRole("heading", { name: "Brownie में साइन इन करें" })).toBeVisible();
  await page.getByTestId("role-student").click();
  await expect(page.getByLabel("परिवार कोड")).toBeVisible();
  await page.getByTestId("back-to-roles").click();
  await page.getByRole("button", { name: "English" }).click();
  await expect(page.getByRole("heading", { name: "Sign in to Brownie" })).toBeVisible();
  await page.reload();
  await expect(page.getByRole("heading", { name: "Sign in to Brownie" })).toBeVisible();

  await page.goto("/login?lang=ne");
  await expect(page.getByRole("heading", { name: "Brownie मा साइन इन गर्नुहोस्" })).toBeVisible();
  await page.getByTestId("role-student").click();
  await expect(page.getByLabel("परिवार कोड")).toBeVisible();
});

test("the chat stays available at /brownie-chat and has a direct homepage link", async ({ page }) => {
  await page.goto("/brownie-chat", { waitUntil: "domcontentloaded" });
  await expect(page.getByTestId("app-shell")).toBeVisible();
  await expect(page.getByTestId("back-home")).toHaveAttribute("href", "/");
  await expect(page.getByTestId("back-home")).toHaveAccessibleName("Back to the Brownie homepage");
});

test("the landing fits a mobile viewport without horizontal overflow", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/");
  await expect(page.getByTestId("hero-frame")).toBeVisible();

  const dimensions = await page.evaluate(() => ({
    viewport: document.documentElement.clientWidth,
    document: document.documentElement.scrollWidth,
  }));
  expect(dimensions.document).toBeLessThanOrEqual(dimensions.viewport);
});
