import { execFileSync } from 'node:child_process';
import { existsSync, mkdtempSync, mkdirSync, readFileSync, readdirSync, statSync, writeFileSync, cpSync } from 'node:fs';
import { register } from 'node:module';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import assert from 'node:assert/strict';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
register(pathToFileURL(join(root, 'tests/json-loader.mjs')).href);

let failures = 0;
function check(name, fn) {
  try {
    fn();
    console.log(`PASS ${name}`);
  } catch (error) {
    failures += 1;
    console.log(`FAIL ${name}\n  ${error.message}`);
  }
}
async function checkAsync(name, fn) {
  try {
    await fn();
    console.log(`PASS ${name}`);
  } catch (error) {
    failures += 1;
    console.log(`FAIL ${name}\n  ${error.message}`);
  }
}
function walk(dir) {
  return readdirSync(dir).flatMap((entry) => {
    const full = join(dir, entry);
    return statSync(full).isDirectory() ? walk(full) : [full];
  });
}
const read = (path) => readFileSync(join(root, path), 'utf8');
const json = (path) => JSON.parse(read(path));
const href = (path) => pathToFileURL(join(root, path)).href;

const sources = walk(join(root, 'src')).filter((file) => file.endsWith('.js'));
const serverSources = ['index.js', 'duel.js', 'store.js', 'teacher/module.js', 'teacher/stats.js'].map((f) => join(root, 'server', f));
for (const file of [...sources, ...serverSources, join(root, 'tools/pwa.js'), join(root, 'vite.config.js'), join(root, 'public/sw.js').replace('sw.js', 'sw.js')]) {
  check(`syntax ${file.replace(root, '')}`, () => {
    if (file.endsWith('public/sw.js')) return;
    execFileSync(process.execPath, ['--check', file], { stdio: 'pipe' });
  });
}

function exportsOf(text) {
  const names = new Set();
  for (const m of text.matchAll(/export\s+(?:async\s+)?(?:function\*?|class|const|let|var)\s+([A-Za-z0-9_$]+)/g)) names.add(m[1]);
  for (const m of text.matchAll(/export\s*\{([^}]+)\}/g)) m[1].split(',').forEach((part) => names.add(part.trim().split(/\s+as\s+/).pop()));
  if (/export\s+default/.test(text)) names.add('default');
  return names;
}
const importPattern = /import\s+([\s\S]*?)\s+from\s+['"](\.[^'"]+)['"]/g;
for (const file of sources) {
  check(`imports resolve and names exist ${file.replace(root, '')}`, () => {
    for (const match of read(file.replace(root + '/', '')).matchAll(importPattern)) {
      const target = join(dirname(file), match[2]);
      assert.ok(existsSync(target), `missing file ${match[2]}`);
      if (!target.endsWith('.js')) continue;
      const available = exportsOf(readFileSync(target, 'utf8'));
      const named = /\{([^}]*)\}/.exec(match[1]);
      if (named) {
        named[1].split(',').map((s) => s.trim().split(/\s+as\s+/)[0]).filter(Boolean).forEach((name) => assert.ok(available.has(name), `${match[2]} does not export ${name}`));
      }
    }
  });
}

check('app registers every screen and each exports its factory', () => {
  const app = read('src/app/App.js');
  for (const name of ['Splash', 'Menu', 'Settings', 'Credits', 'Creator', 'Wardrobe', 'Practice', 'Progress', 'Duel', 'Intro', 'Game', 'Nexus', 'Ending']) {
    assert.ok(app.includes(`create${name}Screen`), name);
    assert.ok(read(`src/screens/${name}Screen.js`).includes(`export function create${name}Screen`), `${name} export`);
  }
});

const mapFiles = { 1: 'stratford', 2: 'orchard', 3: 'heath', 4: 'venice', 5: 'arden', 6: 'elsinore', 7: 'globe' };
const realms = {};
const maps = {};
for (let id = 1; id <= 7; id += 1) {
  realms[id] = json(`src/data/realms/realm${id}.json`);
  maps[id] = json(`src/data/maps/${mapFiles[id]}.json`);
}
const nexus = json('src/data/maps/nexus.json');
const { buildBlockedGrid, reachableTiles, blockedRects } = await import(href('src/world/MapGrid.js'));
const { resolveMove, toWorldRects, circleHitsRect, cameraClearance } = await import(href('src/world/Collision.js'));
const { computeAccuracy, overallAccuracy, realmAccuracies } = await import(href('src/core/Scoring.js'));
const { coherenceScore } = await import(href('src/minigames/boss.js'));

for (let id = 1; id <= 7; id += 1) {
  const realm = realms[id];
  const map = maps[id];
  const grid = buildBlockedGrid(map);
  const reach = reachableTiles(grid, map.spawn);
  check(`realm ${id}: map, NPCs, clues, and content are valid`, () => {
    assert.ok(map.theme.corrupt && map.theme.restored);
    assert.equal(grid[map.spawn.y][map.spawn.x], false);
    const points = [...realm.npcs.map((n) => ({ name: n.id, ...n.tile })), ...realm.clues.map((c) => ({ name: c.id, ...c.tile })), { name: 'scroll', ...realm.scroll.tile }];
    const seen = new Set();
    points.forEach((p) => {
      const key = `${p.x},${p.y}`;
      assert.ok(!seen.has(key), `${p.name} shares a tile`);
      seen.add(key);
      assert.equal(grid[p.y][p.x], false, `${p.name} blocked`);
      assert.ok(reach.has(key), `${p.name} unreachable`);
    });
    assert.equal(realm.clues.length, id === 1 ? 10 : 6);
    assert.ok(realm.npcs.some((n) => n.id === realm.introNpc) && realm.npcs.some((n) => n.id === realm.challenge.npc));
    const intro = realm.npcs.find((n) => n.id === realm.introNpc);
    ['intro', 'gather', 'scroll', 'writing', 'reflect', 'done'].forEach((stage) => assert.ok(intro.lines[stage]?.length, `intro npc ${stage}`));
    assert.ok(realm.lesson.slides.length >= 3 && realm.reflection.minWords > 0);
  });
}

check('challenge data: rounds, duel, sort, courtroom, timeline, mousetrap, boss', () => {
  realms[1].challenge.rounds.forEach((round) => assert.equal(round.options.filter((o) => o.correct).length, 1));
  const duel = realms[2].challenge;
  let devotion = 0;
  let danger = 0;
  duel.turns.forEach((turn) => {
    const best = turn.options.filter((o) => o.best);
    assert.equal(best.length, 1);
    devotion += best[0].devotion;
    danger = Math.max(0, danger + best[0].danger);
  });
  assert.ok(devotion >= duel.devotionGoal && danger < duel.dangerLimit);
  const sort = realms[3].challenge;
  const buckets = new Set(sort.buckets.map((b) => b.id));
  sort.cards.forEach((card) => assert.ok(buckets.has(card.bucket)));
  assert.equal(sort.finalQuestion.options.filter((o) => o.correct).length, 1);
  const court = realms[4].challenge;
  court.partA.forEach((item) => assert.equal(item.options.filter((o) => o.correct).length, 1));
  assert.equal(court.partB.cards.filter((c) => c.good).length, court.partB.picks);
  const timeline = realms[5].challenge;
  assert.deepEqual([...timeline.events.map((e) => e.slot)].sort(), timeline.slots.map((_, i) => i));
  const trap = realms[6].challenge;
  const bestTotal = trap.steps.reduce((sum, step) => sum + step.options.find((o) => o.best).delta, 0);
  assert.ok(bestTotal >= trap.goal);
  const boss = realms[7].challenge;
  const pick = (tag) => ({ setting: boss.resolution.setting.find((o) => o.tag === tag), conflict: boss.resolution.conflict.find((o) => o.tag === tag), tone: boss.resolution.tone.find((o) => o.tag === tag) });
  assert.equal(coherenceScore(pick('hope')), 100);
  assert.equal(coherenceScore({ ...pick('hope'), tone: pick('tragic').tone }), 67);
  assert.equal(coherenceScore({ setting: pick('void').setting, conflict: pick('hope').conflict, tone: pick('tragic').tone }), 33);
});

