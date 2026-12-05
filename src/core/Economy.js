import { SaveSystem } from './SaveSystem.js';
import * as Rewards from './Rewards.js';
import { recordActivity, recordLesson } from '../edu/progress.js';
import { allQuestions } from '../edu/QuestionBank.js';
import { recordActivityResult } from '../online/Records.js';
import achievementData from '../data/achievements.json';
import scoring from '../data/content/scoring.json';

const listeners = new Set();
const emit = (event) => listeners.forEach((listener) => listener(event));

const pad = (n) => String(n).padStart(2, '0');
export function todayString(date = new Date()) {
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

function mutate(label, change) {
  let result = null;
  let newly = [];
  const saved = SaveSystem.update((save) => {
    result = change(save);
    newly = Rewards.evaluateAchievements(save, achievementData.achievements);
  });
  if (!saved) return { result: null, newly: [], ok: false };
  if (result && result.granted) emit({ type: 'reward', xp: result.xp, coins: result.coins, label });
  if (result && result.leveledUp) emit({ type: 'levelup', level: result.level });
  newly.forEach((achievement) => emit({ type: 'achievement', achievement }));
  emit({ type: 'changed' });
  return { result, newly, ok: true };
}

const scaled = (percent, max) => Math.round((Math.max(0, Math.min(100, percent)) / 100) * max);

let questionMap = null;
const questionIndex = () => questionMap || (questionMap = new Map(allQuestions().map((q) => [q.id, q])));

export const Economy = {
  scoring,
  achievements: achievementData.achievements,

  on(listener) {
    listeners.add(listener);
    return () => listeners.delete(listener);
  },

  snapshot() {
    const save = SaveSystem.load();
    if (!save) return null;
    const progress = Rewards.xpProgress(save.economy.xp);
    return {
      name: save.profile.name,
      level: progress.level,
      ratio: progress.ratio,
      into: progress.into,
      needed: progress.needed,
      xp: save.economy.xp,
      coins: save.economy.coins,
      streak: save.stats.streak
    };
  },

  grantOnce(key, amounts, label) {
    return mutate(label, (save) => Rewards.grant(save, key, amounts));
  },

  grantBest(key, amounts, label) {
    return mutate(label, (save) => Rewards.grantBest(save, key, amounts));
  },

  rewardForPercent(key, percent, kind, label) {
    return this.grantBest(
      key,
      { xp: scaled(percent, scoring.xp[`${kind}Max`]), coins: scaled(percent, scoring.coins[`${kind}Max`]) },
      label
    );
  },

  recordActivity(activityId, result) {
    recordActivityResult(activityId, result, (id) => questionIndex().get(id));
    return mutate('Activity', (save) => {
      recordActivity(save, activityId, result);
      return { granted: false };
    });
  },

  recordLesson(lessonId, patch) {
    return mutate('Lesson', (save) => {
      recordLesson(save, lessonId, patch);
      return { granted: false };
    });
  },

  playToday() {
    const today = todayString();
    return mutate('Daily visit', (save) => {
      if (!Rewards.recordPlay(save, today)) return { granted: false };
      return Rewards.grant(save, `daily:${today}`, { xp: scoring.xp.dailyPlay, coins: scoring.coins.dailyPlay });
    });
  },

  recordDuel({ won, played = true }) {
    return mutate('Knowledge Duel', (save) => {
      if (played) save.stats.duelsPlayed += 1;
      if (won) save.stats.duelWins += 1;
      else save.stats.duelLosses += 1;
      return { granted: false };
    });
  },

  buy(item) {
    let outcome = { ok: false, reason: 'error' };
    mutate('Purchase', (save) => {
      outcome = Rewards.buyItem(save, item);
      return { granted: false };
    });
    return outcome;
  },

  equip(item) {
    let ok = false;
    mutate('Equip', (save) => {
      ok = Rewards.equipItem(save, item);
      return { granted: false };
    });
    return ok;
  },

  setColor(key, value) {
    mutate('Color', (save) => {
      save.appearance[key] = value;
      return { granted: false };
    });
  },

  setProfile({ name, pronouns }) {
    mutate('Profile', (save) => {
      if (name) save.profile.name = name;
      if (pronouns !== undefined) save.profile.pronouns = pronouns;
      return { granted: false };
    });
  }
};
