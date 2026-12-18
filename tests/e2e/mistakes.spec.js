const { test, expect } = require("@playwright/test");

const KEY = "devops_terminal_rpg_v1";
const firstQuiz = "L:1.1:5";

async function open(page, route, progress, width) {
  if (width) await page.setViewportSize({ width, height: 900 });
  await page.goto(`/next/#/${route}`);
  await page.evaluate(([key, value]) => {
    localStorage.clear();
    localStorage.setItem(key, JSON.stringify(value));
  }, [KEY, progress]);
  await page.reload();
  const close = page.locator("#modClose");
  if (await close.isVisible().catch(() => false)) await close.click();
}

function progress(extra = {}) {
  return {
    xp: 15,
    done: { "1.1": true },
    cur: "1.2",
    hints: {},
    ...extra,
  };
}

test("реальная ошибка первого урока сохраняется, разбирается и возвращает к тому же шагу", async ({ page }) => {
  await open(page, "lesson", {
    xp: 0, done: {}, cur: "1.1", hints: {},
    lessonState: { id: "1.1", stepIx: 3, attempts: 0, actions: [] },
  });

  await expect(page.locator("#brief")).toContainText("Набери шесть букв");
  await page.locator("#cmd").fill("whoami --wrong");
  await page.locator("#cmd").press("Enter");
  await expect(page.locator("#out")).toContainText(/Почти|нужно ровно|ошиб/i);
  const state = await page.evaluate(() => window.TOAMistakesAPI.progress());
  expect(state.lessonState.id).toBe("1.1");
  expect(state.lessonState.stepIx).toBe(3);
  expect(state.reviewStats?.["L:1.1:3"]).toBeUndefined();

  await page.reload();
  await expect(page.locator("#brief")).toContainText("Набери шесть букв");

  await page.goto("/next/#/errors");
  const introClose = page.locator("#modClose");
  if (await introClose.isVisible().catch(() => false)) await introClose.click();
  const item = page.locator('[data-mistake-item="L:1.1:3"]');
  await expect(item).toContainText("whoami");
  await item.locator("[data-mistake-open]").click();
  await expect(page.locator("[data-mistakes-detail]")).toContainText("Разбери этот шаг ещё раз");
  await page.locator('[data-mistake-repeat="L:1.1:3"]').click();
  await expect(page.locator('[data-mistake-item="L:1.1:3"]')).toContainText("закреплено");
  await page.locator('[data-mistake-back="list"]').click();
  await page.locator('[data-mistakes-filter="needs"]').click();
  await expect(page.locator('[data-mistake-item="L:1.1:3"]')).toHaveCount(0);
  await page.locator('[data-mistakes-filter="all"]').click();
  await page.locator('[data-mistake-open="L:1.1:3"]').click();
  await page.locator('[data-mistake-return="1.1"]').click();
  await expect(page).toHaveURL(/#\/lesson$/);
  await expect(page.locator("#brief")).toContainText("Набери шесть букв");
});

test("историческая ошибка с коробкой 3 остаётся доступной, а повтор конкретного урока записывается", async ({ page }) => {
  await open(page, "errors", progress({
    reviewStats: { [firstQuiz]: { seen: 4, wrong: 2, box: 3, last: Date.now() } },
  }));
  const card = page.locator('[data-mistake-item="L:1.1:5"]');
  await expect(card).toContainText("whoami");
  await expect(card).toContainText("закреплено");
  await page.locator('[data-mistakes-filter="needs"]').click();
  await expect(page.locator('[data-mistake-item="L:1.1:5"]')).toHaveCount(0);
  await page.locator('[data-mistakes-filter="all"]').click();
  await card.locator('[data-mistake-open="L:1.1:5"]').click();
  await expect(page.locator("[data-mistakes-detail]")).toContainText("Что показывает команда");
  await page.locator('[data-mistake-option="1"]').click();
  await expect(page.locator(".mistake-feedback.bad")).toContainText("Правильный вариант");
  const saved = await page.evaluate((key) => JSON.parse(localStorage.getItem(key)), KEY);
  expect(saved.reviewStats[firstQuiz].wrong).toBeGreaterThan(2);
});

test("страница ошибок в чистом состоянии сообщает, что ошибок нет", async ({ page }) => {
  await open(page, "errors", progress({ reviewStats: {} }));
  await expect(page.locator("[data-mistakes-list]")).toContainText("Ошибок пока нет");
  await expect(page.locator(".mistakes-stat").first()).toContainText("0");
});

test("историческая ошибка ежедневной практики учитывается на узком экране", async ({ page }) => {
  await open(page, "errors", progress({
    reviewStats: { [firstQuiz]: { seen: 1, wrong: 1, box: 3, last: Date.now() } },
    drill: { stats: { "orient:0": { seen: 2, wrong: 1, box: 3, last: Date.now() } }, days: {} },
  }), 375);
  await expect(page.locator("body")).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(375);
  await expect(page.locator('[data-mistake-topic="Осмотреться"]')).toContainText("Осмотреться");
  const drill = page.locator('[data-mistake-item="D:orient:0"]');
  await expect(drill).toContainText("Показать, в какой папке");
  await drill.locator('[data-mistake-open="D:orient:0"]').click();
  await expect(page.locator("[data-mistakes-detail]")).toContainText("pwd");
});

test("из повторения можно открыть ошибку урока, вернуться к текущему 1.2 и сохранить шаг после reload", async ({ page }) => {
  await open(page, "review", progress({
    cur: "1.2",
    lessonState: { id: "1.2", stepIx: 2, attempts: 0, actions: [] },
    reviewStats: { [firstQuiz]: { seen: 3, wrong: 1, box: 1, last: Date.now() } },
  }));
  const errorCard = page.locator('[data-review-errors], .review-errors-link, .rv-bad').first();
  await expect(errorCard).toBeVisible();
  await errorCard.click();
  await expect(page).toHaveURL(/#\/errors$/);
  await expect(page.locator('[data-mistake-item="L:1.1:5"]')).toHaveCount(1);
  await expect(page.locator('[data-mistake-lesson-id="1.1"]')).toHaveCount(1);
  const lessonLink = page.locator('[data-mistake-lesson-id="1.1"]');
  await expect(lessonLink).toContainText(/1\.1|Как это вообще работает/);
  await lessonLink.click();
  await expect(page).toHaveURL(/#\/lesson$/);
  await expect(page.locator("#brief")).toContainText("Как это вообще работает");
  await page.locator("#lpNext").click();

  await page.goto("/next/#/errors");
  await expect(page.locator('[data-mistake-item="L:1.1:5"]')).toHaveCount(1);
  await page.locator('[data-mistake-current="1.2"]').click();
  await expect(page).toHaveURL(/#\/lesson$/);
  await expect(page.locator("#brief")).toContainText("1.2");
  await expect(page.locator("#brief")).toContainText("Шаг 3 из");
  await page.reload();
  await expect(page.locator("#brief")).toContainText("Шаг 3 из");
});
