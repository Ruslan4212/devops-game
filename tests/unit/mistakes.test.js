import test from "node:test";
import assert from "node:assert/strict";
import { JSDOM } from "jsdom";
import {
  LESSON_MISTAKES_KEY,
  clear,
  readLessonMistakes,
  recordLesson,
  renderMistakesPage,
  setLessonRepeated,
  installMistakes,
} from "../../next/mistakes.js";

class MemoryStorage {
  #values = new Map();
  getItem(key) { return this.#values.has(key) ? this.#values.get(key) : null; }
  setItem(key, value) { this.#values.set(key, String(value)); }
  removeItem(key) { this.#values.delete(key); }
}

function page(api, storage = new MemoryStorage()) {
  const dom = new JSDOM('<!doctype html><html><head></head><body><main id="pageView"></main></body></html>', { url: "https://example.test/#/errors" });
  dom.window.TOAMistakesAPI = api;
  globalThis.localStorage = storage;
  renderMistakesPage(dom.window.document, dom.window);
  return { dom, storage };
}

test("ошибки шагов накапливаются отдельно и не сохраняют ввод", () => {
  const storage = new MemoryStorage();
  assert.equal(recordLesson("linux", 2, storage), true);
  assert.equal(recordLesson("linux", 2, storage), true);
  const records = readLessonMistakes(storage);
  assert.equal(records.length, 1);
  assert.equal(records[0].wrong, 2);
  assert.equal(records[0].id, "linux");
  assert.equal(JSON.stringify(storage.getItem(LESSON_MISTAKES_KEY)).includes("answer"), false);
  assert.equal(setLessonRepeated("linux", 2, true, storage), true);
  assert.equal(readLessonMistakes(storage)[0].repeated, true);
  clear(storage);
  assert.deepEqual(readLessonMistakes(storage), []);
});

test("экран группирует уроки, вопросы и ежедневную практику; по умолчанию видна история", () => {
  const answers = [];
  const { dom } = page({
    progress: () => ({ done: { linux: true }, reviewStats: { "q:1": { wrong: 2, box: 1, last: 4 } }, drill: { stats: { "orient:0": { wrong: 1, box: 1, last: 3 } } } }),
    lessons: () => [{ id: "linux", act: 1, title: "Linux", intro: "intro", steps: [{ kind: "quiz", text: "Что такое pwd?", options: ["путь", "файл"], answer: 0, explain: "компас" }] }],
    reviewPool: () => [{ key: "q:1", topic: "Старый вопрос", q: "Что сохранить?", options: ["в файл", "никуда"], answer: 0, why: "проверяй артефакт" }],
    drillUnits: () => [{ id: "orient", title: "Осмотреться", items: [{ ask: "Показать путь", cmd: "pwd", teach: "компас" }] }],
    recordAnswer: (key, correct) => answers.push([key, correct]),
  });
  const document = dom.window.document;
  assert.ok(document.querySelector("#erGo"));
  assert.ok(document.querySelector('[data-mistakes-filter="all"].active'));
  assert.equal(document.querySelectorAll("[data-mistake-item]").length, 2);
  assert.ok(document.querySelector('[data-mistake-topic="Старый вопрос"]'));
  assert.ok(document.querySelector('[data-mistake-topic="Осмотреться"]'));
  document.querySelector('[data-mistake-item="D:orient:0"] [data-mistake-open]').click();
  assert.match(document.querySelector("[data-mistakes-detail]").textContent, /pwd/);
  assert.ok(document.querySelector('[data-drill-link="D:orient:0"]'));
  assert.deepEqual(answers, []);
});

test("квиз даёт обратную связь и передаёт ответ в API", () => {
  const answers = [];
  const { dom } = page({
    progress: () => ({ done: {}, reviewStats: { q: { wrong: 1, box: 1 } } }),
    lessons: () => [],
    reviewPool: () => [{ key: "q", topic: "Тема", q: "Выбери", options: ["да", "нет"], answer: 0, why: "потому что да" }],
    recordAnswer: (key, correct) => answers.push({ key, correct }),
  });
  const document = dom.window.document;
  document.querySelector('[data-mistake-open="q"]').click();
  document.querySelector('[data-mistake-option="1"]').click();
  assert.deepEqual(answers, [{ key: "q", correct: false }]);
  assert.match(document.querySelector("[data-mistake-options]").nextElementSibling.textContent, /Правильный вариант/);
});

test("список уроков для повторения открывает именно урок через API", () => {
  const opened = [];
  const { dom } = page({
    progress: () => ({ done: {}, reviewStats: { q: { wrong: 2, box: 1 } } }),
    lessons: () => [{ id: "1.1", title: "Linux", steps: [] }],
    reviewPool: () => [{ key: "q", lessonId: "1.1", topic: "Linux", q: "pwd", options: ["pwd"], answer: 0 }],
    openLesson: (id) => opened.push(id),
  });
  const target = dom.window.document.querySelector('[data-mistake-lesson-id="1.1"]');
  assert.ok(target);
  target.click();
  assert.deepEqual(opened, ["1.1"]);
  assert.equal(dom.window.location.hash, "#/errors");
  assert.match(dom.window.document.querySelector("[data-mistakes-lessons]").textContent, /1\.1.*Linux/);
});

test("на повторении карточка ошибок становится ссылкой, а replay получает возврат к курсу", () => {
  const dom = new JSDOM('<!doctype html><html><head></head><body data-route="review"><main id="app"><section id="pageView"><div class="stat-row"><div class="stat"><b>0</b><span>пора</span></div><div class="stat"><b>0</b><span>новых</span></div><div class="stat"><b>1</b><span>ошибок</span></div></div></section><section id="lessonView"><article id="brief"></article></section></main></body></html>', { url: "https://example.test/#/review" });
  let returned = 0;
  dom.window.TOAMistakesAPI = {
    progress: () => ({ reviewStats: { q: { wrong: 1, box: 1 } } }),
    lessons: () => [],
    reviewPool: () => [{ key: "q", q: "Q", options: ["a"], answer: 0 }],
    replaying: () => true,
    returnToCourse: () => { returned += 1; },
  };
  installMistakes(dom.window);
  const reviewLink = dom.window.document.querySelector("[data-mistakes-review-link]");
  assert.equal(reviewLink?.getAttribute("href"), "#/errors");
  assert.match(reviewLink.textContent, /ошибок.*→/);
  dom.window.document.body.dataset.route = "lesson";
  dom.window.document.querySelector("[data-mistakes-replay] [data-mistakes-return-course]")?.click();
  assert.equal(returned, 1);
  assert.ok(dom.window.document.querySelector("#lessonView [data-mistakes-replay]"));
});
