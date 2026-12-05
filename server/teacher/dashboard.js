import { REALM_IDS, REALM_NAMES, levelOf, summarizeStudent, dedupe } from '/teacher/stats.js';

const $ = (id) => document.getElementById(id);
const state = { token: sessionStorage.getItem('uf-teacher-token') || '', tab: 'requests', data: null, filters: {}, threshold: 80, students: [], counts: {} };

// Safe element builder: student text is only ever inserted with textContent.
function h(tag, attrs = {}, ...children) {
  const node = document.createElement(tag);
  Object.entries(attrs).forEach(([k, v]) => {
    if (k === 'class') node.className = v;
    else if (k.startsWith('on')) node.addEventListener(k.slice(2), v);
    else if (v !== false && v !== null && v !== undefined) node.setAttribute(k, v === true ? '' : v);
  });
  children.flat().forEach((c) => {
    if (c === null || c === undefined || c === false) return;
    node.append(c instanceof Node ? c : document.createTextNode(String(c)));
  });
  return node;
}
const svgNS = 'http://www.w3.org/2000/svg';
function s(tag, attrs = {}, ...children) {
  const node = document.createElementNS(svgNS, tag);
  Object.entries(attrs).forEach(([k, v]) => node.setAttribute(k, v));
  children.flat().forEach((c) => c !== null && c !== undefined && node.append(c instanceof Node ? c : document.createTextNode(String(c))));
  return node;
}

