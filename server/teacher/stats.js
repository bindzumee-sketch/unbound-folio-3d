// Pure statistics for the Data Center. No DOM, no Node-only APIs, so the same
// file runs in the server (CSV export, tests) and in the browser dashboard.
// Every figure is computed from recorded events. Nothing is invented:
// "no data" is null, and null is never treated as a zero score.

export const REALM_IDS = [1, 2, 3, 4, 5, 6, 7];
export const REALM_NAMES = {
  1: 'Stratford (Setting)',
  2: 'Verona (Dialogue)',
  3: 'The Heath (Character)',
  4: 'Venice (Rhetoric)',
  5: 'Arden (Plot)',
  6: 'Elsinore (Drama)',
  7: 'The Globe (Synthesis)'
};

const num = (v) => (typeof v === 'number' && Number.isFinite(v) ? v : null);
const pct = (part, whole) => (whole > 0 ? Math.round((part / whole) * 100) : null);
const mean = (list) => (list.length ? Math.round(list.reduce((a, b) => a + b, 0) / list.length) : null);

/** Remove duplicate events (same eventId) so a retried upload is never counted twice. */
export function dedupe(events) {
  const seen = new Set();
  return events.filter((e) => {
    if (!e || !e.eventId || seen.has(e.eventId)) return false;
    seen.add(e.eventId);
    return true;
  });
}

