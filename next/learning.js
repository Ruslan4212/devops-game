/**
 * Небольшое улучшение экрана `/lessons`.
 *
 * Основной курс сам хранит состояние в `devops_terminal_rpg_v1` и сам
 * рисует список уроков. Модуль не заводит второе состояние и не подменяет
 * навигацию: он только показывает понятный следующий шаг рядом со списком.
 */

const PROGRESS_KEY = "devops_terminal_rpg_v1";
const PANEL_MARK = "data-learning-panel";

function readProgress(storage = globalThis.localStorage) {
  try {
    const raw = storage?.getItem(PROGRESS_KEY);
    const value = raw ? JSON.parse(raw) : {};
    return value && typeof value === "object" ? value : {};
  } catch {
    return {};
  }
}

/**
 * Возвращает только незавершённый текущий урок.
 * Важная деталь: `lessonState` создаётся приложением уже на первом шаге,
 * поэтому `stepIx: 0` и пустой `actions` — это начало, а не продолжение.
 */
export function getLearningResume(storage = globalThis.localStorage) {
  const progress = readProgress(storage);
  const saved = progress.lessonState;
  const savedId = saved && typeof saved.id === "string" ? saved.id : null;
  const savedDone = savedId ? Boolean(progress.done?.[savedId]) : false;
  const actions = Array.isArray(saved?.actions) ? saved.actions : [];
  const stepIx = Number.isInteger(saved?.stepIx) ? saved.stepIx : 0;

  if (savedId && !savedDone) {
    const hasProgress = stepIx > 0 || actions.length > 0;
    return {
      id: savedId,
      step: Math.max(1, stepIx + 1),
      hasProgress,
      kind: hasProgress ? "resume" : "start",
    };
  }

  const currentId = typeof progress.cur === "string" && !progress.done?.[progress.cur] ? progress.cur : null;
  return { id: currentId, step: null, hasProgress: false, kind: currentId ? "start" : "next" };
}

function panelCopy(resume) {
  if (resume.kind === "resume") {
    return {
      eyebrow: "ТЕКУЩИЙ УРОК",
      title: "Продолжить урок",
      detail: `Урок ${resume.id} · шаг ${resume.step}`,
      action: "Продолжить",
    };
  }
  if (resume.kind === "start") {
    return {
      eyebrow: "ТЕКУЩИЙ УРОК",
      title: "Начать текущий урок",
      detail: resume.id ? `Урок ${resume.id} · первый шаг` : "Первый доступный урок курса",
      action: "Начать урок",
    };
  }
  return {
    eyebrow: "СЛЕДУЮЩИЙ ШАГ",
    title: "Выбрать урок",
    detail: "Все доступные уроки — ниже",
    action: "Открыть первый доступный",
  };
}

function findCurrentLesson(root, id) {
  const buttons = [...root.querySelectorAll("#rail button.ms:not(:disabled)")];
  if (id) {
    const match = buttons.find((button) => {
      const marker = button.querySelector(".b")?.textContent?.trim();
      return marker === id || button.textContent.trim().startsWith(`${id} `);
    });
    if (match && !match.classList.contains("done")) return match;
  }
  return buttons.find((button) => !button.classList.contains("done")) || null;
}

function openCurrentLesson(root, id) {
  const button = findCurrentLesson(root, id);
  if (!button) return false;
  button.click();
  return true;
}

function installStyles(doc) {
  if (doc.getElementById("learning-panel-styles")) return;
  const style = doc.createElement("style");
  style.id = "learning-panel-styles";
  style.textContent = `
    .learning-panel{display:flex;align-items:center;justify-content:space-between;gap:18px;margin:0 0 16px;padding:16px 18px;border:1px solid var(--accent);border-radius:var(--r);background:var(--accent-soft)}
    .learning-panel h2{margin:2px 0 4px;font-size:1.05rem}.learning-panel p{margin:0}.learning-panel .learning-eyebrow{color:var(--accent-text);font-size:11px;font-weight:700;letter-spacing:.1em}.learning-panel .learning-detail{color:var(--text-3);font-size:14px}
    @media(max-width:600px){.learning-panel{align-items:stretch;flex-direction:column}.learning-panel .btn{width:100%}}
  `;
  doc.head.append(style);
}

export function enhanceTodayPage(doc = document) {
  const button = doc.querySelector("#pageView #tdGo");
  if (!button || button.textContent.includes("капстоун")) return false;
  const resume = getLearningResume();
  if (resume.kind === "resume") return false;
  const label = resume.kind === "start" ? "Начать урок →" : "Выбрать урок →";
  const eyebrow = doc.querySelector("#pageView .today-hero .eyebrow");
  let changed = false;
  if (button.textContent !== label) {
    button.textContent = label;
    changed = true;
  }
  if (resume.kind === "start" && eyebrow && eyebrow.textContent.trim() !== "Начать урок") {
    eyebrow.textContent = "Начать урок";
    changed = true;
  }
  if (resume.kind === "next" && button.dataset.learningFallback !== "lessons") {
    button.dataset.learningFallback = "lessons";
    button.onclick = () => { doc.defaultView.location.hash = "#/lessons"; };
    changed = true;
  }
  return changed;
}

export function enhanceLessonsPage(doc = document) {
  const rail = doc.querySelector("#pageView #rail");
  if (!rail || rail.parentElement.querySelector(`[${PANEL_MARK}]`)) return false;
  installStyles(doc);
  const copy = panelCopy(getLearningResume());
  const panel = doc.createElement("aside");
  panel.className = "learning-panel card";
  panel.setAttribute(PANEL_MARK, "lessons");
  panel.setAttribute("aria-label", copy.title);
  panel.innerHTML = '<div><p class="learning-eyebrow"></p><h2></h2><p class="learning-detail"></p></div><button class="btn primary" type="button" data-learning-current></button>';
  panel.querySelector(".learning-eyebrow").textContent = copy.eyebrow;
  panel.querySelector("h2").textContent = copy.title;
  panel.querySelector(".learning-detail").textContent = copy.detail;
  panel.querySelector("[data-learning-current]").textContent = copy.action;
  panel.querySelector("[data-learning-current]").addEventListener("click", () => {
    openCurrentLesson(doc, getLearningResume().id);
  });
  rail.insertAdjacentElement("beforebegin", panel);
  return true;
}

export function installLearningNavigation(win = window) {
  if (!win?.document || win.__toaLearningNavigationInstalled) return win.TOALearning;
  win.__toaLearningNavigationInstalled = true;
  const doc = win.document;
  const refresh = () => {
    if (doc.body?.dataset.route === "lessons") enhanceLessonsPage(doc);
    if (doc.body?.dataset.route === "today") enhanceTodayPage(doc);
  };
  win.addEventListener("hashchange", refresh);
  const app = doc.querySelector("#app") || doc.body;
  const observer = new win.MutationObserver(refresh);
  observer.observe(app, { childList: true, subtree: true });
  win.TOALearning = {
    ...(win.TOALearning || {}),
    getResume: () => getLearningResume(win.localStorage),
    enhanceLessons: () => enhanceLessonsPage(doc),
    enhanceToday: () => enhanceTodayPage(doc),
  };
  refresh();
  return win.TOALearning;
}

if (typeof window !== "undefined") installLearningNavigation(window);
