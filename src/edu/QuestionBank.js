import realm1 from '../data/content/questions/realm1.json';
import realm2 from '../data/content/questions/realm2.json';
import realm3 from '../data/content/questions/realm3.json';
import realm4 from '../data/content/questions/realm4.json';
import realm5 from '../data/content/questions/realm5.json';
import realm6 from '../data/content/questions/realm6.json';
import realm7 from '../data/content/questions/realm7.json';

export const BANKS = [realm1, realm2, realm3, realm4, realm5, realm6, realm7];
export const allQuestions = () => BANKS.flatMap((bank) => bank.questions);

export const TIME_LIMITS = { mcq: 20, tf: 15, id: 25, match: 45, short: 90 };
export const secondsFor = (question) => TIME_LIMITS[question.type] || 30;

function shuffle(list, random = Math.random) {
  const copy = [...list];
  for (let i = copy.length - 1; i > 0; i -= 1) {
    const j = Math.floor(random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

export function pickQuestions(pool, { realmIds = null, tag = null, difficulty = null, mode = 'standard', count = 8, random = Math.random } = {}) {
  let candidates = pool.filter((q) => (!realmIds || realmIds.includes(q.realmId)) && (!tag || (q.tags || []).includes(tag)));
  if (difficulty) candidates = candidates.filter((q) => q.difficulty === difficulty);
  if (mode === 'challenge') {
    const picks = [];
    [[1, Math.ceil(count * 0.35)], [2, Math.ceil(count * 0.4)], [3, count]].forEach(([level, quota]) => {
      const take = shuffle(candidates.filter((q) => q.difficulty === level && !picks.includes(q)), random).slice(0, Math.max(0, Math.min(quota, count - picks.length)));
      picks.push(...take);
    });
    return picks.sort((a, b) => a.difficulty - b.difficulty);
  }
  return shuffle(candidates, random).slice(0, count);
}

export const questionsForLesson = (realmId, tag = 'lessonCheck') => allQuestions().filter((q) => q.realmId === realmId && (q.tags || []).includes(tag));
