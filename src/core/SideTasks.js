import data from '../data/sidetasks.json';

export const SIDE_TASKS = data.tasks;
export const SIDE_PASS_PERCENT = data.passPercent;

export const tasksForRealm = (realmId) => SIDE_TASKS.filter((t) => t.realmId === realmId);

const doneMap = (save) => (save.progress.flags && save.progress.flags.sideTasks) || {};

export const isSideTaskDone = (save, id) => Boolean(doneMap(save)[id]?.done);

/** 'realm1:all' means every side task of that realm is done. Any other id is one task. */
export function sideTaskRuleMet(save, id) {
  const all = /^realm(\d):all$/.exec(id);
  if (all) {
    const list = tasksForRealm(Number(all[1]));
    return list.length > 0 && list.every((t) => isSideTaskDone(save, t.id));
  }
  return isSideTaskDone(save, id);
}

export function completeSideTask(save, id, percent, now = Date.now()) {
  const flags = save.progress.flags;
  const map = { ...(flags.sideTasks || {}) };
  const prior = map[id] || {};
  map[id] = { done: true, best: Math.max(prior.best || 0, percent), at: prior.at || now };
  flags.sideTasks = map;
  return !prior.done;
}

export function recordSideTaskAttempt(save, id, percent) {
  const flags = save.progress.flags;
  const map = { ...(flags.sideTasks || {}) };
  const prior = map[id] || {};
  map[id] = { ...prior, done: Boolean(prior.done), best: Math.max(prior.best || 0, percent) };
  flags.sideTasks = map;
}

export const sideTaskSummary = (save, realmId) => {
  const list = tasksForRealm(realmId);
  return { done: list.filter((t) => isSideTaskDone(save, t.id)).length, total: list.length };
};