export function dayKey(ms) {
  const d = new Date(ms);
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}-${String(d.getUTCDate()).padStart(2, '0')}`;
}

/** Performance level of an accuracy figure against the mastery threshold. */
export function levelOf(accuracy, threshold = 80) {
  if (accuracy === null || accuracy === undefined) return 'none';
  if (accuracy >= threshold) return 'mastery';
  if (accuracy >= 60) return 'developing';
  return 'support';
}

export function filterEvents(events, { player, realm, activity, from, to, session } = {}) {
  return events.filter((e) => {
    if (player && e.playerId !== player) return false;
    if (realm && Number(e.realmId) !== Number(realm)) return false;
    if (activity && e.activityId !== activity) return false;
    if (session && e.sessionId !== session) return false;
    if (from && e.at < from) return false;
    if (to && e.at > to) return false;
    return true;
  });
}

/** Per-student summary from that student's events. */
export function summarizeStudent(student, events, threshold = 80) {
  const mine = events.filter((e) => e.playerId === student.playerId);
  const answers = mine.filter((e) => e.type === 'answer');
  const realms = {};
  REALM_IDS.forEach((id) => {
    const inRealm = mine.filter((e) => Number(e.realmId) === id);
    const ans = inRealm.filter((e) => e.type === 'answer');
    const correct = ans.filter((e) => e.correct === true).length;
    const realmEvents = inRealm.filter((e) => e.type === 'realm').sort((a, b) => a.at - b.at);
    const activities = inRealm.filter((e) => e.type === 'activity').sort((a, b) => a.at - b.at);
    const scored = activities.map((e) => num(e.percent)).filter((v) => v !== null);
    const lessonIds = new Set(inRealm.filter((e) => e.type === 'lesson' && e.completed === true).map((e) => e.activityId));
    const sideTaskIds = new Set(inRealm.filter((e) => e.type === 'sidetask' && e.completed === true).map((e) => e.activityId));
    const clueIds = new Set(inRealm.filter((e) => e.type === 'clue').map((e) => e.activityId));
    const lastRealm = realmEvents[realmEvents.length - 1];
    const accuracy = lastRealm && num(lastRealm.percent) !== null ? lastRealm.percent : null;
    realms[id] = {
      answered: ans.length,
      correct,
      incorrect: ans.length - correct,
      answerAccuracy: pct(correct, ans.length),
      realmAccuracy: accuracy,
      bestActivity: scored.length ? Math.max(...scored) : null,
      lastActivity: scored.length ? scored[scored.length - 1] : null,
      attempts: activities.length,
      lessons: lessonIds.size,
      sideTasks: sideTaskIds.size,
      clues: clueIds.size,
      completed: realmEvents.some((e) => e.completed === true),
      completedAt: (realmEvents.find((e) => e.completed === true) || {}).at || null,
      needsImprovement: accuracy !== null && accuracy < threshold
    };
  });
  const correctTotal = answers.filter((e) => e.correct === true).length;
  const realmScores = REALM_IDS.map((id) => realms[id].realmAccuracy).filter((v) => v !== null);
  const overall = mean(realmScores);
  const completedRealms = REALM_IDS.filter((id) => realms[id].completed);
  const times = answers.map((e) => num(e.durationMs)).filter((v) => v !== null);
  const sorted = [...mine].sort((a, b) => a.at - b.at);
  return {
    playerId: student.playerId,
    realms,
    answered: answers.length,
    correct: correctTotal,
    incorrect: answers.length - correctTotal,
    accuracy: pct(correctTotal, answers.length),
    overallScore: overall,
    level: levelOf(overall, threshold),
    completedRealms,
    completionPercent: Math.round((completedRealms.length / REALM_IDS.length) * 100),
    currentRealm: (sorted.length && sorted[sorted.length - 1].realmId) || null,
    lessonsCompleted: REALM_IDS.reduce((s, id) => s + realms[id].lessons, 0),
    sideTasksCompleted: REALM_IDS.reduce((s, id) => s + realms[id].sideTasks, 0),
    cluesFound: REALM_IDS.reduce((s, id) => s + realms[id].clues, 0),
    avgAnswerSeconds: times.length ? Math.round(times.reduce((a, b) => a + b, 0) / times.length / 100) / 10 : null,
    firstSeen: sorted.length ? sorted[0].at : null,
    lastSeen: sorted.length ? sorted[sorted.length - 1].at : null,
    improvement: realmScores.length ? REALM_IDS.filter((id) => realms[id].needsImprovement) : [],
    xp: sorted.some((e) => e.type === 'reward') ? sorted.filter((e) => e.type === 'reward').reduce((s, e) => s + (num(e.xp) || 0), 0) : null
  };
}

/** Class-wide aggregates used by the charts. `students` should be approved students. */
export function summarizeClass(students, events, threshold = 80) {
  const clean = dedupe(events);
  const perStudent = students.map((s) => summarizeStudent(s, clean, threshold));
  const realms = REALM_IDS.map((id) => {
    const scores = perStudent.map((p) => p.realms[id].realmAccuracy).filter((v) => v !== null);
    const answered = perStudent.reduce((s, p) => s + p.realms[id].answered, 0);
    const correct = perStudent.reduce((s, p) => s + p.realms[id].correct, 0);
    const completed = perStudent.filter((p) => p.realms[id].completed).length;
    return {
      realmId: id,
      name: REALM_NAMES[id],
      students: perStudent.length,
      reporting: scores.length,
      averageScore: mean(scores),
      answered,
      correct,
      incorrect: answered - correct,
      answerAccuracy: pct(correct, answered),
      completed,
      completionRate: pct(completed, perStudent.length)
    };
  });
  const buckets = [
    { label: '0-39%', min: 0, max: 39, count: 0 },
    { label: '40-59%', min: 40, max: 59, count: 0 },
    { label: '60-79%', min: 60, max: 79, count: 0 },
    { label: '80-100%', min: 80, max: 100, count: 0 }
  ];
  perStudent.forEach((p) => {
    if (p.overallScore === null) return;
    const bucket = buckets.find((b) => p.overallScore >= b.min && p.overallScore <= b.max);
    if (bucket) bucket.count += 1;
  });
  const byDay = new Map();
  clean.filter((e) => e.type === 'answer').forEach((e) => {
    const key = dayKey(e.at);
    const row = byDay.get(key) || { day: key, answered: 0, correct: 0 };
    row.answered += 1;
    if (e.correct === true) row.correct += 1;
    byDay.set(key, row);
  });
  const trend = [...byDay.values()].sort((a, b) => (a.day < b.day ? -1 : 1)).map((r) => ({ ...r, accuracy: pct(r.correct, r.answered) }));
  const totalAnswered = perStudent.reduce((s, p) => s + p.answered, 0);
  const totalCorrect = perStudent.reduce((s, p) => s + p.correct, 0);
  return {
    threshold,
    students: perStudent.length,
    studentsWithData: perStudent.filter((p) => p.answered > 0 || p.completedRealms.length > 0).length,
    totalAnswered,
    totalCorrect,
    totalIncorrect: totalAnswered - totalCorrect,
    overallAccuracy: pct(totalCorrect, totalAnswered),
    averageCompletion: mean(perStudent.map((p) => p.completionPercent)),
    realms,
    distribution: buckets,
    trend,
    perStudent
  };
}

/** Question-level analysis: which items are hardest for the class. */
export function summarizeQuestions(events) {
  const map = new Map();
  dedupe(events).filter((e) => e.type === 'answer' && e.questionId).forEach((e) => {
    const row = map.get(e.questionId) || { questionId: e.questionId, realmId: e.realmId, prompt: e.prompt || '', answered: 0, correct: 0 };
    row.answered += 1;
    if (e.correct === true) row.correct += 1;
    map.set(e.questionId, row);
  });
  return [...map.values()].map((r) => ({ ...r, accuracy: pct(r.correct, r.answered) })).sort((a, b) => (a.accuracy ?? 101) - (b.accuracy ?? 101));
}

// ---- CSV ----
export function csvCell(value) {
  let text = value === null || value === undefined ? '' : String(value);
  // Neutralise spreadsheet formula injection from student-typed text.
  if (/^[=+\-@\t\r]/.test(text)) text = `'${text}`;
  return /[",\n\r]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

export function toCsv(columns, rows) {
  const head = columns.map((c) => csvCell(c.label)).join(',');
  const body = rows.map((row) => columns.map((c) => csvCell(typeof c.value === 'function' ? c.value(row) : row[c.key])).join(','));
  return [head, ...body].join('\r\n') + '\r\n';
}

const iso = (ms) => (ms ? new Date(ms).toISOString() : '');

export function studentsCsv(students, events, threshold = 80) {
  const clean = dedupe(events);
  const rows = students.map((s) => ({ s, p: summarizeStudent(s, clean, threshold) }));
  const columns = [
    { label: 'Player ID', value: (r) => r.s.playerId },
    { label: 'Last name', value: (r) => r.s.lastName },
    { label: 'First name', value: (r) => r.s.firstName },
    { label: 'Middle name', value: (r) => r.s.middleName },
    { label: 'Approval status', value: (r) => r.s.status },
    { label: 'Requested at (UTC)', value: (r) => iso(r.s.requestedAt) },
    { label: 'Current realm', value: (r) => r.p.currentRealm },
    { label: 'Completed realms', value: (r) => r.p.completedRealms.join(' ') },
    { label: 'Completion %', value: (r) => r.p.completionPercent },
    { label: 'Overall score %', value: (r) => r.p.overallScore },
    { label: 'Performance level', value: (r) => r.p.level },
    { label: 'Questions answered', value: (r) => r.p.answered },
    { label: 'Correct', value: (r) => r.p.correct },
    { label: 'Incorrect', value: (r) => r.p.incorrect },
    { label: 'Answer accuracy %', value: (r) => r.p.accuracy },
    { label: 'Lessons completed', value: (r) => r.p.lessonsCompleted },
    { label: 'Side tasks completed', value: (r) => r.p.sideTasksCompleted },
    { label: 'Realms needing improvement', value: (r) => r.p.improvement.join(' ') },
    { label: 'First seen (UTC)', value: (r) => iso(r.p.firstSeen) },
    { label: 'Last seen (UTC)', value: (r) => iso(r.p.lastSeen) }
  ];
  return toCsv(columns, rows);
}

export function eventsCsv(students, events) {
  const names = new Map(students.map((s) => [s.playerId, s]));
  const columns = [
    { label: 'Event ID', key: 'eventId' },
    { label: 'Time (UTC)', value: (e) => iso(e.at) },
    { label: 'Player ID', key: 'playerId' },
    { label: 'Last name', value: (e) => (names.get(e.playerId) || {}).lastName },
    { label: 'First name', value: (e) => (names.get(e.playerId) || {}).firstName },
    { label: 'Session', key: 'sessionId' },
    { label: 'Type', key: 'type' },
    { label: 'Realm', key: 'realmId' },
    { label: 'Activity', key: 'activityId' },
    { label: 'Question ID', key: 'questionId' },
    { label: 'Question type', key: 'questionType' },
    { label: 'Question', key: 'prompt' },
    { label: 'Student answer', key: 'answer' },
    { label: 'Correct answer', key: 'correctAnswer' },
    { label: 'Correct', value: (e) => (e.correct === true ? 'yes' : e.correct === false ? 'no' : '') },
    { label: 'Score (0-1)', key: 'score' },
    { label: 'Percent', key: 'percent' },
    { label: 'Attempt', key: 'attempt' },
    { label: 'Duration (s)', value: (e) => (typeof e.durationMs === 'number' ? Math.round(e.durationMs / 100) / 10 : '') }
  ];
  return toCsv(columns, [...dedupe(events)].sort((a, b) => a.at - b.at));
}
