const TYPES = ['mcq', 'tf', 'id', 'match', 'short'];

export function validateQuestion(question, competencyIds = null) {
  const errors = [];
  const fail = (message) => errors.push(`${question.id || '(no id)'}: ${message}`);
  if (!question.id) fail('missing id');
  if (!TYPES.includes(question.type)) fail(`unknown type ${question.type}`);
  if (!question.prompt || !String(question.prompt).trim()) fail('missing prompt');
  if (![1, 2, 3].includes(question.difficulty)) fail('difficulty must be 1, 2, or 3');
  if (!question.explanation) fail('missing explanation');
  if (competencyIds && !competencyIds.includes(question.competencyId)) fail(`unknown competency ${question.competencyId}`);
  if (question.type === 'mcq') {
    if (!Array.isArray(question.options) || question.options.length < 2) fail('needs at least 2 options');
    else if (!Number.isInteger(question.answer) || question.answer < 0 || question.answer >= question.options.length) fail('answer index out of range');
  }
  if (question.type === 'tf' && typeof question.answer !== 'boolean') fail('answer must be true or false');
  if (question.type === 'id' && (!Array.isArray(question.accepted) || !question.accepted.length)) fail('needs accepted answers');
  if (question.type === 'match' && (!Array.isArray(question.pairs) || question.pairs.length < 2)) fail('needs at least 2 pairs');
  if (question.type === 'short' && (!Array.isArray(question.keywords) || !question.keywords.length)) fail('needs keyword groups');
  return errors;
}

export function validateBank(bank, competencyIds = null) {
  const errors = [];
  const seen = new Set();
  if (!bank || !Array.isArray(bank.questions)) return ['bank has no questions array'];
  bank.questions.forEach((question) => {
    if (seen.has(question.id)) errors.push(`${question.id}: duplicate id`);
    seen.add(question.id);
    errors.push(...validateQuestion(question, competencyIds));
  });
  return errors;
}
