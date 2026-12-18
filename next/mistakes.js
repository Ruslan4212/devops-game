/**
 * Экран «Мои ошибки» и небольшое хранилище ошибок шагов урока.
 *
 * Модуль намеренно не импортирует движок: собранная игра отдаёт данные через
 * window.TOAMistakesAPI, поэтому экран можно подключить к любой версии shell.
 * Весь пользовательский текст попадает в DOM только через textContent.
 */

export const LESSON_MISTAKES_KEY = "toa_lesson_mistakes_v1";
export const DRILL_MISTAKES_KEY = "toa_drill_mistakes_v1";

const isObject = (value) => value && typeof value === "object" && !Array.isArray(value);
const number = (value, fallback = 0) => Number.isFinite(Number(value)) ? Number(value) : fallback;

function storageOf(storage) {
  if (storage) return storage;
  try { return globalThis.localStorage; } catch { return null; }
}

function readJson(key, storage) {
  try {
    const raw = storageOf(storage)?.getItem(key);
    const value = raw ? JSON.parse(raw) : {};
    return isObject(value) ? value : {};
  } catch { return {}; }
}

function writeJson(key, value, storage) {
  try { storageOf(storage)?.setItem(key, JSON.stringify(value)); return true; } catch { return false; }
}

function lessonKey(id, stepIx) { return `L:${String(id)}:${Number(stepIx)}`; }
function drillKey(id, stepIx) { return `D:${String(id)}:${Number(stepIx)}`; }

/** Record a wrong lesson step. No answer text or terminal input is persisted. */
export function recordLesson(id, stepIx, storage) {
  if (typeof id !== "string" || !id || !Number.isInteger(Number(stepIx)) || Number(stepIx) < 0) return false;
  const ix = Number(stepIx);
  const all = readJson(LESSON_MISTAKES_KEY, storage);
  const key = lessonKey(id, ix);
  const old = isObject(all[key]) ? all[key] : {};
  all[key] = {
    id,
    stepIx: ix,
    wrong: Math.max(0, number(old.wrong)) + 1,
    first: number(old.first, Date.now()) || Date.now(),
    last: Date.now(),
    repeated: false,
    ...(old.repeatedAt ? { repeatedAt: old.repeatedAt } : {}),
  };
  return writeJson(LESSON_MISTAKES_KEY, all, storage);
}

export function readLessonMistakes(storage) {
  const all = readJson(LESSON_MISTAKES_KEY, storage);
  return Object.values(all).filter((entry) => isObject(entry) && typeof entry.id === "string" && Number.isInteger(Number(entry.stepIx)))
    .map((entry) => ({
      id: entry.id,
      stepIx: Number(entry.stepIx),
      wrong: Math.max(1, number(entry.wrong, 1)),
      first: number(entry.first),
      last: number(entry.last),
      repeated: Boolean(entry.repeated),
      repeatedAt: number(entry.repeatedAt),
    }));
}

export function setLessonRepeated(id, stepIx, repeated = true, storage) {
  const all = readJson(LESSON_MISTAKES_KEY, storage);
  const key = lessonKey(id, stepIx);
  const old = isObject(all[key]) ? all[key] : null;
  if (!old) return false;
  all[key] = { ...old, repeated: Boolean(repeated), repeatedAt: repeated ? Date.now() : 0 };
  return writeJson(LESSON_MISTAKES_KEY, all, storage);
}

export function clear(storage) {
  try {
    const s = storageOf(storage);
    s?.removeItem(LESSON_MISTAKES_KEY);
    s?.removeItem(DRILL_MISTAKES_KEY);
    return true;
  } catch { return false; }
}

function readDrillMarks(storage) { return readJson(DRILL_MISTAKES_KEY, storage); }
function setDrillRepeated(id, stepIx, repeated, wrong, storage) {
  const all = readDrillMarks(storage);
  all[drillKey(id, stepIx)] = { repeated: Boolean(repeated), wrong: number(wrong), at: Date.now() };
  return writeJson(DRILL_MISTAKES_KEY, all, storage);
}

function apiOf(win) {
  const api = win?.TOAMistakesAPI || {};
  const call = (name, fallback) => {
    try { return typeof api[name] === "function" ? api[name]() : fallback; } catch { return fallback; }
  };
  const progress = call("progress", win?.P || {}) || {};
  const pool = call("reviewPool", []) || [];
  const lessons = call("lessons", win?.LESSONS || []) || [];
  const drillUnits = call("drillUnits", win?.DRILL_UNITS || []) || [];
  return { api, progress: isObject(progress) ? progress : {}, pool: Array.isArray(pool) ? pool : [], lessons: Array.isArray(lessons) ? lessons : [], drillUnits: Array.isArray(drillUnits) ? drillUnits : [] };
}

