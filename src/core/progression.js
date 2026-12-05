export function portalState(id, save, minAccuracy = 0) {
  const done = save.progress.completedRealms;
  if (done.includes(id)) return 'complete';
  if (id === 1) return 'open';
  const passed = (n) => done.includes(n) && (save.progress.flags[`realm${n}`]?.accuracy ?? 100) >= minAccuracy;
  if (id === 7) return [1, 2, 3, 4, 5, 6].every(passed) ? 'open' : 'locked';
  return passed(id - 1) ? 'open' : 'locked';
}

export function lockedReason(id, save, minAccuracy = 0) {
  const done = save.progress.completedRealms;
  const need = id === 7 ? [1, 2, 3, 4, 5, 6].find((n) => !done.includes(n)) : id - 1;
  if (need && !done.includes(need)) return id === 7 ? `Restore Realm ${need} (and every realm before the Globe) first.` : `Restore Realm ${need} first.`;
  const flag = save.progress.flags[`realm${need}`];
  if (minAccuracy > 0 && flag && (flag.accuracy ?? 0) < minAccuracy) {
    return `Realm ${need} needs at least ${minAccuracy}% accuracy. Talk to its challenge character to practice again.`;
  }
  return 'This portal is sealed.';
}
