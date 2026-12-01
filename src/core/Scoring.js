export function computeAccuracy(correct, total) {
  if (total <= 0) return 0;
  return Math.round((correct / total) * 100);
}

export function realmAccuracies(flags) {
  const result = {};
  for (let id = 1; id <= 7; id += 1) {
    const value = flags[`realm${id}`]?.accuracy;
    if (typeof value === 'number') result[id] = value;
  }
  return result;
}

export function overallAccuracy(flags) {
  const values = Object.values(realmAccuracies(flags));
  if (!values.length) return 0;
  return Math.round(values.reduce((sum, value) => sum + value, 0) / values.length);
}

export const MASTER_THRESHOLD = 80;