function statWrong(stat) { return isObject(stat) && number(stat.wrong) > 0; }
function statNeedsRepeat(stat) { return statWrong(stat) && number(stat.box, 1) <= 2; }

function lessonById(lessons, id) { return lessons.find((lesson) => lesson && String(lesson.id) === String(id)); }
function stepText(step) {
  if (!step || typeof step !== "object") return "";
  return step.text || step.instruction || step.ask || step.title || "Шаг урока";
}
function stepSolution(step) {
  if (!step || typeof step !== "object") return "";
  if (step.kind === "quiz") return Array.isArray(step.options) ? step.options[step.answer] || "" : "";
  return step.answer || step.cmd || step.run || step.hint || "";
}
function stepExplanation(step) {
  if (!step || typeof step !== "object") return "";
  const candidates = [step.explain, step.why, step.note, step.hint];
  return candidates.find((value) => typeof value === "string" && value.trim()) || "Разбери этот шаг ещё раз в уроке.";
}

function errorLabel(value) {
  const n = Math.abs(Number(value) || 0);
  const mod10 = n % 10;
  const mod100 = n % 100;
  return mod10 === 1 && mod100 !== 11 ? "ошибка" : mod10 >= 2 && mod10 <= 4 && (mod100 < 10 || mod100 >= 20) ? "ошибки" : "ошибок";
}

function currentLesson(progress, lessons) {
  const state = progress?.lessonState;
  const id = typeof state?.id === "string" ? state.id : typeof progress?.cur === "string" ? progress.cur : "";
  if (!id || progress?.done?.[id]) return null;
  return { id, stepIx: Number.isInteger(state?.stepIx) ? state.stepIx : 0, lesson: lessonById(lessons, id) };
}

function lessonEntries(lessons, records, progress) {
  return records.map((record) => {
    const lesson = lessonById(lessons, record.id);
    const step = lesson?.steps?.[record.stepIx];
    return {
      kind: "lesson", key: lessonKey(record.id, record.stepIx), topic: lesson?.title || `Урок ${record.id}`,
      title: lesson?.title || `Урок ${record.id}`, record, lesson, step,
      needs: !record.repeated, text: stepText(step) || `Шаг ${record.stepIx + 1}`,
      solution: stepSolution(step), explanation: stepExplanation(step), act: lesson?.act,
      done: Boolean(progress?.done?.[record.id]),
    };
  });
}

function reviewEntries(pool, progress, lessons = []) {
  const stats = progress?.reviewStats || {};
  return pool.filter((item) => item && typeof item.key === "string" && statWrong(stats[item.key])).map((item) => ({
    kind: "review", key: item.key, topic: item.topic || "Повторение", title: item.topic || "Повторение", item,
    stat: stats[item.key], needs: statNeedsRepeat(stats[item.key]), text: item.q || "Вопрос повторения",
    solution: Array.isArray(item.options) ? item.options[item.answer] || "" : "", explanation: item.why || "",
    lesson: item.lessonId ? lessonById(lessons, item.lessonId) : null,
    record: item.lessonId && /^L:.*:\d+$/.test(item.key) ? { id: item.lessonId, stepIx: Number(item.key.match(/:(\d+)$/)?.[1] || 0) } : null,
    done: Boolean(item.lessonId && progress?.done?.[item.lessonId]),
  }));
}

function drillEntries(units, progress, storage) {
  const stats = progress?.drill?.stats || {};
  const marks = readDrillMarks(storage);
  return units.flatMap((unit) => (Array.isArray(unit?.items) ? unit.items : []).map((item, stepIx) => {
    const stat = stats[`${unit.id}:${stepIx}`];
    if (!statWrong(stat)) return null;
    const mark = marks[drillKey(unit.id, stepIx)];
    const repeated = mark?.repeated === true && number(mark?.wrong) >= number(stat.wrong);
    return {
      kind: "drill", key: drillKey(unit.id, stepIx), topic: unit.title || "Ежедневная практика", title: unit.title || "Ежедневная практика",
      unit, item, stepIx, stat, needs: !repeated && statNeedsRepeat(stat), repeated,
      text: item.ask || "Задание практики", solution: item.cmd || "", explanation: item.teach || "",
    };
  }).filter(Boolean));
}

