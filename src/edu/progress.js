export function recordActivity(save, activityId, result, now = Date.now()) {
  const entry = save.activities[activityId] || { attempts: 0, best: 0, last: 0, passed: false, lastAt: 0, competencies: {} };
  entry.attempts += 1;
  entry.best = Math.max(entry.best, result.percent);
  entry.last = result.percent;
  entry.passed = entry.passed || Boolean(result.passed);
  entry.lastAt = now;
  Object.entries(result.byCompetency || {}).forEach(([id, stats]) => {
    const current = entry.competencies[id] || { correct: 0, total: 0 };
    current.correct += stats.correct;
    current.total += stats.total;
    entry.competencies[id] = current;
  });
  save.activities[activityId] = entry;
  return entry;
}

export function competencyReport(save, competencies) {
  const totals = {};
  Object.values(save.activities).forEach((activity) => {
    Object.entries(activity.competencies || {}).forEach(([id, stats]) => {
      const current = totals[id] || { correct: 0, total: 0 };
      current.correct += stats.correct;
      current.total += stats.total;
      totals[id] = current;
    });
  });
  return competencies.map((competency) => {
    const stats = totals[competency.id] || { correct: 0, total: 0 };
    return { ...competency, correct: stats.correct, total: stats.total, percent: stats.total ? Math.round((stats.correct / stats.total) * 100) : null };
  });
}

export function realmSummary(save, realmId) {
  const flag = save.progress.flags[`realm${realmId}`] || {};
  const prefix = `realm${realmId}:`;
  const activities = Object.entries(save.activities).filter(([id]) => id.startsWith(prefix) || id.startsWith(`practice:realm${realmId}`));
  return {
    completed: save.progress.completedRealms.includes(realmId),
    stage: flag.stage || 'intro',
    clues: Array.isArray(flag.details) ? flag.details.length : 0,
    accuracy: typeof flag.accuracy === 'number' ? flag.accuracy : null,
    activities: activities.length,
    attempts: activities.reduce((sum, [, a]) => sum + a.attempts, 0),
    bestActivity: activities.reduce((best, [, a]) => Math.max(best, a.best), 0)
  };
}

export function recordLesson(save, lessonId, patch) {
  save.lessons[lessonId] = { position: 0, completed: false, ...(save.lessons[lessonId] || {}), ...patch };
  return save.lessons[lessonId];
}