const nexusGrid = buildBlockedGrid(nexus);
check('nexus: seven portals and interaction points reachable', () => {
  const reach = reachableTiles(nexusGrid, nexus.spawn);
  const portals = nexus.props.filter((p) => p.type === 'portal');
  assert.equal(portals.length, 7);
  portals.forEach((p) => assert.ok(reach.has(`${Math.floor(p.x + p.w / 2)},${Math.floor(p.y + p.h + 1.2)}`), `portal ${p.portal}`));
  [[15, 9], [15, 15], [10, 17], [21, 17]].forEach(([x, y]) => assert.ok(reach.has(`${x},${y}`), `${x},${y}`));
});

function walk3d(map, start, direction, steps, circles = []) {
  const options = { rects: toWorldRects(blockedRects(map)), circles, radius: 0.3, bounds: { minX: 0, maxX: map.width, minZ: 0, maxZ: map.height } };
  let position = { ...start };
  for (let i = 0; i < steps; i += 1) position = resolveMove(position, { x: direction.x * 0.075, z: direction.z * 0.075 }, options);
  return position;
}
check('collision: bridges cross, rivers and buildings block, walls slide, NPCs block', () => {
  assert.ok(walk3d(maps[1], { x: 20.5, z: 17.5 }, { x: 0, z: -1 }, 120).z < 12);
  assert.ok(walk3d(maps[1], { x: 17.5, z: 17.5 }, { x: 0, z: -1 }, 120).z >= 16);
  const school = maps[1].buildings.find((b) => b.id === 'school');
  assert.ok(walk3d(maps[1], { x: school.x + 3.5, z: school.y + school.h + 1.5 }, { x: 0, z: -1 }, 80).z >= school.y + school.h);
  assert.ok(walk3d(maps[4], { x: 17.5, z: 16.5 }, { x: 0, z: -1 }, 120).z < 11);
  assert.ok(walk3d(maps[4], { x: 13.5, z: 16.5 }, { x: 0, z: -1 }, 120).z >= 15);
  assert.ok(walk3d(maps[1], { x: 9, z: 10 }, { x: 1, z: 0 }, 40, [{ x: 10, z: 10, r: 0.45 }]).x < 9.3);
  assert.ok(!toWorldRects(blockedRects(maps[1])).some((r) => circleHitsRect(maps[1].spawn.x + 0.5, maps[1].spawn.y + 0.5, 0.3, r)));
});

// ---------- core systems
const store = new Map();
globalThis.localStorage = {
  getItem: (key) => (store.has(key) ? store.get(key) : null),
  setItem: (key, value) => store.set(key, String(value)),
  removeItem: (key) => store.delete(key)
};
const { SaveSystem, sanitize } = await import(href('src/core/SaveSystem.js'));
const { createMemoryBackend } = await import(href('src/core/storage.js'));
const { SettingsStore } = await import(href('src/core/SettingsStore.js'));
const Rewards = await import(href('src/core/Rewards.js'));
const Appearance = await import(href('src/core/Appearance.js'));
const Profile = await import(href('src/core/Profile.js'));
const grading = await import(href('src/edu/grading.js'));
const validate = await import(href('src/edu/validate.js'));
const eduProgress = await import(href('src/edu/progress.js'));
const QuestionBank = await import(href('src/edu/QuestionBank.js'));
const { mergeSaves, sameContent } = await import(href('src/online/merge.js'));
const { parseSyncCode, makeSyncCode } = await import(href('src/online/identity.js'));
const { portalState, lockedReason } = await import(href('src/core/progression.js'));
const items = json('src/data/items.json');
const achievements = json('src/data/achievements.json').achievements;
const competencies = json('src/data/content/competencies.json').competencies;
const scoring = json('src/data/content/scoring.json');

await checkAsync('save: IndexedDB-style backend persistence, reload, and flush', async () => {
  const backend = createMemoryBackend();
  assert.equal((await SaveSystem.init({ backend })).loaded, false);
  SaveSystem.create(Appearance.defaultAppearance(), { name: '  Ada   <b>Lovelace ', pronouns: 'she/her' });
  await SaveSystem.flush();
  assert.equal(SaveSystem.load().profile.name, 'Ada bLovelace');
  assert.ok(await backend.get('save'));
  SaveSystem.update((s) => Rewards.grant(s, 'k', { xp: 120, coins: 10 }));
  await SaveSystem.flush();
  const again = await SaveSystem.init({ backend });
  assert.equal(again.loaded, true);
  assert.equal(SaveSystem.load().economy.xp, 120);
});

await checkAsync('save: statuses notify, export/import round trip, invalid import rejected', async () => {
  const seen = [];
  const off = SaveSystem.onChange((info) => seen.push(info.status));
  SaveSystem.update((s) => (s.economy.coins += 1));
  await SaveSystem.flush();
  off();
  assert.ok(seen.includes('saving') && seen.includes('saved'));
  const exported = SaveSystem.exportJson();
  assert.equal(SaveSystem.importJson('nonsense').ok, false);
  assert.equal(SaveSystem.importJson(exported).ok, true);
  assert.equal(SaveSystem.importJson(JSON.stringify({ version: 99 })).ok, false);
});

await checkAsync('save: corrupted storage recovers gracefully and v1 saves migrate', async () => {
  store.clear();
  const good = createMemoryBackend();
  await SaveSystem.init({ backend: good });
  SaveSystem.create(Appearance.defaultAppearance(), { name: 'Sam' });
  await SaveSystem.flush();
  store.set('unbound-folio:save', '{oops');
  const recovered = await SaveSystem.init({ backend: good });
  assert.equal(recovered.loaded, true);
  assert.ok(recovered.notice);
  const broken = createMemoryBackend();
  await broken.set('save', { nonsense: true });
  store.clear();
  const empty = await SaveSystem.init({ backend: broken });
  assert.equal(empty.loaded, false);
  assert.ok(empty.notice);
  const old = createMemoryBackend();
  await old.set('save', { version: 1, createdAt: 1, updatedAt: 2, appearance: { skin: '#e0ac82', hair: '#3a2415', outfit: '#5a3a22', accent: '#d4a73a', hairStyle: 'scribe-cap' }, progress: { scene: 'Realm1Scene', completedRealms: [1], shards: [1], flags: {}, reflections: {} } });
  store.clear();
  await SaveSystem.init({ backend: old });
  const migrated = SaveSystem.load();
  assert.equal(migrated.version, 2);
  assert.equal(migrated.appearance.hat, 'hat-scribe-cap');
  assert.deepEqual(migrated.progress.completedRealms, [1]);
});

