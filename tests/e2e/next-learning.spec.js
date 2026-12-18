const { test, expect } = require("@playwright/test");

const PROGRESS_KEY = "devops_terminal_rpg_v1";

async function resetProgress(page, progress = null, route = "lessons") {
  await page.goto(`/next/#/${route}`);
  await page.evaluate(([key, value]) => {
    localStorage.clear();
    if (value) localStorage.setItem(key, JSON.stringify(value));
  }, [PROGRESS_KEY, progress]);
  await page.reload();
  const close = page.locator("#modClose");
  if (await close.isVisible().catch(() => false)) await close.click();
  if (route === "lessons") {
    await expect(page.locator("#rail")).toBeVisible();
    await expect(page.locator("[data-learning-panel]")).toBeVisible();
  } else {
    await expect(page.locator("#tdGo")).toBeVisible();
  }
}

test("новичку предлагает начать первый шаг, а не продолжить пустой урок", async ({ page }) => {
  await resetProgress(page);

  const panel = page.locator("[data-learning-panel]");
  await expect(panel).toContainText("Начать текущий урок");
  await expect(panel).toContainText("Урок 1.1 · первый шаг");
  await expect(panel).not.toContainText("Продолжить урок");

  await panel.getByRole("button", { name: "Начать урок" }).click();
  await expect(page).toHaveURL(/\/next\/#\/lesson$/);
  await expect(page.locator("#lessonView")).toBeVisible();
});

test("на экране уроков можно вернуться к сохранённому шагу", async ({ page }) => {
  await resetProgress(page, {
    cur: "1.2",
    done: { "1.1": true },
    lessonState: { id: "1.2", stepIx: 2, attempts: 0, actions: [{ kind: "cmd", cmd: "pwd" }] },
  });

  const panel = page.locator("[data-learning-panel]");
  await expect(panel).toContainText("Продолжить урок");
  await expect(panel).toContainText("Урок 1.2 · шаг 3");
  await panel.getByRole("button", { name: "Продолжить" }).click();
  await expect(page).toHaveURL(/\/next\/#\/lesson$/);
  await expect(page.locator("#brief")).toContainText("Шаг 3");
});

test("после завершённого урока переход ведёт к первому незавершённому", async ({ page }) => {
  await resetProgress(page, { cur: "1.1", done: { "1.1": true } });

  const panel = page.locator("[data-learning-panel]");
  await expect(panel).toContainText("Выбрать урок");
  await panel.getByRole("button", { name: "Открыть первый доступный" }).click();
  await expect(page).toHaveURL(/\/next\/#\/lesson$/);
  await expect(page.locator("#brief")).toContainText("1.2");
});

test("на Today новичку показывается начало урока", async ({ page }) => {
  await resetProgress(page, null, "today");
  await expect(page.locator("#tdGo")).toHaveText("Начать урок →");
});
