import test from "node:test";
import assert from "node:assert/strict";
import {
  PROJECTS,
  projectTaskCompletion,
  readProjectWorld,
  resetProject,
  saveProjectWorld,
  summarizeProjectProgress,
} from "../../next/projects.js";

class MemoryStorage {
  #values = new Map();
  getItem(key) { return this.#values.has(key) ? this.#values.get(key) : null; }
  setItem(key, value) { this.#values.set(key, String(value)); }
  removeItem(key) { this.#values.delete(key); }
}

function worldFor(id = "linux") {
  return {
    toaProjectId: id,
    cwd: PROJECTS.find((project) => project.id === id)?.directory || "/home/devops/shop-linux",
    env: { HOME: "/home/devops" },
    fs: { type: "dir", children: {} },
    log: [],
  };
}

test("восстановление не принимает повреждённый JSON или мир другого проекта", () => {
  const storage = new MemoryStorage();
  storage.setItem("toa_project_world_v1:linux", "{broken");
  assert.equal(readProjectWorld("linux", storage), null);

  storage.setItem("toa_project_world_v1:linux", JSON.stringify(worldFor("services")));
  assert.equal(readProjectWorld("linux", storage), null);
});

test("неудачная запись не теряет рабочий мир внутри текущей вкладки", () => {
  const world = worldFor();
  const failingStorage = {
    getItem() { throw new Error("quota"); },
    setItem() { throw new Error("quota"); },
    removeItem() { throw new Error("quota"); },
  };

  assert.equal(saveProjectWorld(world, failingStorage), false);
  assert.deepEqual(readProjectWorld("linux", failingStorage), world);
});

test("сброс проекта удаляет его состояние без подтверждения только в явно тестовом режиме", () => {
  const storage = new MemoryStorage();
  globalThis.localStorage = storage;
  try {
    const world = worldFor();
    assert.equal(saveProjectWorld(world), true);
    assert.equal(resetProject("linux", { confirm: false }), true);
    assert.equal(readProjectWorld("linux"), null);
  } finally {
    delete globalThis.localStorage;
  }
});

test("проверка прогресса не засчитывает чужой или некорректный мир", () => {
  const project = PROJECTS.find((item) => item.id === "linux");
  const world = worldFor("services");
  world.log.push({ cmd: "pwd", code: 0 });
  assert.deepEqual(projectTaskCompletion(project, world), [false, false, false]);

  const invalidProject = { ...project, tasks: [{ ...project.tasks[0], pattern: "[" }] };
  assert.deepEqual(projectTaskCompletion(invalidProject, worldFor()), [false]);
});

test("сводка считает только строго подтверждённые review-флаги", () => {
  const progress = summarizeProjectProgress({ worlds: {}, reviews: { linux: "passed" } });
  assert.equal(progress.reviewsDone, 0);
  assert.equal(progress.topicsDone, 0);
});