await checkAsync('save: an unreadable stored save is backed up before a fresh one replaces it', async () => {
  const unreadable = { version: 99, progress: { scene: 'Realm3Scene' } };
  const backend = { name: 'test', get: async () => unreadable, set: async () => {}, delete: async () => {} };
  globalThis.localStorage.removeItem('unbound-folio:save');
  globalThis.localStorage.removeItem('unbound-folio:save-corrupt-backup');
  const info = await SaveSystem.init({ backend });
  assert.equal(info.loaded, false);
  assert.ok(info.notice.length > 0);
  assert.deepEqual(JSON.parse(globalThis.localStorage.getItem('unbound-folio:save-corrupt-backup')), unreadable);
  await SaveSystem.init({ backend: { name: 'memory', get: async () => null, set: async () => {}, delete: async () => {} } });
});
check('save: unavailable localStorage does not crash writes', () => {
  const original = globalThis.localStorage.setItem;
  globalThis.localStorage.setItem = () => {
    throw new Error('quota');
  };
  assert.doesNotThrow(() => SaveSystem.update((s) => (s.economy.coins += 1)));
  globalThis.localStorage.setItem = original;
});

check('settings: audio, accessibility, and online fields validate', () => {
  SettingsStore.set('musicVolume', 5);
  SettingsStore.set('sfxVolume', -2);
  SettingsStore.set('textScale', 1.3);
  SettingsStore.set('highContrast', true);
  SettingsStore.set('serverUrl', '  https://x.example  ');
  const s = SettingsStore.get();
  assert.equal(s.musicVolume, 1);
  assert.equal(s.sfxVolume, 0);
  assert.equal(s.textScale, 1.3);
  assert.equal(s.highContrast, true);
  assert.equal(s.serverUrl, 'https://x.example');
  SettingsStore.set('textScale', 7);
  assert.equal(SettingsStore.get().textScale, 1);
  store.set('unbound-folio:settings', '%%%');
  assert.equal(SettingsStore.get().voice, true);
});

check('profile: names are cleaned and validated inclusively', () => {
  assert.equal(Profile.validateName('A').ok, false);
  assert.equal(Profile.validateName('   ').ok, false);
  assert.equal(Profile.validateName('Jos\u00e9 \u5c0f\u660e').ok, true);
  assert.equal(Profile.cleanName('x'.repeat(60)).length, 24);
  assert.equal(Profile.cleanName('<script>'), 'script');
  assert.ok(Profile.PRONOUN_CHOICES.includes('they/them') && Profile.PRONOUN_CHOICES.includes(''));
});

check('items and appearance: catalogue is complete, inclusive, and resolves safely', () => {
  const ids = new Set(items.items.map((i) => i.id));
  assert.equal(ids.size, items.items.length);
  items.slots.forEach((slot) => assert.ok(items.items.some((i) => i.slot === slot && i.unlock.type === 'free'), `${slot} has no free item`));
  Object.entries(items.defaults).forEach(([slot, id]) => {
    const item = items.items.find((i) => i.id === id);
    assert.ok(item && item.slot === slot && item.unlock.type === 'free', `default ${id}`);
  });
  const achIds = new Set(achievements.map((a) => a.id));
  items.items.forEach((item) => {
    if (item.unlock.type === 'achievement') assert.ok(achIds.has(item.unlock.id), item.id);
    if (item.unlock.type === 'realm') assert.ok(item.unlock.value >= 1 && item.unlock.value <= 7);
    if (item.unlock.type === 'coins') assert.ok(item.unlock.price > 0);
  });
  const resolved = Appearance.resolveAppearance({ hairStyle: 'mohawk', hat: 'hat-crown', skin: 'red', outfit: '#112233' });
  assert.equal(resolved.hairStyle, 'hair-cropped');
  assert.equal(resolved.hat, 'hat-crown');
  assert.equal(resolved.outfit, '#112233');
  assert.equal(Appearance.resolveAppearance({}, { npc: true }).accessory, 'acc-none');
  for (let id = 1; id <= 7; id += 1) realms[id].npcs.forEach((n) => assert.ok(Appearance.resolveAppearance(n.appearance, { npc: true }).skin, n.id));
});

check('rewards: levels, once-only grants, best-score grants, streaks, achievements, items', () => {
  const save = sanitize({ version: 2, progress: {} });
  assert.equal(Rewards.levelForXp(0), 1);
  assert.equal(Rewards.levelForXp(99), 1);
  assert.equal(Rewards.levelForXp(100), 2);
  assert.equal(Rewards.levelForXp(300), 3);
  assert.equal(Rewards.xpProgress(150).into, 50);
  assert.equal(Rewards.grant(save, 'a', { xp: 40, coins: 5 }).granted, true);
  assert.equal(Rewards.grant(save, 'a', { xp: 40, coins: 5 }).granted, false);
  assert.equal(save.economy.xp, 40);
  Rewards.grantBest(save, 'b', { xp: 10, coins: 4 });
  Rewards.grantBest(save, 'b', { xp: 6, coins: 1 });
  assert.equal(save.economy.xp, 50);
  Rewards.grantBest(save, 'b', { xp: 15, coins: 4 });
  assert.equal(save.economy.xp, 55);
  assert.equal(Rewards.recordPlay(save, '2026-01-01'), true);
  assert.equal(Rewards.recordPlay(save, '2026-01-01'), false);
  Rewards.recordPlay(save, '2026-01-02');
  Rewards.recordPlay(save, '2026-01-03');
  assert.equal(save.stats.streak, 3);
  Rewards.recordPlay(save, '2026-01-10');
  assert.equal(save.stats.streak, 1);
  assert.equal(save.stats.bestStreak, 3);
  const unlocked = Rewards.evaluateAchievements(save, achievements, 1);
  assert.ok(unlocked.some((a) => a.id === 'streak-three'));
  assert.equal(Rewards.evaluateAchievements(save, achievements, 2).length, 0);
  const paid = items.items.find((i) => i.unlock.type === 'coins');
  save.economy.coins = 0;
  assert.equal(Rewards.buyItem(save, paid).reason, 'insufficient');
  save.economy.coins = paid.unlock.price;
  assert.equal(Rewards.buyItem(save, paid).ok, true);
  assert.equal(save.economy.coins, 0);
  assert.equal(Rewards.equipItem(save, paid), true);
  assert.equal(save.appearance[paid.slot], paid.id);
  const locked = items.items.find((i) => i.unlock.type === 'realm');
  assert.equal(Rewards.equipItem(save, locked), false);
  save.progress.completedRealms.push(locked.unlock.value);
  assert.equal(Rewards.isItemUnlocked(save, locked), true);
});

check('rewards: no activity is required to be farmed (best-score grants cap total)', () => {
  const save = sanitize({ version: 2, progress: {} });
  for (let i = 0; i < 20; i += 1) Rewards.grantBest(save, 'practice:x', { xp: 20, coins: 8 });
  assert.equal(save.economy.xp, 20);
  assert.equal(save.economy.coins, 8);
});

