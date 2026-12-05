const STAGES = ['intro', 'gather', 'scroll', 'writing', 'reflect', 'done'];
const union = (a, b) => [...new Set([...a, ...b])];
const maxOf = (a, b) => Math.max(a ?? 0, b ?? 0);

function betterFlag(a, b) {
  if (!a) return b;
  if (!b) return a;
  const rank = (flag) => (typeof flag === 'object' && flag ? STAGES.indexOf(flag.stage) * 100 + (flag.details ? flag.details.length : 0) : 0);
  if (typeof a !== 'object' || typeof b !== 'object') return a || b;
  return rank(a) >= rank(b) ? a : b;
}

export function mergeSaves(a, b) {
  const aNewer = a.updatedAt >= b.updatedAt;
  const newer = aNewer ? a : b;
  const older = aNewer ? b : a;
  const out = structuredClone(newer);

  out.progress.completedRealms = union(a.progress.completedRealms, b.progress.completedRealms).sort((x, y) => x - y);
  out.progress.shards = union(a.progress.shards, b.progress.shards).sort((x, y) => x - y);
  const flagKeys = union(Object.keys(a.progress.flags), Object.keys(b.progress.flags));
  out.progress.flags = {};
  flagKeys.forEach((key) => {
    out.progress.flags[key] = structuredClone(betterFlag(a.progress.flags[key], b.progress.flags[key]));
  });
  out.progress.reflections = { ...older.progress.reflections, ...newer.progress.reflections };

  out.economy.xp = maxOf(a.economy.xp, b.economy.xp);
  out.economy.coins = newer.economy.coins;
  out.claimed = { ...a.claimed, ...b.claimed };
  out.bests = {};
  union(Object.keys(a.bests), Object.keys(b.bests)).forEach((key) => {
    const x = a.bests[key] || { xp: 0, coins: 0 };
    const y = b.bests[key] || { xp: 0, coins: 0 };
    out.bests[key] = { xp: maxOf(x.xp, y.xp), coins: maxOf(x.coins, y.coins) };
  });
  out.inventory.owned = union(a.inventory.owned, b.inventory.owned);
  out.achievements = {};
  union(Object.keys(a.achievements), Object.keys(b.achievements)).forEach((key) => {
    out.achievements[key] = Math.min(a.achievements[key] ?? Infinity, b.achievements[key] ?? Infinity);
  });

  out.activities = {};
  union(Object.keys(a.activities), Object.keys(b.activities)).forEach((key) => {
    const x = a.activities[key];
    const y = b.activities[key];
    if (!x || !y) {
      out.activities[key] = structuredClone(x || y);
      return;
    }
    const detailed = (x.attempts ?? 0) >= (y.attempts ?? 0) ? x : y;
    const latest = (x.lastAt ?? 0) >= (y.lastAt ?? 0) ? x : y;
    out.activities[key] = {
      ...structuredClone(detailed),
      attempts: maxOf(x.attempts, y.attempts),
      best: maxOf(x.best, y.best),
      passed: Boolean(x.passed || y.passed),
      lastAt: maxOf(x.lastAt, y.lastAt),
      last: latest.last
    };
  });

  out.lessons = {};
  union(Object.keys(a.lessons), Object.keys(b.lessons)).forEach((key) => {
    const x = a.lessons[key] || {};
    const y = b.lessons[key] || {};
    out.lessons[key] = { ...x, ...y, completed: Boolean(x.completed || y.completed), position: x.completed || y.completed ? 0 : maxOf(x.position, y.position) };
  });

  out.stats = {
    ...newer.stats,
    bestStreak: maxOf(a.stats.bestStreak, b.stats.bestStreak),
    duelsPlayed: maxOf(a.stats.duelsPlayed, b.stats.duelsPlayed),
    duelWins: maxOf(a.stats.duelWins, b.stats.duelWins),
    duelLosses: maxOf(a.stats.duelLosses, b.stats.duelLosses)
  };
  out.updatedAt = Math.max(a.updatedAt, b.updatedAt);
  out.revision = Math.max(a.revision, b.revision);
  return out;
}

const canon = (value) => {
  if (Array.isArray(value)) return `[${value.map(canon).join(',')}]`;
  if (value && typeof value === 'object') {
    return `{${Object.keys(value).sort().map((key) => `${JSON.stringify(key)}:${canon(value[key])}`).join(',')}}`;
  }
  return JSON.stringify(value);
};

export function sameContent(a, b) {
  const { updatedAt: ignoredA, revision: ignoredRevisionA, ...restA } = a;
  const { updatedAt: ignoredB, revision: ignoredRevisionB, ...restB } = b;
  return canon(restA) === canon(restB);
}
