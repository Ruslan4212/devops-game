const { test, expect } = require("@playwright/test");

async function openNext(page, route, viewport) {
  await page.setViewportSize(viewport);
  await page.goto(`/next/#/${route}`, { waitUntil: "domcontentloaded" });
  await page.waitForTimeout(350);
  const closeModal = page.locator("#modClose");
  if (await closeModal.count() && await closeModal.isVisible()) await closeModal.click();
}

async function layoutMetrics(page) {
  return page.evaluate(() => ({
    viewport: document.documentElement.clientWidth,
    scrollWidth: document.documentElement.scrollWidth,
    bodyWidth: document.body.scrollWidth,
  }));
}

test.describe("/next responsive and accessible layout", () => {
  test("mobile navigation is keyboard-safe and closes after selection", async ({ page }) => {
    await openNext(page, "today", { width: 375, height: 812 });

    await expect(page.locator("#railToggle")).toHaveAttribute("aria-expanded", "false");
    await expect(page.locator(".side a").first()).toBeHidden();

    await page.locator("#railToggle").click();
    await expect(page.locator("#railToggle")).toHaveAttribute("aria-expanded", "true");
    await expect(page.locator(".side a").first()).toBeVisible();
    expect(await page.locator(".side a").first().evaluate((el) => el.getBoundingClientRect().height)).toBeGreaterThanOrEqual(44);

    await page.locator('.side a[data-r="lessons"]').click();
    await expect(page.locator("#railToggle")).toHaveAttribute("aria-expanded", "false");
    await expect(page.locator("body")).not.toHaveClass(/rail-open/);

    const metrics = await layoutMetrics(page);
    expect(metrics.scrollWidth).toBeLessThanOrEqual(metrics.viewport);
  });

  test("lessons keep controls reachable on a narrow screen", async ({ page }) => {
    await openNext(page, "lessons", { width: 375, height: 812 });

    await expect(page.locator("#pageView")).toBeVisible();
    const controls = page.locator("#pageView .act-toggle, #pageView .ms");
    await expect(controls.first()).toBeVisible();
    expect(await controls.first().evaluate((el) => el.getBoundingClientRect().height)).toBeGreaterThanOrEqual(44);
    const metrics = await layoutMetrics(page);
    expect(metrics.scrollWidth).toBeLessThanOrEqual(metrics.viewport);
  });

  test("terminal input and output fit mobile and desktop widths", async ({ page }) => {
    for (const viewport of [{ width: 375, height: 812 }, { width: 1440, height: 900 }]) {
      await openNext(page, "terminal", viewport);
      await expect(page.locator("#termPanel")).toBeVisible();
      await expect(page.locator("#cmd")).toBeVisible();
      expect(await page.locator("#cmd").evaluate((el) => el.getBoundingClientRect().height)).toBeGreaterThanOrEqual(36);
      const metrics = await layoutMetrics(page);
      expect(metrics.scrollWidth).toBeLessThanOrEqual(metrics.viewport);
    }
  });

  test("projects route stays inside the viewport at both breakpoints", async ({ page }) => {
    for (const viewport of [{ width: 375, height: 812 }, { width: 1440, height: 900 }]) {
      await openNext(page, "projects", viewport);
      await expect(page.locator("#pageView")).toBeVisible();
      await expect(page.locator(".toa-projects")).toBeVisible();
      const metrics = await layoutMetrics(page);
      expect(metrics.scrollWidth).toBeLessThanOrEqual(metrics.viewport);
      const grid = page.locator(".toa-project-grid");
      expect(await grid.count()).toBe(1);
      expect(await grid.boundingBox()).not.toBeNull();
      const buttons = grid.locator("button");
      expect(await buttons.count()).toBeGreaterThan(0);
      expect(await buttons.first().evaluate((el) => el.getBoundingClientRect().height)).toBeGreaterThanOrEqual(44);
    }
  });
});