function allEntries(source) {
  return [...source.lessons, ...source.review, ...source.drill].sort((a, b) => (number(b.record?.last || b.stat?.last) - number(a.record?.last || a.stat?.last)));
}

function make(doc, tag, className, text) {
  const node = doc.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined && text !== null) node.textContent = String(text);
  return node;
}
function button(doc, text, className = "btn") { return make(doc, "button", className, text); }
function link(doc, text, href, className = "btn") {
  const node = make(doc, "a", className, text);
  node.href = href;
  return node;
}
function refreshContext(context) {
  try {
    const next = typeof context.api.progress === "function" ? context.api.progress() : context.progress;
    if (isObject(next)) context.progress = next;
  } catch { /* keep the last readable snapshot */ }
  return context;
}

function lessonRepeatGroups(source) {
  const groups = new Map();
  const add = (entry, id, wrong) => {
    if (!id || !entry.needs) return;
    const group = groups.get(id) || { id, lesson: entry.lesson || null, wrong: 0 };
    group.lesson ||= entry.lesson || null;
    group.wrong += Math.max(1, number(wrong, 1));
    groups.set(id, group);
  };
  source.lessons.forEach((entry) => add(entry, entry.record?.id, entry.record?.wrong));
  source.review.forEach((entry) => add(entry, entry.item?.lessonId, entry.stat?.wrong));
  return [...groups.values()].sort((a, b) => String(a.id).localeCompare(String(b.id), "ru", { numeric: true }));
}

function openLessonFromLink(event, id, context) {
  if (typeof context.api.openLesson !== "function") return;
  event.preventDefault();
  try { context.api.openLesson(id); } catch { /* hash fallback remains available */ }
}

function renderLessonReviewLinks(doc, root, context) {
  const holder = root.querySelector("[data-mistakes-lessons]");
  if (!holder) return;
  refreshContext(context);
  const source = {
    lessons: lessonEntries(context.lessons, readLessonMistakes(), context.progress),
    review: reviewEntries(context.pool, context.progress, context.lessons),
  };
  holder.replaceChildren();
  const groups = lessonRepeatGroups(source);
  holder.classList.toggle("hide", !groups.length);
  if (!groups.length) return;
  const title = make(doc, "h2", "", "Уроки для повторения");
  holder.append(title);
  const list = make(doc, "div", "mistakes-lesson-links");
  groups.forEach((group) => {
    const row = make(doc, "div", "mistakes-lesson-row");
    row.dataset.mistakeLessonLink = group.id;
    const name = group.lesson?.title ? `${group.id} · ${group.lesson.title}` : `Урок ${group.id}`;
    const target = link(doc, name, "#/lesson", "mistakes-lesson-link");
    target.dataset.mistakeLessonId = group.id;
    target.addEventListener("click", (event) => openLessonFromLink(event, group.id, context));
    row.append(target, make(doc, "span", "mistakes-count", `${group.wrong} ${errorLabel(group.wrong)}`));
    list.append(row);
  });
  holder.append(list);
}