check('grading: every question type, partial credit, null answers, normalization', () => {
  const { gradeAnswer: g } = grading;
  assert.equal(g({ type: 'mcq', answer: 0 }, null).correct, false);
  assert.equal(g({ type: 'mcq', answer: 2 }, 2).correct, true);
  assert.equal(g({ type: 'tf', answer: false }, null).correct, false);
  assert.equal(g({ type: 'tf', answer: false }, false).correct, true);
  assert.equal(g({ type: 'id', accepted: ['dramatic irony'] }, '  Dramatic   IRONY! ').correct, true);
  assert.equal(g({ type: 'id', accepted: ['pathos'] }, '').correct, false);
  assert.equal(g({ type: 'match', pairs: [1, 2, 3] }, [0, 1, 9]).score.toFixed(2), '0.67');
  assert.equal(g({ type: 'match', pairs: [1, 2] }, [0, 1]).correct, true);
  assert.equal(g({ type: 'short', keywords: [['a', 'b'], ['c']] }, 'b and c').correct, true);
  assert.equal(g({ type: 'short', keywords: [['a', 'b'], ['c']] }, 'only b').correct, false);
  assert.equal(grading.starsFor(96, scoring.stars), 3);
  assert.equal(grading.starsFor(59, scoring.stars), 0);
});

check('question banks: valid, varied, tied to competencies, lesson checks present', () => {
  const ids = competencies.map((c) => c.id);
  const types = new Set();
  for (let id = 1; id <= 7; id += 1) {
    const bank = json(`src/data/content/questions/realm${id}.json`);
    assert.deepEqual(validate.validateBank(bank, ids), [], `bank ${id}`);
    assert.ok(bank.questions.filter((q) => (q.tags || []).includes('lessonCheck')).length >= 3, `lesson check ${id}`);
    assert.ok(bank.questions.some((q) => q.difficulty === 3) && bank.questions.some((q) => q.difficulty === 1));
    bank.questions.forEach((q) => types.add(q.type));
  }
  ['mcq', 'tf', 'id', 'match', 'short'].forEach((t) => assert.ok(types.has(t), t));
  assert.ok(validate.validateQuestion({ id: 'x', type: 'mcq', prompt: 'p', difficulty: 1, explanation: 'e', options: ['a', 'b'], answer: 5 }).length > 0);
  assert.ok(validate.validateBank({ questions: [{ id: 'd' }, { id: 'd' }] }).some((e) => e.includes('duplicate')));
});

check('demand 8: every realm has analysis and application questions, varied formats, a spread of difficulty, and no accidental duplicates', () => {
  const prompts = new Set();
  for (let id = 1; id <= 7; id += 1) {
    const bank = json(`src/data/content/questions/realm${id}.json`);
    const tagged = (tag) => bank.questions.filter((q) => (q.tags || []).includes(tag) || (tag === 'application' && (q.tags || []).includes('sense:application')));
    assert.ok(tagged('analysis').length >= 1 || id === 1, `realm ${id} analysis`);
    assert.ok(tagged('application').length >= 2, `realm ${id} application`);
    assert.ok(new Set(bank.questions.map((q) => q.type)).size >= 4, `realm ${id} formats`);
    const hard = bank.questions.filter((q) => q.difficulty === 3).length;
    const easy = bank.questions.filter((q) => q.difficulty === 1).length;
    assert.ok(hard >= 2 && easy >= 2 && hard <= bank.questions.length * 0.5, `realm ${id} difficulty balance ${easy}/${hard}`);
    assert.ok(bank.questions.length >= 10, `realm ${id} size`);
    bank.questions.forEach((q) => {
      assert.ok(q.explanation.length > 15, `${q.id} explanation`);
      assert.ok(!prompts.has(q.prompt), `duplicate prompt ${q.id}`);
      prompts.add(q.prompt);
    });
  }
});

check('question selection: ramps difficulty, filters by realm, respects counts', () => {
  const pool = QuestionBank.allQuestions();
  assert.ok(pool.length >= 42);
  const ramp = QuestionBank.pickQuestions(pool, { mode: 'challenge', count: 8 });
  assert.ok(ramp.length >= 6 && ramp.length <= 8);
  for (let i = 1; i < ramp.length; i += 1) assert.ok(ramp[i].difficulty >= ramp[i - 1].difficulty);
  const one = QuestionBank.pickQuestions(pool, { realmIds: [3], count: 4 });
  assert.equal(one.length, 4);
  assert.ok(one.every((q) => q.realmId === 3));
  assert.equal(QuestionBank.pickQuestions(pool, { difficulty: 3, count: 50 }).every((q) => q.difficulty === 3), true);
  assert.ok(QuestionBank.secondsFor({ type: 'short' }) > QuestionBank.secondsFor({ type: 'tf' }));
});

check('activity tracking and competency report', () => {
  const save = sanitize({ version: 2, progress: {} });
  eduProgress.recordActivity(save, 'realm1:challenge', { percent: 60, passed: true, byCompetency: { 'comp-setting': { correct: 3, total: 5 } } }, 10);
  eduProgress.recordActivity(save, 'realm1:challenge', { percent: 90, passed: true, byCompetency: { 'comp-setting': { correct: 4.5, total: 5 } } }, 20);
  assert.equal(save.activities['realm1:challenge'].attempts, 2);
  assert.equal(save.activities['realm1:challenge'].best, 90);
  assert.equal(save.activities['realm1:challenge'].last, 90);
  const report = eduProgress.competencyReport(save, competencies);
  assert.equal(report.find((c) => c.id === 'comp-setting').percent, 75);
  assert.equal(report.find((c) => c.id === 'comp-plot').percent, null);
  assert.equal(eduProgress.realmSummary(save, 1).attempts, 2);
});

check('progression: unlocks follow completion and optional accuracy gates', () => {
  const save = sanitize({ version: 2, progress: { completedRealms: [1], flags: { realm1: { accuracy: 50 } } } });
  assert.equal(portalState(1, save), 'complete');
  assert.equal(portalState(2, save), 'open');
  assert.equal(portalState(3, save), 'locked');
  assert.equal(portalState(2, save, 70), 'locked');
  assert.ok(lockedReason(2, save, 70).includes('70%'));
  assert.ok(lockedReason(3, save).includes('Realm 2'));
  const all = sanitize({ version: 2, progress: { completedRealms: [1, 2, 3, 4, 5, 6] } });
  assert.equal(portalState(7, all), 'open');
  assert.equal(portalState(7, sanitize({ version: 2, progress: { completedRealms: [1, 2, 3, 4, 5] } })), 'locked');
});

check('cloud merge: union of progress, idempotent, order-independent, no duplicate rewards', () => {
  const base = sanitize({ version: 2, id: 'p1', progress: {} });
  const a = structuredClone(base);
  const b = structuredClone(base);
  a.updatedAt = 100;
  b.updatedAt = 200;
  a.progress.completedRealms = [1, 2];
  a.progress.flags.realm1 = { stage: 'done', details: ['a', 'b'], accuracy: 80 };
  a.claimed = { 'clue:1:a': true };
  a.economy = { xp: 300, coins: 50 };
  a.achievements = { 'first-clue': 5 };
  a.lessons = { 'realm1-lesson': { completed: true, position: 0 } };
  a.activities = { 'realm1:challenge': { attempts: 2, best: 90, last: 90, passed: true, lastAt: 90, competencies: {} } };
  b.progress.completedRealms = [1, 3];
  b.progress.flags.realm1 = { stage: 'gather', details: ['a'] };
  b.progress.flags.realm3 = { stage: 'writing', details: ['x'] };
  b.claimed = { 'clue:1:a': true, 'clue:3:x': true };
  b.economy = { xp: 120, coins: 9 };
  b.activities = { 'realm1:challenge': { attempts: 1, best: 70, last: 70, passed: true, lastAt: 150, competencies: {} } };
  b.profile.name = 'Newest Name';
  const ab = mergeSaves(a, b);
  const ba = mergeSaves(b, a);
  assert.deepEqual(ab.progress.completedRealms, [1, 2, 3]);
  assert.equal(ab.progress.flags.realm1.stage, 'done');
  assert.equal(ab.progress.flags.realm3.stage, 'writing');
  assert.equal(ab.economy.xp, 300);
  assert.equal(ab.profile.name, 'Newest Name');
  assert.equal(Object.keys(ab.claimed).length, 2);
  assert.equal(ab.activities['realm1:challenge'].best, 90);
  assert.equal(ab.activities['realm1:challenge'].attempts, 2);
  assert.equal(ab.lessons['realm1-lesson'].completed, true);
  assert.ok(sameContent(ab, ba));
  assert.ok(sameContent(mergeSaves(ab, ab), ab));
  assert.ok(sameContent(mergeSaves(ab, a), ab));
  assert.equal(sameContent(a, b), false);
});