async function api(path, { method = 'GET', body } = {}) {
  const response = await fetch(path, { method, headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${state.token}` }, body: body ? JSON.stringify(body) : undefined });
  if (response.status === 401) {
    signOut();
    throw new Error('Please sign in again.');
  }
  const json = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(json.error || `Request failed (${response.status})`);
  return json;
}

function signOut() {
  clearInterval(liveTimer);
  liveTimer = 0;
  state.token = '';
  sessionStorage.removeItem('uf-teacher-token');
  $('app').classList.add('hidden');
  $('login').classList.remove('hidden');
  $('logout').classList.add('hidden');
  $('who').textContent = '';
}

async function login() {
  $('loginError').textContent = '';
  const response = await fetch('/api/teacher/login', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ password: $('password').value }) });
  const json = await response.json().catch(() => ({}));
  if (!response.ok) {
    $('loginError').textContent = { 'bad-password': 'That password is not correct.', 'teacher-not-configured': 'The server has no TEACHER_PASSWORD set yet.', 'too-many-attempts': 'Too many attempts. Wait a minute and try again.' }[json.error] || 'Could not sign in.';
    return;
  }
  $('password').value = '';
  state.token = json.token;
  sessionStorage.setItem('uf-teacher-token', json.token);
  start();
}

const fmt = (v, suffix = '') => (v === null || v === undefined ? 'No data' : `${v}${suffix}`);
const when = (ms) => (ms ? new Date(ms).toLocaleString() : 'No data');
const pill = (status, text) => h('span', { class: `pill ${status}` }, text || status);

function qs(extra = {}) {
  const f = { ...state.filters, ...extra };
  const p = new URLSearchParams();
  Object.entries(f).forEach(([k, v]) => v !== undefined && v !== '' && p.set(k, v));
  return p.toString();
}

async function loadAll() {
  const [list, records, settings] = await Promise.all([api('/api/teacher/students'), api(`/api/teacher/records?${qs()}`), api('/api/teacher/settings')]);
  state.students = list.students;
  state.counts = list.counts;
  state.data = records;
  state.threshold = settings.masteryThreshold;
}

const TABS = [['requests', 'Play requests'], ['students', 'Student records'], ['analytics', 'Statistics and graphs'], ['answers', 'Assessment records'], ['settings', 'Settings and export']];

function renderTabs() {
  const tabs = $('tabs');
  tabs.replaceChildren(...TABS.map(([id, label]) => h('button', { role: 'tab', 'aria-selected': String(state.tab === id), onclick: () => { state.tab = id; render(); } }, label)));
}

async function render() {
  renderTabs();
  const panel = $('panel');
  try {
    await loadAll();
  } catch (error) {
    panel.replaceChildren(h('p', { class: 'error' }, error.message));
    return;
  }
  const view = { requests: viewRequests, students: viewStudents, analytics: viewAnalytics, answers: viewAnswers, settings: viewSettings }[state.tab];
  panel.replaceChildren(view());
}

// ---------- Requests ----------
async function decide(student, decision) {
  const verbs = { approve: 'accept', reject: 'reject', revoke: 'revoke access for', reset: 'return to pending' };
  if (!confirm(`Are you sure you want to ${verbs[decision]} ${student.fullName}?`)) return;
  try {
    await api(`/api/teacher/students/${encodeURIComponent(student.playerId)}/decision`, { method: 'POST', body: { decision } });
    render();
  } catch (error) {
    alert(error.message);
  }
}

function requestTable(list, actions) {
  if (!list.length) return h('p', { class: 'muted' }, 'None.');
  return h('div', { class: 'scroll' }, h('table', {},
    h('thead', {}, h('tr', {}, ['Student', 'Player ID', 'Requested', 'Status', 'Actions'].map((t) => h('th', {}, t)))),
    h('tbody', {}, list.map((st) => h('tr', {},
      h('td', {}, h('strong', {}, `${st.lastName}, ${st.firstName} ${st.middleName}`), st.possibleDuplicateOf ? h('div', { class: 'muted' }, 'Same name as another request: check for a duplicate.') : null),
      h('td', { class: 'muted' }, st.playerId.slice(0, 12)),
      h('td', {}, when(st.requestedAt)),
      h('td', {}, pill(st.status)),
      h('td', {}, actions(st)))))));
}

function viewRequests() {
  const by = (status) => state.students.filter((x) => x.status === status);
  const btn = (label, cls, st, decision) => h('button', { class: cls, onclick: () => decide(st, decision) }, label);
  return h('div', {},
    h('div', { class: 'card' }, h('h2', {}, `Pending requests (${by('pending').length})`), h('p', { class: 'muted' }, 'Students cannot start monitored play until you accept them.'),
      requestTable(by('pending'), (st) => [btn('Accept', 'good', st, 'approve'), ' ', btn('Reject', 'bad', st, 'reject')])),
    h('div', { class: 'card' }, h('h2', {}, `Approved players (${by('approved').length})`),
      requestTable(by('approved'), (st) => btn('Revoke access', 'bad', st, 'revoke'))),
    h('div', { class: 'card' }, h('h2', {}, `Rejected or revoked (${by('rejected').length + by('revoked').length})`),
      requestTable([...by('rejected'), ...by('revoked')], (st) => [btn('Accept', 'good', st, 'approve'), ' ', btn('Back to pending', '', st, 'reset')])));
}

// ---------- Filters ----------
function filterBar(showLevel = true) {
  const approved = state.students.filter((x) => x.status === 'approved');
  const sessions = [...new Set(state.data.events.map((e) => e.sessionId).filter(Boolean))];
  const activities = [...new Set(state.data.events.map((e) => e.activityId).filter(Boolean))].sort();
  const set = (key) => (event) => { state.filters[key] = event.target.value; };
  const dateVal = (ms) => (ms ? new Date(Number(ms)).toISOString().slice(0, 10) : '');
  const opt = (value, label, current) => h('option', { value, selected: String(current ?? '') === String(value) }, label);
  return h('div', { class: 'card' }, h('div', { class: 'filters' },
    h('label', {}, 'Student', h('select', { onchange: set('player') }, opt('', 'All students', state.filters.player), approved.map((x) => opt(x.playerId, `${x.lastName}, ${x.firstName}`, state.filters.player)))),
    h('label', {}, 'Realm', h('select', { onchange: set('realm') }, opt('', 'All realms', state.filters.realm), REALM_IDS.map((id) => opt(id, REALM_NAMES[id], state.filters.realm)))),
    h('label', {}, 'Activity', h('select', { onchange: set('activity') }, opt('', 'All activities', state.filters.activity), activities.map((a) => opt(a, a, state.filters.activity)))),
    h('label', {}, 'From date', h('input', { type: 'date', value: dateVal(state.filters.from), onchange: (e) => { state.filters.from = e.target.value ? new Date(`${e.target.value}T00:00:00`).getTime() : ''; } })),
    h('label', {}, 'To date', h('input', { type: 'date', value: dateVal(state.filters.to), onchange: (e) => { state.filters.to = e.target.value ? new Date(`${e.target.value}T23:59:59`).getTime() : ''; } })),
    h('label', {}, 'Session', h('select', { onchange: set('session') }, opt('', 'All sessions', state.filters.session), sessions.map((x) => opt(x, x.slice(0, 10), state.filters.session)))),
    showLevel ? h('label', {}, 'Performance level', h('select', { onchange: set('level') }, opt('', 'All levels', state.filters.level), opt('mastery', `Mastery (${state.threshold}%+)`, state.filters.level), opt('developing', 'Developing (60-79%)', state.filters.level), opt('support', 'Needs support (<60%)', state.filters.level), opt('none', 'No data yet', state.filters.level))) : null,
    h('button', { class: 'primary', onclick: render }, 'Apply filters'),
    h('button', { onclick: () => { state.filters = {}; render(); } }, 'Clear')));
}

// ---------- Charts ----------
function chartBars(title, rows, { max = 100, suffix = '%', color = '#3d2466' } = {}) {
  const w = 560, rowH = 26, left = 150, h2 = rows.length * rowH + 10;
  const svg = s('svg', { viewBox: `0 0 ${w} ${h2}`, width: '100%', role: 'img', 'aria-label': title });
  rows.forEach((r, i) => {
    const y = i * rowH + 4;
    svg.append(s('text', { x: 0, y: y + 15 }, r.label.length > 22 ? `${r.label.slice(0, 21)}...` : r.label));
    svg.append(s('rect', { x: left, y, width: w - left - 50, height: 18, fill: '#eee4cf', rx: 3 }));
    if (r.value !== null && r.value !== undefined) svg.append(s('rect', { x: left, y, width: Math.max(2, ((w - left - 50) * r.value) / max), height: 18, fill: r.color || color, rx: 3 }));
    svg.append(s('text', { x: w - 46, y: y + 14 }, r.value === null || r.value === undefined ? 'No data' : `${r.value}${suffix}`));
  });
  return h('div', {}, h('h3', {}, title), svg);
}

function chartStacked(title, rows) {
  const w = 560, rowH = 26, left = 150, h2 = rows.length * rowH + 10;
  const svg = s('svg', { viewBox: `0 0 ${w} ${h2}`, width: '100%', role: 'img', 'aria-label': title });
  rows.forEach((r, i) => {
    const y = i * rowH + 4, total = r.correct + r.incorrect, span = w - left - 90;
    svg.append(s('text', { x: 0, y: y + 15 }, r.label.length > 22 ? `${r.label.slice(0, 21)}...` : r.label));
    svg.append(s('rect', { x: left, y, width: span, height: 18, fill: '#eee4cf', rx: 3 }));
    if (total) {
      svg.append(s('rect', { x: left, y, width: (span * r.correct) / total, height: 18, fill: '#2f6b3f', rx: 3 }));
      svg.append(s('rect', { x: left + (span * r.correct) / total, y, width: (span * r.incorrect) / total, height: 18, fill: '#9a2f2f', rx: 3 }));
    }
    svg.append(s('text', { x: w - 84, y: y + 14 }, total ? `${r.correct} / ${r.incorrect}` : 'No data'));
  });
  return h('div', {}, h('h3', {}, title), svg, h('div', { class: 'legend' }, h('span', {}, h('i', { style: 'background:#2f6b3f' }), 'Correct'), h('span', {}, h('i', { style: 'background:#9a2f2f' }), 'Incorrect')));
}

function chartLine(title, points) {
  const w = 560, ht = 200, pad = 36;
  const svg = s('svg', { viewBox: `0 0 ${w} ${ht}`, width: '100%', role: 'img', 'aria-label': title });
  [0, 50, 100].forEach((v) => {
    const y = ht - pad - ((ht - pad * 1.5) * v) / 100;
    svg.append(s('line', { x1: pad, x2: w - 10, y1: y, y2: y, stroke: '#d9cdb6' }), s('text', { x: 4, y: y + 4 }, `${v}%`));
  });
  const usable = points.filter((p) => p.accuracy !== null);
  if (!usable.length) return h('div', {}, h('h3', {}, title), h('p', { class: 'muted' }, 'No answers recorded yet.'));
  const step = usable.length > 1 ? (w - pad - 20) / (usable.length - 1) : 0;
  const pos = (p, i) => [pad + 10 + i * step, ht - pad - ((ht - pad * 1.5) * p.accuracy) / 100];
  svg.append(s('polyline', { points: usable.map((p, i) => pos(p, i).join(',')).join(' '), fill: 'none', stroke: '#3d2466', 'stroke-width': 2.5 }));
  usable.forEach((p, i) => {
    const [x, y] = pos(p, i);
    svg.append(s('circle', { cx: x, cy: y, r: 4, fill: '#b8862b' }, s('title', {}, `${p.day}: ${p.accuracy}% (${p.correct}/${p.answered})`)));
    if (i === 0 || i === usable.length - 1 || usable.length < 8) svg.append(s('text', { x: x - 20, y: ht - 8 }, p.day.slice(5)));
  });
  return h('div', {}, h('h3', {}, title), svg);
}

function viewAnalytics() {
  const sum = state.data.summary;
  const rows = sum.realms;
  return h('div', {},
    filterBar(),
    h('div', { class: 'stats' },
      stat(sum.students, 'Approved students in view'),
      stat(fmt(sum.overallAccuracy, '%'), 'Answer accuracy'),
      stat(sum.totalAnswered, 'Questions answered'),
      stat(fmt(sum.averageCompletion, '%'), 'Average game completion'),
      stat(sum.studentsWithData, 'Students with recorded data')),
    sum.students === 0 ? h('p', { class: 'notice' }, 'No approved students match these filters yet. Charts appear once approved students play.') : null,
    h('div', { class: 'grid' },
      h('div', { class: 'card' }, chartBars('Average score per realm', rows.map((r) => ({ label: r.name, value: r.averageScore })))),
      h('div', { class: 'card' }, chartBars('Answer accuracy per realm', rows.map((r) => ({ label: r.name, value: r.answerAccuracy })), { color: '#b8862b' })),
      h('div', { class: 'card' }, chartStacked('Correct vs incorrect answers per realm', rows.map((r) => ({ label: r.name, correct: r.correct, incorrect: r.incorrect })))),
      h('div', { class: 'card' }, chartBars('Realm completion rate', rows.map((r) => ({ label: r.name, value: r.completionRate })), { color: '#2f6b3f' })),
      h('div', { class: 'card' }, chartBars('Quiz result distribution (students)', sum.distribution.map((b) => ({ label: b.label, value: b.count })), { max: Math.max(1, ...sum.distribution.map((b) => b.count)), suffix: '' })),
      h('div', { class: 'card' }, chartLine('Accuracy trend over time (by day)', sum.trend)),
      h('div', { class: 'card' }, chartBars('Student comparison: overall score', sum.perStudent.map((p) => ({ label: nameOf(p.playerId), value: p.overallScore, color: p.level === 'mastery' ? '#2f6b3f' : p.level === 'support' ? '#9a2f2f' : '#b8862b' })))),
      h('div', { class: 'card' }, chartBars('Overall game progress per student', sum.perStudent.map((p) => ({ label: nameOf(p.playerId), value: p.completionPercent })), { color: '#35507a' }))),
    h('div', { class: 'card' }, h('h2', {}, 'Hardest questions for this group'), questionTable()));
}

const stat = (value, label) => h('div', { class: 'stat' }, h('b', {}, value), h('span', {}, label));
const nameOf = (playerId) => { const st = state.students.find((x) => x.playerId === playerId); return st ? `${st.firstName} ${st.lastName}` : playerId.slice(0, 8); };

function questionTable() {
  const qs = state.data.questions;
  if (!qs.length) return h('p', { class: 'muted' }, 'No question answers recorded yet.');
  return h('div', { class: 'scroll' }, h('table', {}, h('thead', {}, h('tr', {}, ['Question', 'Realm', 'Answered', 'Correct', 'Accuracy'].map((t) => h('th', {}, t)))),
    h('tbody', {}, qs.slice(0, 15).map((q) => h('tr', {}, h('td', {}, q.prompt || q.questionId), h('td', {}, q.realmId ?? ''), h('td', {}, q.answered), h('td', {}, q.correct), h('td', {}, fmt(q.accuracy, '%')))))));
}

// ---------- Students ----------
function viewStudents() {
  const sum = state.data.summary;
  const rows = sum.perStudent;
  const detail = h('div', { id: 'detail' });
  const table = rows.length ? h('div', { class: 'scroll' }, h('table', {},
    h('thead', {}, h('tr', {}, ['Student', 'Player ID', 'Status', 'Current realm', 'Completed realms', 'Progress', 'Overall score', 'Answers (correct/total)', 'Accuracy', 'Lessons', 'Side tasks', 'XP', 'Last active', ''].map((t) => h('th', {}, t)))),
    h('tbody', {}, rows.map((p) => {
      const st = state.students.find((x) => x.playerId === p.playerId) || {};
      return h('tr', {},
        h('td', {}, h('strong', {}, `${st.lastName}, ${st.firstName} ${st.middleName || ''}`)),
        h('td', { class: 'muted' }, p.playerId.slice(0, 12)),
        h('td', {}, pill(st.status || 'none')),
        h('td', {}, p.currentRealm ?? 'No data'),
        h('td', {}, p.completedRealms.length ? p.completedRealms.join(', ') : 'None yet'),
        h('td', {}, `${p.completionPercent}%`),
        h('td', {}, p.overallScore === null ? 'No data' : h('span', { class: `pill ${p.level}` }, `${p.overallScore}%`)),
        h('td', {}, `${p.correct}/${p.answered}`),
        h('td', {}, fmt(p.accuracy, '%')),
        h('td', {}, p.lessonsCompleted),
        h('td', {}, p.sideTasksCompleted),
        h('td', {}, p.xp === null ? 'No data' : p.xp),
        h('td', {}, when(p.lastSeen)),
        h('td', {}, h('button', { onclick: () => detail.replaceChildren(studentDetail(p, st)) }, 'Details')));
    })))) : h('p', { class: 'muted' }, 'No approved students match these filters.');
  return h('div', {}, filterBar(), h('div', { class: 'card' }, h('h2', {}, 'Student records'), table), detail);
}

function studentDetail(p, st) {
  const events = state.data.events.filter((e) => e.playerId === p.playerId);
  return h('div', { class: 'card' },
    h('h2', {}, `${st.firstName} ${st.middleName || ''} ${st.lastName}`),
    h('div', { class: 'scroll' }, h('table', {}, h('thead', {}, h('tr', {}, ['Realm', 'Answered', 'Correct', 'Incorrect', 'Answer accuracy', 'Realm score', 'Best activity', 'Attempts', 'Lessons', 'Side tasks', 'Completed', 'Needs improvement'].map((t) => h('th', {}, t)))),
      h('tbody', {}, REALM_IDS.map((id) => { const r = p.realms[id]; return h('tr', {}, h('td', {}, REALM_NAMES[id]), h('td', {}, r.answered), h('td', {}, r.correct), h('td', {}, r.incorrect), h('td', {}, fmt(r.answerAccuracy, '%')), h('td', {}, fmt(r.realmAccuracy, '%')), h('td', {}, fmt(r.bestActivity, '%')), h('td', {}, r.attempts), h('td', {}, r.lessons), h('td', {}, r.sideTasks), h('td', {}, r.completed ? 'Yes' : 'No'), h('td', {}, r.needsImprovement ? 'Yes' : '')); })))),
    h('p', { class: 'muted' }, `Recorded events: ${events.length}. First seen ${when(p.firstSeen)}. Average time per answer: ${p.avgAnswerSeconds === null ? 'No data' : `${p.avgAnswerSeconds}s`}.`));
}

// ---------- Answers ----------
function viewAnswers() {
  const answers = state.data.events.filter((e) => e.type === 'answer' || e.type === 'activity').sort((a, b) => b.at - a.at).slice(0, 400);
  const table = answers.length ? h('div', { class: 'scroll' }, h('table', {},
    h('thead', {}, h('tr', {}, ['Time', 'Student', 'Realm', 'Activity', 'Question', 'Student answer', 'Correct answer', 'Result', 'Attempt', 'Time taken'].map((t) => h('th', {}, t)))),
    h('tbody', {}, answers.map((e) => h('tr', {},
      h('td', {}, when(e.at)), h('td', {}, nameOf(e.playerId)), h('td', {}, e.realmId ?? ''), h('td', {}, e.activityId), h('td', {}, e.prompt || e.questionId || (e.type === 'activity' ? 'Activity result' : '')),
      h('td', {}, e.answer), h('td', {}, e.correctAnswer),
      h('td', {}, e.type === 'activity' ? fmt(e.percent, '%') : e.correct === true ? pill('approved', 'Correct') : e.correct === false ? pill('rejected', 'Incorrect') : 'Not scored'),
      h('td', {}, e.attempt ?? ''), h('td', {}, typeof e.durationMs === 'number' ? `${Math.round(e.durationMs / 100) / 10}s` : 'No data')))))) : h('p', { class: 'muted' }, 'No answers recorded for these filters.');
  return h('div', {}, filterBar(), h('div', { class: 'card' }, h('h2', {}, 'Student answers and activity results'), h('p', { class: 'muted' }, `Showing the most recent ${answers.length}. Download the CSV for everything.${state.data.truncated ? ' (Large data set: narrow the filters.)' : ''}`), table));
}

// ---------- Settings / export ----------
async function download(type) {
  const response = await fetch(`/api/teacher/export?${qs({ type })}`, { headers: { Authorization: `Bearer ${state.token}` } });
  if (!response.ok) { alert('Export failed.'); return; }
  const blob = await response.blob();
  const url = URL.createObjectURL(blob);
  const a = h('a', { href: url, download: `unbound-folio-${type}.csv` });
  document.body.append(a); a.click(); a.remove(); URL.revokeObjectURL(url);
}

function viewSettings() {
  const input = h('input', { type: 'number', min: 50, max: 100, value: state.threshold, style: 'width:90px' });
  const msg = h('span', { class: 'muted' });
  return h('div', {},
    h('div', { class: 'card' }, h('h2', {}, 'Mastery threshold'),
      h('p', { class: 'muted' }, "Students at or above this overall percentage receive the Bard's Certificate of Mastery. Below it, they are guided to revisit their weakest realms. Allowed range: 50 to 100."),
      h('label', {}, 'Threshold (%) ', input), ' ',
      h('button', { class: 'primary', onclick: async () => { try { const r = await api('/api/teacher/settings', { method: 'PUT', body: { masteryThreshold: Number(input.value) } }); state.threshold = r.masteryThreshold; msg.textContent = `Saved: ${r.masteryThreshold}%. Players get the new value the next time they connect.`; } catch (e) { msg.textContent = `Could not save (${e.message}).`; } } }, 'Save'), ' ', msg),
    h('div', { class: 'card' }, h('h2', {}, 'Export data (CSV)'),
      h('p', { class: 'muted' }, 'Exports use the filters currently chosen in the Statistics, Student or Assessment tabs. Files contain student names: store them securely and follow your school\'s data policy.'),
      h('button', { onclick: () => download('students') }, 'Download student summary (CSV)'), ' ',
      h('button', { onclick: () => download('answers') }, 'Download all answers and activity records (CSV)')));
}

function start() {
  $('login').classList.add('hidden');
  $('app').classList.remove('hidden');
  $('logout').classList.remove('hidden');
  $('who').textContent = 'Signed in as teacher';
  render().then(markUpdated);
  if (!liveTimer) liveTimer = setInterval(live, LIVE_MS);
}

// Near real-time monitoring: refresh every 15 seconds while the tab is visible,
// but never while the teacher is typing or choosing a filter, so nothing jumps.
const LIVE_MS = 15000;
let liveTimer = 0;
function markUpdated() {
  const who = $('who');
  if (who && state.token) who.textContent = `Signed in as teacher. Live, updated ${new Date().toLocaleTimeString()}`;
}
async function live() {
  if (!state.token || document.hidden || state.tab === 'settings') return;
  const active = document.activeElement;
  if (active && ['INPUT', 'SELECT', 'TEXTAREA'].includes(active.tagName)) return;
  await render();
  markUpdated();
}

$('loginBtn').addEventListener('click', login);
$('password').addEventListener('keydown', (e) => { if (e.key === 'Enter') login(); });
$('logout').addEventListener('click', async () => { try { await api('/api/teacher/logout', { method: 'POST' }); } catch { /* already signed out */ } signOut(); });
if (state.token) start();
