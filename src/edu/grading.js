export function normalize(text) {
  return String(text ?? '')
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^\p{L}\p{N}\s]/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function gradeAnswer(question, answer) {
  switch (question.type) {
    case 'mcq': {
      const correct = answer !== null && answer !== undefined && Number(answer) === question.answer;
      return { score: correct ? 1 : 0, correct };
    }
    case 'tf': {
      const correct = answer === question.answer;
      return { score: correct ? 1 : 0, correct };
    }
    case 'id': {
      const given = normalize(answer);
      const accepted = (question.accepted || [question.answer]).map(normalize);
      const correct = given.length > 0 && accepted.includes(given);
      return { score: correct ? 1 : 0, correct };
    }
    case 'match': {
      const total = question.pairs.length;
      const given = Array.isArray(answer) ? answer : [];
      const right = question.pairs.filter((_, i) => given[i] === i).length;
      return { score: total ? right / total : 0, correct: right === total };
    }
    case 'short': {
      const text = ` ${normalize(answer)} `;
      const groups = question.keywords || [];
      const hits = groups.filter((group) => group.some((word) => text.includes(` ${normalize(word)}`)) ).length;
      const score = groups.length ? hits / groups.length : 0;
      return { score, correct: score >= (question.passRatio ?? 0.66) };
    }
    default:
      return { score: 0, correct: false };
  }
}

export const percentOf = (points, total) => (total > 0 ? Math.round((points / total) * 100) : 0);

export function starsFor(percent, thresholds) {
  if (percent >= thresholds.three) return 3;
  if (percent >= thresholds.two) return 2;
  if (percent >= thresholds.one) return 1;
  return 0;
}