function installStyles(doc) {
  if (doc.getElementById("mistakes-styles")) return;
  const style = make(doc, "style");
  style.id = "mistakes-styles";
  style.textContent = `
    .mistakes-head{display:flex;justify-content:space-between;gap:18px;align-items:flex-start}.mistakes-head h1{margin:.2rem 0 .35rem}.mistakes-kicker{font-size:11px;letter-spacing:.1em;font-weight:800;color:var(--accent-text)}
    .mistakes-actions,.mistakes-filters{display:flex;flex-wrap:wrap;gap:8px;align-items:center}.mistakes-actions{margin:14px 0}.mistakes-filters{justify-content:space-between;padding:10px 12px;background:var(--surface-2);border-radius:var(--r)}
    .mistakes-filter{border:1px solid var(--border);background:var(--surface);border-radius:999px;padding:7px 12px;color:var(--text);font:inherit;cursor:pointer}.mistakes-filter.active{border-color:var(--accent);background:var(--accent-soft);color:var(--accent-text);font-weight:800}.mistakes-search{min-width:170px;max-width:260px;border:1px solid var(--border);border-radius:999px;padding:8px 12px;background:var(--surface);color:var(--text);font:inherit}
    .mistakes-stats{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:10px}.mistakes-stat{padding:12px 14px}.mistakes-stat b{display:block;font-size:22px}.mistakes-topic{margin:16px 0}.mistakes-topic h2{font-size:1rem;margin:0}.mistakes-topic-head{display:flex;align-items:center;justify-content:space-between;gap:10px}.mistakes-count{color:var(--text-3);font-size:.85rem}.mistakes-lesson-links{display:grid;gap:7px}.mistakes-lesson-row{display:flex;align-items:center;justify-content:space-between;gap:12px}.mistakes-lesson-link{color:var(--accent-text);font-weight:700;text-decoration:none}.mistakes-lesson-link:hover{text-decoration:underline}.mistake-item{display:flex;justify-content:space-between;align-items:center;gap:12px}.mistake-item-main{min-width:0}.mistake-item-main b{display:block;overflow-wrap:anywhere}.mistake-kind{font-size:.72rem;color:var(--text-3);text-transform:uppercase;letter-spacing:.05em}.mistake-item .btn{flex:none}.mistakes-detail{margin-top:16px}.mistakes-detail h2{margin-top:0}.mistake-answer{padding:10px 12px;border-radius:var(--r-sm);background:var(--surface-2);font-family:var(--mono);white-space:pre-wrap;overflow-wrap:anywhere}.mistake-explain{line-height:1.55}.mistake-options{display:grid;gap:8px}.mistake-option{width:100%;padding:10px 12px;border:1px solid var(--border);border-radius:var(--r-sm);background:var(--surface);color:var(--text);font:inherit;text-align:left;cursor:pointer}.mistake-option.good{border-color:var(--success);background:var(--success-soft)}.mistake-option.bad{border-color:var(--danger);background:var(--danger-soft)}.mistake-feedback{margin-top:10px;padding:10px 12px;border-radius:var(--r-sm);background:var(--info-soft)}.mistake-feedback.good{background:var(--success-soft)}.mistake-feedback.bad{background:var(--danger-soft)}.mistake-lesson-steps{display:grid;gap:8px}.mistake-lesson-step{padding:10px 12px}.mistake-lesson-step summary{cursor:pointer;font-weight:700}.mistake-lesson-step code{display:block;margin-top:8px;white-space:pre-wrap;overflow-wrap:anywhere}.mistakes-empty{padding:24px;text-align:center}.mistakes-today-link{display:flex;align-items:center;justify-content:space-between;gap:10px}.mistakes-today-link .btn{flex:none}.review-errors-link{text-decoration:none}.mistakes-replay{display:flex;align-items:center;justify-content:space-between;gap:12px;margin:0 0 12px}.mistakes-replay-actions{display:flex;flex-wrap:wrap;gap:8px}@media(max-width:620px){.mistakes-head{flex-direction:column}.mistakes-head .btn{width:100%;text-align:center}.mistakes-stats{grid-template-columns:repeat(3,1fr)}.mistakes-filters{align-items:stretch;flex-direction:column}.mistakes-search{width:100%;max-width:none}.mistakes-topic-head{align-items:flex-start}.mistake-item{align-items:flex-start;flex-direction:column}.mistake-item .btn{width:100%}.mistakes-lesson-row{align-items:flex-start;flex-direction:column;gap:3px}}
  `;
  doc.head?.append(style);
}

function lessonRefresher(doc, entry) {
  if (!entry.lesson || !Array.isArray(entry.lesson.steps)) return null;
  const details = make(doc, "details", "mistakes-refresh");
  details.open = false;
  const summary = make(doc, "summary", "", "Освежить урок");
  details.append(summary);
  const intro = make(doc, "p", "muted", entry.lesson.intro || "");
  details.append(intro);
  const steps = make(doc, "div", "mistake-lesson-steps");
  entry.lesson.steps.forEach((step, ix) => {
    const wrap = make(doc, "details", "card mistake-lesson-step");
    wrap.dataset.mistakeLessonStep = String(ix);
    const title = make(doc, "summary", "", `${ix + 1}. ${stepText(step) || "Шаг урока"}`);
    wrap.append(title);
    const explanation = stepExplanation(step);
    if (explanation) wrap.append(make(doc, "p", "mistake-explain", explanation));
    // Для незавершённого урока показываем разбор, но не эталон будущего задания.
    if (entry.done) {
      const solution = stepSolution(step);
      if (solution) {
        const label = make(doc, "span", "muted", "Правильное решение");
        const code = make(doc, "code", "mistake-answer", solution);
        wrap.append(label, code);
      }
    } else {
      wrap.append(make(doc, "p", "muted", "Решение откроется после прохождения этого шага."));
    }
    steps.append(wrap);
  });
  details.append(steps);
  return details;
}