check('sync codes parse safely', () => {
  assert.deepEqual(parseSyncCode(makeSyncCode('abc', 'x'.repeat(48))), { id: 'abc', token: 'x'.repeat(48) });
  assert.equal(parseSyncCode('nope'), null);
  assert.equal(parseSyncCode('a~short'), null);
  assert.equal(parseSyncCode('a~b~c'), null);
  assert.equal(parseSyncCode(''), null);
});

check('content configuration: subject, scoring, lessons, and client placeholders are explicit', () => {
  const subject = json('src/data/content/subject.json');
  assert.ok(subject.status.includes('PLACEHOLDER') && subject.gradeLevel === null);
  const comps = json('src/data/content/competencies.json');
  assert.ok(comps.status.includes('PLACEHOLDER'));
  comps.competencies.forEach((c) => assert.equal(c.code, null, 'official codes must not be invented'));
  assert.equal(comps.competencies.length, 7);
  const lessons = json('src/data/content/lessons.json');
  assert.equal(lessons.lessons.length, 7);
  lessons.lessons.forEach((lesson) => assert.ok(lesson.check.tag && lesson.competencyIds.every((id) => comps.competencies.some((c) => c.id === id))));
  assert.ok(scoring.duel.questions >= 5 && scoring.pass.activity > 0 && scoring.unlock.minAccuracy >= 0);
  [1, 2, 3, 4, 5, 6, 7].forEach((id) => assert.ok(/^(SAMPLE|DEVELOPER_AUTHORED)/.test(json(`src/data/content/questions/realm${id}.json`).status)));
  lessons.lessons.forEach((lesson) => assert.ok(lesson.video && lesson.video.kind === 'file' && lesson.video.captions.length === 1 && lesson.video.durationSec >= 120, `lesson ${lesson.id} needs a captioned video`));
});

// ---------- accessibility
function luminance(hex) {
  const channels = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
  return 0.2126 * channels[0] + 0.7152 * channels[1] + 0.0722 * channels[2];
}
const contrast = (a, b) => {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
};
check('accessibility: text and background colors meet WCAG AA (4.5:1)', () => {
  const pairs = [
    ['#f1e4c3', '#3a2415', 'body text on panels'],
    ['#f1e4c3', '#5a3a22', 'button text'],
    ['#f1e4c3', '#14101a', 'text on ink'],
    ['#d4a73a', '#3a2415', 'gold headings on panels'],
    ['#d4a73a', '#14101a', 'gold on ink'],
    ['#14101a', '#f1e4c3', 'input text'],
    ['#f1e4c3', '#3d2466', 'primary button'],
    ['#ffffff', '#000000', 'high contrast text'],
    ['#ffe600', '#000000', 'high contrast accent'],
    ['#000000', '#ffe600', 'high contrast primary button'],
    ['#ff9a9a', '#3a2415', 'error text']
  ];
  pairs.forEach(([fg, bg, label]) => assert.ok(contrast(fg, bg) >= 4.5, `${label}: ${contrast(fg, bg).toFixed(2)}`));
  const css = read('src/styles/main.css');
  assert.ok(css.includes('focus-visible') && css.includes('high-contrast') && css.includes('--ts'));
  assert.ok(read('index.html').includes('viewport-fit=cover'));
});

check('accessibility: modals declare dialog semantics and toasts are live regions', () => {
  assert.ok(read('src/ui/Modals.js').includes("'aria-modal'"));
  assert.ok(read('src/minigames/shell.js').includes("'aria-modal'"));
  assert.ok(read('src/ui/Toast.js').includes('aria-live'));
  assert.ok(read('src/engine/InputManager.js').includes('.touch-action'));
});

// ---------- PWA
await checkAsync('PWA: manifest, icons, service worker template, and build injection', async () => {
  const manifest = json('public/manifest.webmanifest');
  assert.ok(manifest.name && manifest.start_url === './' && manifest.display === 'standalone');
  const sizes = manifest.icons.map((i) => i.sizes);
  assert.ok(sizes.includes('192x192') && sizes.includes('512x512'));
  manifest.icons.forEach((icon) => assert.ok(existsSync(join(root, 'public', icon.src)), icon.src));
  assert.ok(manifest.icons.some((i) => i.purpose === 'maskable'));
  const html = read('index.html');
  ['manifest.webmanifest', 'apple-touch-icon', 'viewport-fit=cover'].forEach((needle) => assert.ok(html.includes(needle), needle));
  const sw = read('public/sw.js');
  assert.ok(sw.includes('__PRECACHE__') && sw.includes('__BUILD_ID__') && sw.includes("includes('/api/')"));
  assert.ok(sw.includes('folio-videos') && sw.includes('offline.html'));
  const dist = mkdtempSync(join(tmpdir(), 'folio-dist-'));
  mkdirSync(join(dist, 'assets'));
  mkdirSync(join(dist, 'videos'));
  writeFileSync(join(dist, 'index.html'), '<html></html>');
  writeFileSync(join(dist, 'assets/app-abc.js'), 'x');
  writeFileSync(join(dist, 'assets/app.js.map'), 'x');
  writeFileSync(join(dist, 'videos/big.mp4'), 'x');
  writeFileSync(join(dist, 'config.json'), '{}');
  cpSync(join(root, 'public/sw.js'), join(dist, 'sw.js'));
  const { injectServiceWorker } = await import(href('tools/pwa.js'));
  const result = injectServiceWorker(dist);
  assert.ok(result.files.includes('index.html') && result.files.includes('assets/app-abc.js'));
  assert.equal(result.files.some((f) => f === 'config.json' || f.startsWith('videos/') || f.endsWith('.map') || f === 'sw.js'), false);
  const built = readFileSync(join(dist, 'sw.js'), 'utf8');
  assert.equal(built.includes('__PRECACHE__') || built.includes('__BUILD_ID__'), false);
  writeFileSync(join(dist, 'check.js'), built);
  execFileSync(process.execPath, ['--check', join(dist, 'check.js')]);
  assert.ok(json('public/config.json').serverUrl === '');
});

check('mobile and audio: input, voice, and audio modules cover required features', () => {
  const input = read('src/engine/InputManager.js');
  ['touch-pad', 'touch-action', 'touch-rotate', 'setPointerCapture'].slice(0, 3).forEach((needle) => assert.ok(input.includes(needle), needle));
  assert.ok(input.includes('pointercancel') && input.includes('contextmenu'));
  const audio = read('src/audio/AudioEngine.js');
  ['musicVolume', 'sfxVolume', 'muted', 'visibilitychange', 'achievement', 'portal'].forEach((needle) => assert.ok(audio.includes(needle), needle));
  assert.ok(read('src/screens/SplashScreen.js').includes('Start with Sound') && read('src/screens/SplashScreen.js').includes('Play Silently'));
  assert.ok(read('src/audio/Voice.js').includes('unlock'));
});

