import { sideTaskRuleMet } from './SideTasks.js';
export const xpForLevel = (level) => 50 * level * (level - 1);

export function levelForXp(xp) {
  let level = 1;
  while (xp >= xpForLevel(level + 1)) level += 1;
  return level;
}

export function xpProgress(xp) {
  const level = levelForXp(xp);
  const start = xpForLevel(level);
  const end = xpForLevel(level + 1);
  return { level, into: xp - start, needed: end - start, ratio: (xp - start) / (end - start) };
}

function applyGrant(save, xp, coins) {
  const before = levelForXp(save.economy.xp);
  save.economy.xp += xp;
  save.economy.coins += coins;
  const after = levelForXp(save.economy.xp);
  return { granted: xp > 0 || coins > 0, xp, coins, leveledUp: after > before, level: after };
}

export function grant(save, key, { xp = 0, coins = 0 } = {}) {
  if (key) {
    if (save.claimed[key]) return { granted: false, xp: 0, coins: 0, leveledUp: false, level: levelForXp(save.economy.xp) };
    save.claimed[key] = true;
  }
  return applyGrant(save, Math.max(0, Math.round(xp)), Math.max(0, Math.round(coins)));
}

export function grantBest(save, key, { xp = 0, coins = 0 } = {}) {
  const previous = save.bests[key] || { xp: 0, coins: 0 };
  const nextXp = Math.max(previous.xp, Math.round(xp));
  const nextCoins = Math.max(previous.coins, Math.round(coins));
  save.bests[key] = { xp: nextXp, coins: nextCoins };
  return applyGrant(save, nextXp - previous.xp, nextCoins - previous.coins);
}

export function recordPlay(save, today) {
  const stats = save.stats;
  if (stats.lastPlayDate === today) return false;
  const previous = new Date(`${stats.lastPlayDate}T00:00:00`);
  const current = new Date(`${today}T00:00:00`);
  const gap = Number.isNaN(previous.getTime()) ? Infinity : Math.round((current - previous) / 86400000);
  stats.streak = gap === 1 ? stats.streak + 1 : 1;
  stats.bestStreak = Math.max(stats.bestStreak, stats.streak);
  stats.lastPlayDate = today;
  return true;
}

export function isItemUnlocked(save, item) {
  const rule = item.unlock;
  if (!rule || rule.type === 'free') return true;
  if (save.inventory.owned.includes(item.id)) return true;
  switch (rule.type) {
    case 'level':
      return levelForXp(save.economy.xp) >= rule.value;
    case 'realm':
      return save.progress.completedRealms.includes(rule.value);
    case 'achievement':
      return Boolean(save.achievements[rule.id]);
    case 'sidetask':
      return sideTaskRuleMet(save, rule.id);
    default:
      return false;
  }
}

export function grantItem(save, itemId) {
  if (!save.inventory.owned.includes(itemId)) {
    save.inventory.owned.push(itemId);
    return true;
  }
  return false;
}

export function unlockText(item, achievementNames = {}) {
  const rule = item.unlock || { type: 'free' };
  switch (rule.type) {
    case 'level':
      return `Reach level ${rule.value}`;
    case 'realm':
      return `Restore Realm ${rule.value}`;
    case 'achievement':
      return `Achievement: ${achievementNames[rule.id] || rule.id}`;
    case 'sidetask':
      return rule.label || 'Complete a side task';
    case 'coins':
      return `${rule.price} coins`;
    default:
      return 'Available';
  }
}

export function buyItem(save, item) {
  if (isItemUnlocked(save, item)) return { ok: false, reason: 'owned' };
  if (!item.unlock || item.unlock.type !== 'coins') return { ok: false, reason: 'locked' };
  if (save.economy.coins < item.unlock.price) return { ok: false, reason: 'insufficient' };
  save.economy.coins -= item.unlock.price;
  save.inventory.owned.push(item.id);
  return { ok: true };
}

export function equipItem(save, item) {
  if (!isItemUnlocked(save, item)) return false;
  save.appearance[item.slot] = item.id;
  return true;
}

function cluesCollected(save) {
  return Object.entries(save.progress.flags)
    .filter(([key]) => /^realm\d$/.test(key))
    .reduce((sum, [, flag]) => sum + (Array.isArray(flag?.details) ? flag.details.length : 0), 0);
}

function conditionMet(save, condition) {
  const activities = Object.values(save.activities);
  switch (condition.type) {
    case 'cluesCollected':
      return cluesCollected(save) >= condition.value;
    case 'realmsCompleted':
      return save.progress.completedRealms.length >= condition.value;
    case 'perfectActivity':
      return activities.some((a) => a.best >= 100);
    case 'lessonsCompleted':
      return Object.values(save.lessons).filter((l) => l.completed).length >= condition.value;
    case 'activitiesCompleted':
      return activities.filter((a) => a.attempts > 0).length >= condition.value;
    case 'level':
      return levelForXp(save.economy.xp) >= condition.value;
    case 'streak':
      return save.stats.bestStreak >= condition.value;
    case 'duelWins':
      return save.stats.duelWins >= condition.value;
    default:
      return false;
  }
}

export function evaluateAchievements(save, achievements, now = Date.now()) {
  const unlocked = [];
  for (let pass = 0; pass < 3; pass += 1) {
    let found = false;
    achievements.forEach((achievement) => {
      if (save.achievements[achievement.id] || !conditionMet(save, achievement.condition)) return;
      save.achievements[achievement.id] = now;
      grant(save, `ach:${achievement.id}`, { xp: achievement.xp, coins: achievement.coins });
      unlocked.push(achievement);
      found = true;
    });
    if (!found) break;
  }
  return unlocked;
}