function renderDetail(doc, root, entry, context) {
  const detail = root.querySelector("[data-mistakes-detail]");
  if (!detail) return;
  detail.replaceChildren();
  detail.classList.remove("hide");
  const title = make(doc, "h2", "", entry.text);
  detail.append(title);
  const meta = make(doc, "p", "muted small", `${entry.topic}${entry.record ? ` · ошибок: ${entry.record.wrong}` : ""}`);
  detail.append(meta);
  const back = button(doc, "← К списку", "btn sec");
  back.type = "button";
  back.dataset.mistakeBack = "list";
  back.addEventListener("click", () => { detail.classList.add("hide"); detail.replaceChildren(); root.querySelector("[data-mistakes-list]")?.classList.remove("hide"); });
  detail.append(back);

  if (entry.kind === "review" && Array.isArray(entry.item?.options)) {
    const options = make(doc, "div", "mistake-options");
    options.dataset.mistakeOptions = entry.item.key;
    const feedback = make(doc, "div", "mistake-feedback hide");
    entry.item.options.forEach((option, ix) => {
      const choice = button(doc, option, "mistake-option");
      choice.type = "button";
      choice.dataset.mistakeOption = String(ix);
      choice.addEventListener("click", () => {
        options.querySelectorAll("button").forEach((item) => { item.disabled = true; });
        options.querySelectorAll("button").forEach((item, n) => item.classList.toggle("good", n === Number(entry.item.answer)));
        choice.classList.toggle("bad", ix !== Number(entry.item.answer));
        const correct = ix === Number(entry.item.answer);
        try { context.api.recordAnswer?.(entry.item.key, correct); } catch { /* host state may be read-only */ }
        feedback.className = `mistake-feedback ${correct ? "good" : "bad"}`;
        feedback.textContent = correct ? "Верно. Ответ записан в историю повторения." : `Пока нет. Правильный вариант: ${entry.item.options[entry.item.answer] || "см. спойлер ниже"}`;
        renderMistakeList(doc, root, context);
      });
      options.append(choice);
    });
    detail.append(options, feedback);
  }

  const solutionDetails = make(doc, "details", "mistake-solution");
  const summary = make(doc, "summary", "", "Показать правильное решение");
  solutionDetails.append(summary, make(doc, "div", "mistake-answer", entry.solution || "Ответ указан в уроке."));
  detail.append(solutionDetails);
  if (entry.explanation) detail.append(make(doc, "p", "mistake-explain", entry.explanation));

  if (entry.kind === "lesson" || (entry.kind === "review" && entry.item?.lessonId)) {
    const refresh = lessonRefresher(doc, entry);
    if (refresh) detail.append(refresh);
    const entryLessonId = entry.record?.id || entry.item?.lessonId || "";
    const isCurrent = context.current?.id === entryLessonId;
    const href = isCurrent ? "#/lesson" : "#/lessons";
    const go = link(doc, isCurrent ? "Вернуться к текущему уроку" : "Перейти к урокам", href, "btn primary");
    go.dataset.mistakeReturn = entryLessonId;
    if (entryLessonId && typeof context.api.openLesson === "function") go.addEventListener("click", (event) => openLessonFromLink(event, entryLessonId, context));
    detail.append(go);
  } else if (entry.kind === "review" && !entry.item?.lessonId) {
    const topic = String(entry.topic || "").trim().toLocaleLowerCase();
    const matches = context.lessons.filter((lesson) => String(lesson?.title || "").trim().toLocaleLowerCase() === topic);
    if (matches.length === 1) {
      const recommendation = link(doc, `Освежить тему: ${matches[0].title}`, "#/lesson", "btn");
      recommendation.dataset.mistakeRecommendation = matches[0].id;
      recommendation.addEventListener("click", (event) => openLessonFromLink(event, matches[0].id, context));
      detail.append(recommendation);
    } else {
      detail.append(make(doc, "p", "muted", "Повтори этот вопрос ещё раз — он относится к собеседованию, отдельного урока для него нет."));
    }
  }

  if (entry.kind === "lesson") {
    const mark = button(doc, entry.record.repeated ? "Повторить снова" : "Отметить повторённым", "btn");
    mark.type = "button";
    mark.dataset.mistakeRepeat = entry.key;
    mark.addEventListener("click", () => {
      setLessonRepeated(entry.record.id, entry.record.stepIx, !entry.record.repeated);
      renderMistakeList(doc, root, context);
      renderDetail(doc, root, { ...entry, record: { ...entry.record, repeated: !entry.record.repeated } }, context);
    });
    detail.append(mark);
  } else if (entry.kind === "drill") {
    const practice = link(doc, "Повторить в ежедневной практике", "#/daily", "btn primary");
    practice.dataset.drillLink = entry.key;
    detail.append(practice);
    const mark = button(doc, entry.repeated ? "Повторить снова" : "Отметить повторённым", "btn");
    mark.type = "button";
    mark.dataset.mistakeRepeat = entry.key;
    mark.addEventListener("click", () => {
      setDrillRepeated(entry.unit.id, entry.stepIx, !entry.repeated, entry.stat?.wrong);
      renderMistakeList(doc, root, context);
      renderDetail(doc, root, { ...entry, repeated: !entry.repeated, needs: entry.repeated }, context);
    });
    detail.append(mark);
  }
}

