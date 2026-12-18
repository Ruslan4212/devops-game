const { test, expect } = require("@playwright/test");

async function closeIntroModal(page) {
  const close = page.locator("#modClose");
  if (await close.isVisible()) await close.click();
}

test("выход из проекта возвращает в свободный терминал и позволяет вернуться", async ({ page }) => {
  await page.goto("/next/#/projects");
  await closeIntroModal(page);
  await page.locator('[data-project="linux"]').click();
  await expect(page.locator(".toa-workbench h2")).toHaveText("Подготовить рабочее место магазина");

  await page.locator("[data-project-free-terminal]").click();
  await expect(page.locator("#pageView")).toContainText("Терминал-тренажёр");
  await expect(page.locator(".toa-workbench")).toHaveCount(0);
  await expect(page).toHaveURL(/#\/terminal$/);
  await expect.poll(() => page.evaluate(() => localStorage.getItem("toa_active_project_v1"))).toBeNull();

  await page.locator('[data-r="projects"]').click();
  await page.locator('[data-project="linux"]').click();
  await expect(page.locator(".toa-workbench h2")).toHaveText("Подготовить рабочее место магазина");
});

test("при отказе localStorage прогресс остаётся в сессии и виден предупреждением", async ({ page }) => {
  await page.addInitScript(() => {
    const originalSetItem = Storage.prototype.setItem;
    Storage.prototype.setItem = function (key, value) {
      if (String(key).startsWith("toa_project_")) throw new DOMException("quota", "QuotaExceededError");
      return originalSetItem.call(this, key, value);
    };
  });
  await page.goto("/next/#/projects");
  await closeIntroModal(page);
  await page.locator('[data-project="linux"]').click();
  await expect(page.locator('[role="alert"][data-toa-storage-warning]')).toContainText("Не удалось сохранить прогресс проекта");

  await page.locator("#cmd").fill("pwd");
  await page.locator("#cmd").press("Enter");
  await expect(page.locator(".toa-work-progress")).toContainText("Практика: 1 из 3 шагов");
  await page.locator("[data-project-free-terminal]").click();
  await expect(page.locator(".toa-workbench")).toHaveCount(0);
  await page.locator('[data-r="projects"]').click();
  await page.locator('[data-project="linux"]').click();
  await expect(page.locator(".toa-work-progress")).toContainText("Практика: 1 из 3 шагов");
});