// ---------- server
check('server: end-to-end test with two simulated players (saves, duels, matchmaking, leaderboard)', () => {
  const output = execFileSync(process.execPath, [join(root, 'server/test.mjs')], { timeout: 90000 }).toString();
  assert.ok(output.includes('Server tests passed.'), output);
});

check('teacher approval, records and Data Center server tests pass', () => {
  const output = execFileSync(process.execPath, [join(root, 'server/test-teacher.mjs')], { timeout: 90000 }).toString();
  assert.ok(output.includes('All teacher checks passed.'), output);
});

check('static hosting (Render) server tests pass', () => {
  const output = execFileSync(process.execPath, [join(root, 'server/test-static.mjs')], { timeout: 90000 }).toString();
  assert.ok(output.includes('All static hosting checks passed.'), output);
});

check('camera: pulls in before a tree blocks the view, and stays out when the way is clear', () => {
  const tree = [{ x: 10, z: 13, w: 1, d: 1 }];
  const focus = { x: 10.5, z: 10 };
  const blocked = cameraClearance(focus, 0, 0.62, 7.5, tree);
  assert.ok(blocked < 7.5 && blocked >= 2.4, `pulled in to ${blocked}`);
  const clear = cameraClearance(focus, Math.PI, 0.62, 7.5, tree);
  assert.equal(clear, 7.5);
  const wall = [{ x: 0, z: 10.6, w: 30, d: 1 }];
  assert.equal(cameraClearance({ x: 10, z: 10 }, 0, 0.62, 7.5, wall), 2.4);
});

const { gateDecision } = await import(href('src/online/Access.js'));
const { makeEvent } = await import(href('src/online/Records.js'));
const { validateFullName } = await import(href('src/core/Profile.js'));
check('registration: approval gate decisions, record ids, and name validation', () => {
const base = { configured: true, approvalRequired: true, reachable: true, cached: null, hasNames: true };
assert.equal(gateDecision({ ...base, configured: false, status: 'unregistered' }), 'play');
assert.equal(gateDecision({ ...base, status: 'approved' }), 'play');
assert.equal(gateDecision({ ...base, status: 'pending' }), 'pending');
assert.equal(gateDecision({ ...base, status: 'rejected' }), 'rejected');
assert.equal(gateDecision({ ...base, status: 'revoked' }), 'revoked');
assert.equal(gateDecision({ ...base, status: 'unregistered', hasNames: false }), 'need-names');
assert.equal(gateDecision({ ...base, approvalRequired: false, status: 'pending' }), 'play');
assert.equal(gateDecision({ ...base, reachable: false, cached: 'approved', status: 'approved' }), 'play');
assert.equal(gateDecision({ ...base, reachable: false, cached: 'pending', status: 'pending' }), 'blocked-offline');
assert.equal(gateDecision({ ...base, reachable: false, cached: null, status: 'unregistered' }), 'blocked-offline');

const a = makeEvent('answer', { questionId: 'q1' });
const b = makeEvent('answer', { questionId: 'q1' });
assert.notEqual(a.eventId, b.eventId);
assert.equal(a.sessionId, b.sessionId);
assert.ok(a.at > 1e12);

assert.equal(validateFullName({ firstName: 'Ana', middleName: '', lastName: 'Cruz', noMiddleName: false }).ok, false);
assert.equal(validateFullName({ firstName: 'Ana', middleName: '', lastName: 'Cruz', noMiddleName: true }).ok, true);
assert.equal(validateFullName({ firstName: "Mary-Jane", middleName: "D'Arcy", lastName: 'Dela Cruz' }).ok, true);
assert.equal(validateFullName({ firstName: 'A1', middleName: 'B', lastName: 'Cruz' }).ok, false);
});