function renderMistakeList(doc, root, context) {
  context.current = currentLesson(context.progress, context.lessons);
  refreshContext(context);
  const source = { lessons: lessonEntries(context.lessons, readLessonMistakes(), context.progress), review: reviewEntries(context.pool, context.progress, context.lessons), drill: drillEntries(context.drillUnits, context.progress) };
  const all = allEntries(source);
  renderLessonReviewLinks(doc, root, context);
  const needs = all.filter((entry) => entry.needs);
  const reviewNeeds = source.review.filter((entry) => entry.needs);
  const statValues = [needs.length, all.length, new Set(all.map((entry) => entry.topic)).size];
  root.querySelectorAll(".mistakes-stat b").forEach((node, ix) => { node.textContent = String(statValues[ix] ?? 0); });
  const repeatButton = root.querySelector("#erGo");
  if (repeatButton) {
    if (reviewNeeds.length) repeatButton.textContent = `Повторить ошибки (${reviewNeeds.length})`;
    else repeatButton.remove();
  }
  const filter = root.dataset.mistakesFilter || "all";
  const query = (root.querySelector("[data-mistakes-search]")?.value || "").trim().toLocaleLowerCase();
  const shown = all.filter((entry) => (filter === "needs" ? entry.needs : true) && (!query || `${entry.topic} ${entry.text} ${entry.solution}`.toLocaleLowerCase().includes(query)));
  const list = root.querySelector("[data-mistakes-list]");
  if (!list) return;
  list.replaceChildren();
  const grouped = new Map();
  shown.forEach((entry) => { if (!grouped.has(entry.topic)) grouped.set(entry.topic, []); grouped.get(entry.topic).push(entry); });
  if (!shown.length) { list.append(make(doc, "div", "card mistakes-empty", query ? "Ничего не найдено" : filter === "needs" ? "Сейчас всё закреплено. Можно освежить все темы." : "Ошибок пока нет — они появятся после неверного ответа.")); return; }
  grouped.forEach((entries, topic) => {
    const section = make(doc, "section", "mistakes-topic card");
    section.dataset.mistakeTopic = topic;
    const heading = make(doc, "div", "mistakes-topic-head");
    heading.append(make(doc, "h2", "", topic), make(doc, "span", "mistakes-count", `${entries.length} ${entries.length === 1 ? "ошибка" : "ошибок"}`));
    section.append(heading);
    entries.forEach((entry) => {
      const article = make(doc, "article", "mistake-item");
      article.dataset.mistakeItem = entry.key;
      const main = make(doc, "div", "mistake-item-main");
      main.append(make(doc, "span", "mistake-kind", entry.kind === "lesson" ? "урок" : entry.kind === "drill" ? "ежедневная практика" : "вопрос"));
      main.append(make(doc, "b", "", entry.text));
      const meta = entry.needs ? "нужно повторить" : "закреплено в истории";
      const errorCount = entry.record?.wrong ?? entry.stat?.wrong ?? 0;
      main.append(make(doc, "span", "muted small", `${meta} · ${errorCount} ${errorLabel(errorCount)}`));
      const open = button(doc, "Разобрать", "btn");
      open.type = "button"; open.dataset.mistakeOpen = entry.key;
      open.addEventListener("click", () => { root.querySelector("[data-mistakes-list]")?.classList.add("hide"); renderDetail(doc, root, entry, context); });
      article.append(main, open); section.append(article);
    });
    list.append(section);
  });
}

export function renderMistakesPage(doc = globalThis.document, win = doc?.defaultView || globalThis) {
  const page = doc?.querySelector?.("#pageView");
  if (!page) return false;
  installStyles(doc);
  const oldGo = page.querySelector("#erGo");
  const oldHandler = oldGo?.onclick;
  const context = apiOf(win);
  context.current = currentLesson(context.progress, context.lessons);
  const source = { lessons: lessonEntries(context.lessons, readLessonMistakes(), context.progress), review: reviewEntries(context.pool, context.progress, context.lessons), drill: drillEntries(context.drillUnits, context.progress) };
  const all = allEntries(source);
  const needs = all.filter((entry) => entry.needs);
  const reviewNeeds = source.review.filter((entry) => entry.needs);
  const current = context.current;
  const root = make(doc, "section");
  root.id = "mistakesView";
  root.dataset.mistakesView = "true";
  root.dataset.mistakesFilter = "all";
  const head = make(doc, "div", "mistakes-head");
  const copy = make(doc, "div");
  copy.append(make(doc, "div", "mistakes-kicker", "ПОВТОРЕНИЕ ПО СЛАБЫМ МЕСТАМ"), make(doc, "h1", "", "Мои ошибки"), make(doc, "p", "muted", "Здесь остаются и те задания, которые ты уже разобрал."));
  head.append(copy);
  if (current) {
    const back = link(doc, `Вернуться к уроку ${current.id}`, "#/lesson", "btn");
    back.dataset.mistakeCurrent = current.id;
    if (typeof context.api.openLesson === "function") back.addEventListener("click", (event) => openLessonFromLink(event, current.id, context));
    head.append(back);
  }
  root.append(head);
  const lessonLinks = make(doc, "section", "card mistakes-lesson-review");
  lessonLinks.dataset.mistakesLessons = "true";
  root.append(lessonLinks);
  const stats = make(doc, "div", "mistakes-stats");
  [[needs.length, "К повторению"], [all.length, "В истории"], [new Set(all.map((entry) => entry.topic)).size, "Темы"]].forEach(([value, label]) => {
    const card = make(doc, "div", "card mistakes-stat");
    card.append(make(doc, "b", "", value), make(doc, "span", "muted", label));
    stats.append(card);
  });
  root.append(stats);
  const actions = make(doc, "div", "mistakes-actions");
  if (reviewNeeds.length) {
    const go = button(doc, `Повторить ошибки (${reviewNeeds.length})`, "btn primary big");
    go.id = "erGo"; go.type = "button"; go.dataset.mistakesRepeat = "true";
    if (typeof oldHandler === "function") go.onclick = oldHandler;
    else if (typeof win.openReview === "function") go.addEventListener("click", () => win.openReview(true));
    actions.append(go);
  }
  if (actions.children.length) root.append(actions);
  const filters = make(doc, "div", "mistakes-filters");
  const filterButtons = make(doc, "div", "mistakes-actions");
  const needButton = button(doc, "Нужно повторить", "mistakes-filter"); needButton.id = "mistakesNeed"; needButton.dataset.mistakesFilter = "needs";
  const allButton = button(doc, "Все темы", "mistakes-filter active"); allButton.id = "mistakesAll"; allButton.dataset.mistakesFilter = "all";
  [needButton, allButton].forEach((filterButton) => filterButton.addEventListener("click", () => {
    root.dataset.mistakesFilter = filterButton.dataset.mistakesFilter;
    [needButton, allButton].forEach((item) => item.classList.toggle("active", item === filterButton));
    root.querySelector("[data-mistakes-detail]")?.classList.add("hide");
    root.querySelector("[data-mistakes-list]")?.classList.remove("hide");
    renderMistakeList(doc, root, context);
  }));
  filterButtons.append(needButton, allButton);
  const search = make(doc, "input", "mistakes-search"); search.id = "mistakesSearch"; search.type = "search"; search.placeholder = "Поиск по темам"; search.setAttribute("aria-label", "Поиск по ошибкам"); search.dataset.mistakesSearch = "true";
  search.addEventListener("input", () => {
    root.querySelector("[data-mistakes-detail]")?.classList.add("hide");
    root.querySelector("[data-mistakes-list]")?.classList.remove("hide");
    renderMistakeList(doc, root, context);
  });
  filters.append(filterButtons, search); root.append(filters);
  const list = make(doc, "div"); list.id = "mistakesList"; list.dataset.mistakesList = "true"; root.append(list);
  const detail = make(doc, "section", "card mistakes-detail hide"); detail.id = "mistakesDetail"; detail.dataset.mistakesDetail = "true"; root.append(detail);
  page.replaceChildren(root);
  renderMistakeList(doc, root, context);
  return true;
}