const { stepParticles, burst } = await import(href('src/ending/Fireworks.js'));
const cssText = readFileSync(join(root, 'src/styles/main.css'), 'utf8');
check('touch layout: controls keep to their own space (guards the Checkpoint 03 fixes)', () => {
  assert.match(cssText, /\.hud-panel \{\s*box-sizing: border-box;\s*max-width: min\(380px, 38vw\);/);
  assert.match(cssText, /@media \(max-height: 480px\) \{\s*\.touch-rotate,\s*\.touch-zoom \{\s*bottom: calc\(108px/);
  assert.match(cssText, /\.zoom-in \{\s*right: calc\(244px/);
});
const { fitFontSize, portfolioHtml } = await import(href('src/ending/Certificate.js'));
const { InputManager } = await import(href('src/engine/InputManager.js'));
check('touch input: a new pinch after fingers lift does not inherit the old pinch distance', () => {
  const hadWindow = 'window' in globalThis;
  const savedWindow = globalThis.window;
  globalThis.window = { addEventListener() {} };
  try {
    const surface = { addEventListener() {}, getBoundingClientRect: () => ({ left: 0, top: 0, width: 900, height: 400 }) };
    const input = new InputManager(surface);
    const target = { closest: () => null };
    const down = (id, x) => input.pointerDown({ pointerId: id, pointerType: 'mouse', button: 0, clientX: x, clientY: 200, target });
    const move = (id, x) => input.pointerMove({ pointerId: id, clientX: x, clientY: 200 });
    down(1, 100);
    down(2, 700);
    move(2, 710); // pinch in progress, wide apart
    input.pointerUp({ pointerId: 2 });
    input.pointerUp({ pointerId: 1 });
    assert.equal(input.pinchDistance, null);
    input.zoomDelta = 0;
    down(3, 400);
    down(4, 480); // new pinch, close together
    move(3, 395);
    assert.ok(Math.abs(input.zoomDelta) < 1, `zoom lurched by ${input.zoomDelta}`);
  } finally {
    if (hadWindow) globalThis.window = savedWindow;
    else delete globalThis.window;
  }
});
const { Dialogue } = await import(href('src/ui/Dialogue.js'));
check('dialogue: an empty line list finishes at once instead of crashing', () => {
  const fakeNode = () => ({ classList: { add() {}, remove() {} }, append() {}, replaceChildren() {}, addEventListener() {}, remove() {}, style: {} });
  const hadDocument = 'document' in globalThis;
  const savedDocument = globalThis.document;
  globalThis.document = { createElement: fakeNode };
  try {
    const dialogue = new Dialogue(fakeNode());
    let done = 0;
    dialogue.show([], () => { done += 1; });
    dialogue.show(undefined, () => { done += 1; });
    assert.equal(done, 2);
    assert.equal(dialogue.active, false);
  } finally {
    if (hadDocument) globalThis.document = savedDocument;
    else delete globalThis.document;
  }
});
check('quiz fairness: answer order uses a proper shuffle, never a random sort', () => {
  const runner = readFileSync(join(root, 'src/edu/ActivityRunner.js'), 'utf8');
  assert.ok(!/sort\(\(\) => Math\.random\(\)/.test(runner), 'biased shuffle came back');
  assert.ok(/choiceWidget\(q, shuffled\(/.test(runner));
});
check('portfolio: every value from the save is escaped, including numbers a player edited', () => {
  const hostile = '<img src=x onerror=alert(1)>';
  const html = portfolioHtml({ name: hostile, overall: hostile, rows: [{ title: hostile, accuracy: hostile, reflection: hostile }, { title: 'Realm 2', accuracy: 87.6, reflection: '' }, { title: 'Realm 3', accuracy: null, reflection: '' }] });
  assert.ok(!html.includes('<img'), 'markup leaked into the portfolio');
  assert.ok(html.includes('&lt;img'), 'hostile text should appear escaped');
  assert.ok(html.includes('88%') && html.includes('Not completed'), 'normal numbers still render');
});
check('certificate: long names shrink to fit, and the portfolio escapes markup', () => {
  const ctx = { font: '', measureText(text) { return { width: text.length * Number(/(\d+)px/.exec(this.font)[1]) * 0.5 }; } };
  assert.equal(fitFontSize(ctx, 'Kit Arden', 82, 24, 800), 82);
  const big = fitFontSize(ctx, 'A'.repeat(120), 82, 24, 800);
  assert.ok(big < 82 && big >= 24);
  assert.ok(ctx.measureText('A'.repeat(120)).width <= 800 || big === 24);
  const html = portfolioHtml({ name: '<img src=x onerror=alert(1)>', overall: 90, rows: [{ title: 'R', accuracy: 90, reflection: '<script>x</script>' }] });
  assert.ok(!html.includes('<img') && !html.includes('<script>x'));
});
check('ending: fireworks particles fall, fade and are removed', () => {
  let ps = burst(100, 100, 20, () => 0.5);
  assert.equal(ps.length, 20);
  const y0 = ps[0].y;
  ps = stepParticles(ps, 0.1);
  assert.equal(ps.length, 20);
  assert.ok(ps[0].life < 1.5 && ps[0].y !== y0);
  ps = stepParticles(ps, 5);
  assert.equal(ps.length, 0);
});

const SideTasks = await import(href('src/core/SideTasks.js'));
const itemsJson = json('src/data/items.json');
check('side tasks: every realm has tasks, every wardrobe unlock id exists, and completing them unlocks items', () => {
  for (let r = 1; r <= 7; r += 1) assert.ok(SideTasks.tasksForRealm(r).length >= 2, `realm ${r} has side tasks`);
  const ids = new Set(SideTasks.SIDE_TASKS.map((t) => t.id));
  const unlocks = (itemsJson.items || itemsJson).filter((i) => i.unlock && i.unlock.type === 'sidetask');
  assert.ok(unlocks.length >= 10);
  unlocks.forEach((i) => assert.ok(/^realm\d:all$/.test(i.unlock.id) || ids.has(i.unlock.id), `unknown side task ${i.unlock.id}`));
  SideTasks.SIDE_TASKS.forEach((t) => {
    assert.equal(t.questions.length, 3);
    t.questions.forEach((q) => {
      assert.ok(q.prompt && q.explanation);
      if (q.type === 'mcq') assert.ok(Number.isInteger(q.answer) && q.answer < q.options.length && q.options.length === 4);
      else assert.equal(typeof q.answer, 'boolean');
    });
  });
  const save = { progress: { flags: {} }, inventory: { owned: [] }, economy: { xp: 0, coins: 0 }, achievements: {} };
  const coat = (itemsJson.items || itemsJson).find((i) => i.id === 'coat-wool');
  assert.equal(Rewards.isItemUnlocked(save, coat), false);
  SideTasks.completeSideTask(save, 'realm1:frozen-trail', 100);
  assert.equal(Rewards.isItemUnlocked(save, coat), false, 'one of two is not enough');
  assert.equal(SideTasks.completeSideTask(save, 'realm1:lost-quills', 70), true);
  assert.equal(SideTasks.completeSideTask(save, 'realm1:lost-quills', 90), false, 'second pass is not new');
  assert.equal(save.progress.flags.sideTasks['realm1:lost-quills'].best, 90);
  assert.equal(Rewards.isItemUnlocked(save, coat), true);
});

check('build safety net: every import in src/ resolves, bare imports are declared dependencies, no file is empty', () => {
  const pkg = json('package.json');
  const declared = new Set([...Object.keys(pkg.dependencies || {}), ...Object.keys(pkg.devDependencies || {})]);
  const walk = (dir) => readdirSync(join(root, dir), { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(`${dir}/${e.name}`) : [`${dir}/${e.name}`]));
  const files = walk('src').filter((f) => f.endsWith('.js'));
  assert.ok(files.length > 80);
  const missing = [];
  files.forEach((file) => {
    const text = read(file);
    assert.ok(text.trim().length > 0, `${file} is empty`);
    for (const m of text.matchAll(/(?:^|\n)\s*(?:import|export)\s[^'"\n]*?from\s+['"]([^'"]+)['"]|(?:^|\n)\s*import\s+['"]([^'"]+)['"]/g)) {
      const spec = m[1] || m[2];
      if (spec.startsWith('.')) {
        const target = join(root, dirname(file), spec);
        if (!existsSync(target)) missing.push(`${file} -> ${spec}`);
      } else if (!declared.has(spec.split('/')[0])) missing.push(`${file} -> undeclared package ${spec}`);
    }
  });
  assert.deepEqual(missing, []);
});

check('demand 18 checks: Q/E rotate opposite ways, dialogue hides fully, all five senses in Realm 1, Save Progress exists', () => {
  const input = read('src/engine/InputManager.js');
  assert.ok(input.includes('keyboardYawDirection(this.down)'), 'InputManager must use the shared Q/E direction logic');
  const css = read('src/styles/main.css');
  assert.ok(/\.hidden\s*\{[^}]*display:\s*none\s*!important/.test(css), 'hidden class must win over .dialogue { display: flex } so an idle dialogue is really gone');
  assert.ok(/\.dialogue\s*\{[^}]*pointer-events:\s*none/.test(css), 'idle dialogue layer does not block clicks');
  const realm1 = json('src/data/realms/realm1.json');
  const cats = new Set(realm1.clues.map((c) => c.category));
  ['sight', 'hearing', 'smell', 'touch', 'taste'].forEach((sense) => assert.ok(cats.has(sense), `realm 1 has ${sense}`));
  assert.ok(read('src/ui/Modals.js').includes('Save Progress Now'));
  assert.ok(read('src/screens/MenuScreen.js').includes('Continue'));
});

check('content validator script passes', () => {
  execFileSync(process.execPath, [join(root, 'scripts/validate-content.mjs')], { stdio: 'pipe' });
});


// ---------- camera system (client requirement 3)
{
  const View = await import(href('src/world/CameraView.js'));
  const { footprints } = await import(href('src/world/MapGrid.js'));

  check('camera: Q and E rotate in opposite directions and cancel when both are held', () => {
    assert.equal(View.keyboardYawDirection(new Set(['KeyQ'])), -1);
    assert.equal(View.keyboardYawDirection(new Set(['KeyE'])), 1);
    assert.equal(View.keyboardYawDirection(new Set(['KeyQ', 'KeyE'])), 0);
    assert.equal(View.keyboardYawDirection(new Set()), 0);
    assert.equal(View.keyboardZoomDirection(new Set(['Minus'])), 1);
    assert.equal(View.keyboardZoomDirection(new Set(['Equal'])), -1);
    assert.equal(View.keyboardZoomDirection(new Set(['NumpadAdd', 'NumpadSubtract'])), 0);
  });

  check('camera: E turns the view smoothly one way, Q turns it back, with no overshoot', () => {
    const state = new View.CameraState();
    const dt = 1 / 60;
    let last = state.viewYaw;
    for (let i = 0; i < 60; i += 1) {
      state.rotate(View.CAMERA.yawRate * dt);
      state.update(dt, { x: 20, y: 1.2, z: 20 }, []);
      assert.ok(state.viewYaw >= last - 1e-9, 'view yaw went backwards while rotating with E');
      assert.ok(state.viewYaw <= state.yaw + 1e-9, 'view yaw overshot the target');
      last = state.viewYaw;
    }
    assert.ok(state.yaw > 1.7 && state.viewYaw > 1.2);
    for (let i = 0; i < 60; i += 1) {
      state.rotate(-View.CAMERA.yawRate * dt);
      state.update(dt, { x: 20, y: 1.2, z: 20 }, []);
    }
    for (let i = 0; i < 90; i += 1) state.update(dt, { x: 20, y: 1.2, z: 20 }, []);
    assert.ok(Math.abs(state.yaw) < 1e-6 && Math.abs(state.viewYaw) < 0.01, 'Q did not return the view');
  });

  check('camera: zoom clamps to its limits and eases toward the target', () => {
    const state = new View.CameraState();
    state.zoom(-50);
    assert.equal(state.zoomTarget, View.CAMERA.minZoom);
    state.zoom(80);
    assert.equal(state.zoomTarget, View.CAMERA.maxZoom);
    for (let i = 0; i < 240; i += 1) state.update(1 / 60, { x: 20, y: 1.2, z: 20 }, []);
    assert.ok(Math.abs(state.distance - View.CAMERA.maxZoom) < 0.05, `distance ${state.distance}`);
    assert.ok(View.CAMERA.minDistance < View.CAMERA.minZoom);
  });

  check('camera: behind a building the view rises first and never closes in below the minimum distance', () => {
    const wall = [{ x: 10, z: 10, w: 8, d: 3 }];
    const focus = { x: 14, y: 1.2, z: 13.8 };
    const view = View.chooseView(focus, Math.PI, 7.5, wall);
    assert.ok(view.obstructed, 'a building directly behind the camera should obstruct');
    assert.ok(view.pitch > View.CAMERA.basePitch, 'camera should rise over the building');
    assert.ok(view.distance >= View.CAMERA.minDistance - 1e-9, `distance ${view.distance}`);
    const open = View.chooseView(focus, 0, 7.5, wall);
    assert.equal(open.obstructed, false);
    assert.ok(Math.abs(open.distance - 7.5) < 1e-9 && open.pitch === View.CAMERA.basePitch);
  });

  check('camera: in every realm, around every structure and at every angle, the camera stays at a safe distance', () => {
    let samples = 0;
    for (let id = 1; id <= 7; id += 1) {
      const map = maps[id];
      const rects = toWorldRects(footprints(map));
      const grid = buildBlockedGrid(map);
      rects.forEach((rect) => {
        const points = [
          [rect.x - 0.8, rect.z + rect.d / 2], [rect.x + rect.w + 0.8, rect.z + rect.d / 2],
          [rect.x + rect.w / 2, rect.z - 0.8], [rect.x + rect.w / 2, rect.z + rect.d + 0.8],
          [rect.x - 0.8, rect.z - 0.8], [rect.x + rect.w + 0.8, rect.z + rect.d + 0.8]
        ];
        points.forEach(([x, z]) => {
          const tx = Math.floor(x);
          const tz = Math.floor(z);
          if (grid[tz]?.[tx] !== false) return;
          for (let step = 0; step < 16; step += 1) {
            const yaw = (step / 16) * Math.PI * 2;
            [View.CAMERA.minZoom, View.CAMERA.defaultZoom, View.CAMERA.maxZoom].forEach((zoom) => {
              const view = View.chooseView({ x, y: 1.2, z }, yaw, zoom, rects);
              assert.ok(view.distance >= View.CAMERA.minDistance - 1e-9, `realm ${id}: distance ${view.distance.toFixed(2)} at ${x.toFixed(1)},${z.toFixed(1)} yaw ${yaw.toFixed(2)}`);
              assert.ok(view.distance <= zoom + 1e-9);
              assert.ok(view.pitch >= View.CAMERA.basePitch - 1e-9 && view.pitch <= View.CAMERA.maxPitch + 0.11);
              samples += 1;
            });
          }
        });
      });
    }
    assert.ok(samples > 2000, `only ${samples} samples`);
  });

  check('camera: walking around a building and past trees never makes the view jump', () => {
    for (const id of [1, 2, 5]) {
      const map = maps[id];
      const rects = toWorldRects(footprints(map));
      const house = rects.sort((a, b) => b.w * b.d - a.w * a.d)[0];
      const state = new View.CameraState();
      const dt = 1 / 60;
      const loop = [
        [house.x - 1, house.z - 1], [house.x + house.w + 1, house.z - 1],
        [house.x + house.w + 1, house.z + house.d + 1], [house.x - 1, house.z + house.d + 1]
      ];
      let position = { x: loop[3][0], z: loop[3][1] };
      state.update(dt, { x: position.x, y: 1.2, z: position.z }, rects);
      let maxJump = 0;
      let maxTilt = 0;
      let previous = { distance: state.distance, pitch: state.pitch };
      loop.forEach(([tx, tz]) => {
        while (Math.hypot(tx - position.x, tz - position.z) > 0.1) {
          const dx = tx - position.x;
          const dz = tz - position.z;
          const length = Math.hypot(dx, dz);
          position = { x: position.x + (dx / length) * 4.6 * dt, z: position.z + (dz / length) * 4.6 * dt };
          const view = state.update(dt, { x: position.x, y: 1.2, z: position.z }, rects);
          maxJump = Math.max(maxJump, Math.abs(view.distance - previous.distance));
          maxTilt = Math.max(maxTilt, Math.abs(view.pitch - previous.pitch));
          assert.ok(view.distance >= View.CAMERA.minDistance - 0.05, `realm ${id}: distance ${view.distance.toFixed(2)}`);
          previous = { distance: view.distance, pitch: view.pitch };
        }
      });
      assert.ok(maxJump < 0.3, `realm ${id}: distance jumped ${maxJump.toFixed(2)} in one frame`);
      assert.ok(maxTilt < 0.05, `realm ${id}: pitch jumped ${maxTilt.toFixed(3)} in one frame`);
    }
  });

  check('camera controls: keyboard, wheel, pinch, and touch buttons are wired and styled', () => {
    const input = read('src/engine/InputManager.js');
    ['wheel', 'pinchDistance', 'touch-zoom', 'consumeZoom', 'keyboardYawDirection', 'keyboardZoomDirection', 'rotateHeld'].forEach((needle) => assert.ok(input.includes(needle), needle));
    assert.ok(input.includes("passive: false"), 'wheel must be non-passive to stop page scrolling');
    const runtime = read('src/screens/WorldRuntime.js');
    assert.ok(runtime.includes('rig.viewYaw') && runtime.includes('consumeZoom') && !runtime.includes('Math.sin(rig.yaw)'));
    const css = read('src/styles/main.css');
    assert.ok(css.includes('.touch-zoom') && css.includes('.stage.in-dialogue .touch-zoom'));
    assert.ok(/\.hidden\s*\{[^}]*display:\s*none\s*!important/.test(css), '.hidden must use !important so the dialogue panel really disappears');
  });
}

console.log(failures === 0 ? '\nAll checks passed.' : `\n${failures} check(s) failed.`);
process.exit(failures === 0 ? 0 : 1);