function enhanceReview(doc, win) {
  if (doc.body?.dataset.route !== "review") return false;
  const row = doc.querySelector(".stat-row");
  if (!row) return false;
  const context = refreshContext(apiOf(win));
  const count = reviewEntries(context.pool, context.progress, context.lessons).filter((entry) => entry.needs).length;
  let card = row.querySelector("[data-mistakes-review-link]");
  if (!card) {
    card = [...row.querySelectorAll(".stat")].find((node) => node.textContent.toLocaleLowerCase().includes("ошиб"));
    if (!card) return false;
    const replacement = make(doc, "a", "card stat review-errors-link");
    replacement.href = "#/errors";
    replacement.dataset.mistakesReviewLink = "true";
    card.replaceWith(replacement);
    card = replacement;
  }
  const currentCount = card.querySelector("b")?.textContent;
  const currentLabel = card.querySelector("span")?.textContent;
  if (currentCount === String(count) && currentLabel === "ошибок →") return false;
  card.replaceChildren(make(doc, "b", "", count), make(doc, "span", "", "ошибок →"));
  card.setAttribute("aria-label", `Ошибок: ${count}. Открыть Мои ошибки`);
  return true;
}

function enhanceLessonReplay(doc, win) {
  const lessonView = doc.querySelector("#lessonView");
  if (!lessonView) return false;
  let replaying = false;
  try { replaying = typeof win.TOAMistakesAPI?.replaying === "function" && win.TOAMistakesAPI.replaying() === true; } catch { replaying = false; }
  const old = lessonView.querySelector("[data-mistakes-replay]");
  if (!replaying) {
    old?.remove();
    return Boolean(old);
  }
  if (old) return false;
  const banner = make(doc, "aside", "card mistakes-replay");
  banner.dataset.mistakesReplay = "true";
  banner.append(make(doc, "strong", "", "Повторение · "), link(doc, "К ошибкам", "#/errors", "mistakes-replay-errors"));
  const actions = make(doc, "div", "mistakes-replay-actions");
  const back = button(doc, "Вернуться к текущему уроку", "btn");
  back.type = "button";
  back.dataset.mistakesReturnCourse = "true";
  back.addEventListener("click", () => {
    try { win.TOAMistakesAPI?.returnToCourse?.(); } catch { /* keep the lesson in place */ }
  });
  actions.append(back);
  banner.append(actions);
  const brief = lessonView.querySelector("#brief");
  if (brief) brief.insertAdjacentElement("beforebegin", banner);
  else lessonView.prepend(banner);
  return true;
}

function enhanceToday(doc, win) {
  if (doc.body?.dataset.route !== "today") return false;
  const page = doc.querySelector("#pageView");
  if (!page) return false;
  const body = [...page.querySelectorAll(".tc-body")].find((node) => node.querySelector("b")?.textContent?.trim() === "Мои ошибки");
  if (!body || body.dataset.mistakesToday === "true") return false;
  const context = apiOf(win);
  const source = { lessons: lessonEntries(context.lessons, readLessonMistakes(), context.progress), review: reviewEntries(context.pool, context.progress, context.lessons), drill: drillEntries(context.drillUnits, context.progress) };
  const all = allEntries(source);
  body.replaceChildren();
  body.dataset.mistakesToday = "true";
  body.append(make(doc, "b", "", "Мои ошибки"));
  body.append(make(doc, "div", "muted", all.length ? `${all.length} ${errorLabel(all.length)} в истории` : "Ошибок пока нет — загляни сюда после практики."));
  body.append(link(doc, "Мои ошибки", "#/errors", "btn"));
  return true;
}

export function installMistakes(win = globalThis.window) {
  if (!win?.document || win.__toaMistakesInstalled) return win?.TOAMistakes;
  win.__toaMistakesInstalled = true;
  win.TOAMistakes = { ...(win.TOAMistakes || {}), recordLesson: (id, stepIx) => recordLesson(id, stepIx), clear: () => clear(), render: () => renderMistakesPage(win.document, win) };
  const refresh = () => {
    enhanceLessonReplay(win.document, win);
    if (win.document.body?.dataset.route === "errors") {
      const page = win.document.querySelector("#pageView");
      if (!page?.querySelector("[data-mistakes-view]")) renderMistakesPage(win.document, win);
    } else if (win.document.body?.dataset.route === "review") enhanceReview(win.document, win);
    else enhanceToday(win.document, win);
  };
  win.addEventListener("hashchange", refresh);
  const app = win.document.querySelector("#app") || win.document.body;
  const observer = new win.MutationObserver(refresh);
  observer.observe(app, { childList: true, subtree: true });
  refresh();
  return win.TOAMistakes;
}

if (typeof window !== "undefined") installMistakes(window);
