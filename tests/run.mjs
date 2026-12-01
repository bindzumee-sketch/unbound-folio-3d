import { execFileSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, readdirSync, statSync, writeFileSync, mkdirSync, cpSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import assert from 'node:assert/strict';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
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

function walk(dir) {
  return readdirSync(dir).flatMap((entry) => {
    const full = join(dir, entry);
    return statSync(full).isDirectory() ? walk(full) : [full];
  });
}

const sources = walk(join(root, 'src')).filter((file) => file.endsWith('.js'));
for (const file of sources) {
  check(`syntax ${file.replace(root, '')}`, () => {
    execFileSync(process.execPath, ['--check', file], { stdio: 'pipe' });
  });
}

const importPattern = /(?:from|import)\s+['"](\.[^'"]+)['"]/g;
for (const file of sources) {
  check(`imports resolve ${file.replace(root, '')}`, () => {
    for (const match of readFileSync(file, 'utf8').matchAll(importPattern)) {
      assert.ok(existsSync(join(dirname(file), match[1])), `missing import ${match[1]}`);
    }
  });
}

check('app registers every screen and each exports its factory', () => {
  const app = readFileSync(join(root, 'src/app/App.js'), 'utf8');
  for (const name of ['Menu', 'Settings', 'Credits', 'Creator', 'Intro', 'Game', 'Nexus', 'Ending']) {
    assert.ok(app.includes(`create${name}Screen`), name);
    assert.ok(readFileSync(join(root, `src/screens/${name}Screen.js`), 'utf8').includes(`export function create${name}Screen`), `${name} export`);
  }
});

const json = (path) => JSON.parse(readFileSync(join(root, path), 'utf8'));
const mapFiles = { 1: 'stratford', 2: 'orchard', 3: 'heath', 4: 'venice', 5: 'arden', 6: 'elsinore', 7: 'globe' };
const realms = {};
const maps = {};
for (let id = 1; id <= 7; id += 1) {
  realms[id] = json(`src/data/realms/realm${id}.json`);
  maps[id] = json(`src/data/maps/${mapFiles[id]}.json`);
}
const nexus = json('src/data/maps/nexus.json');
const href = (path) => pathToFileURL(join(root, path)).href;
const { buildBlockedGrid, reachableTiles, blockedRects } = await import(href('src/world/MapGrid.js'));
const { resolveMove, toWorldRects, circleHitsRect } = await import(href('src/world/Collision.js'));
const { computeAccuracy, overallAccuracy, realmAccuracies } = await import(href('src/core/Scoring.js'));
const { shade } = await import(href('src/core/color.js'));
const { coherenceScore } = await import(href('src/minigames/boss.js'));

for (let id = 1; id <= 7; id += 1) {
  const realm = realms[id];
  const map = maps[id];
  const grid = buildBlockedGrid(map);
  const reach = reachableTiles(grid, map.spawn);

  check(`realm ${id}: map theme and layout valid`, () => {
    assert.ok(map.theme.corrupt && map.theme.restored, 'palettes');
    for (const key of ['background', 'hemiSky', 'hemiGround', 'hemiIntensity', 'sun', 'sunIntensity', 'fog']) {
      assert.ok(map.theme.corrupt[key] !== undefined && map.theme.restored[key] !== undefined, key);
    }
    assert.equal(grid[map.spawn.y][map.spawn.x], false, 'spawn blocked');
  });

  check(`realm ${id}: NPCs, clues, and scroll are reachable and distinct`, () => {
    const points = [
      ...realm.npcs.map((n) => ({ name: n.id, ...n.tile })),
      ...realm.clues.map((c) => ({ name: c.id, ...c.tile })),
      { name: 'scroll', ...realm.scroll.tile }
    ];
    const seen = new Set();
    points.forEach((p) => {
      const key = `${p.x},${p.y}`;
      assert.ok(!seen.has(key), `${p.name} shares a tile`);
      seen.add(key);
      assert.equal(grid[p.y][p.x], false, `${p.name} on blocked tile`);
      assert.ok(reach.has(key), `${p.name} unreachable`);
    });
  });

  check(`realm ${id}: structure and content complete`, () => {
    assert.equal(realm.clues.length, 6);
    assert.ok(realm.npcs.some((n) => n.id === realm.introNpc), 'intro npc');
    assert.ok(realm.npcs.some((n) => n.id === realm.challenge.npc), 'challenge npc');
    const stages = ['intro', 'gather', 'scroll', 'writing', 'reflect', 'done'];
    const intro = realm.npcs.find((n) => n.id === realm.introNpc);
    stages.forEach((stage) => assert.ok(intro.lines[stage]?.length, `intro npc missing ${stage}`));
    const challenger = realm.npcs.find((n) => n.id === realm.challenge.npc);
    assert.ok(challenger.lines.writing?.length && challenger.lines.done?.length, 'challenge npc lines');
    realm.npcs.forEach((n) => assert.ok(n.lines.default || n.lines.intro, `${n.id} has no lines`));
    assert.ok(realm.lesson.slides.length >= 3 && realm.reflection.minWords > 0);
    assert.ok(realm.arrival.length >= 1 && realm.thawLines.length >= 1);
    const texts = [];
    const collect = (node) => {
      if (Array.isArray(node)) node.forEach(collect);
      else if (node && typeof node === 'object') {
        if (typeof node.text === 'string' && typeof node.speaker === 'string') texts.push(node);
        Object.values(node).forEach(collect);
      }
    };
    collect(realm);
    texts.forEach((line) => assert.ok(line.text.trim() && line.speaker.trim(), 'empty line'));
  });
}

check('challenge data: rounds (realm 1)', () => {
  const c = realms[1].challenge;
  assert.equal(c.type, 'rounds');
  c.rounds.forEach((round) => {
    assert.equal(round.options.filter((o) => o.correct).length, 1);
    assert.ok(round.options.length >= 3);
  });
});

check('challenge data: duel (realm 2) is winnable and losable', () => {
  const c = realms[2].challenge;
  assert.equal(c.type, 'duel');
  let devotion = 0;
  let danger = 0;
  c.turns.forEach((turn) => {
    const best = turn.options.filter((o) => o.best);
    assert.equal(best.length, 1);
    devotion += best[0].devotion;
    danger = Math.max(0, danger + best[0].danger);
  });
  assert.ok(devotion >= c.devotionGoal, 'cannot reach goal');
  assert.ok(danger < c.dangerLimit, 'best path fails');
  const worst = c.turns.reduce((sum, turn) => sum + Math.max(...turn.options.map((o) => o.danger)), 0);
  assert.ok(worst >= c.dangerLimit, 'cannot lose');
});

check('challenge data: sort (realm 3)', () => {
  const c = realms[3].challenge;
  const ids = new Set(c.buckets.map((b) => b.id));
  c.cards.forEach((card) => assert.ok(ids.has(card.bucket) && card.feedback));
  ids.forEach((id) => assert.ok(c.cards.some((card) => card.bucket === id), `bucket ${id} unused`));
  assert.equal(c.finalQuestion.options.filter((o) => o.correct).length, 1);
});

check('challenge data: courtroom (realm 4)', () => {
  const c = realms[4].challenge;
  c.partA.forEach((item) => assert.equal(item.options.filter((o) => o.correct).length, 1));
  assert.equal(c.partB.cards.filter((card) => card.good).length, c.partB.picks);
  assert.ok(c.partB.cards.length > c.partB.picks);
});

check('challenge data: timeline (realm 5)', () => {
  const c = realms[5].challenge;
  assert.equal(c.slots.length, c.events.length);
  assert.deepEqual([...c.events.map((e) => e.slot)].sort(), c.slots.map((_, i) => i));
  assert.equal(c.irony.options.filter((o) => o.correct).length, 1);
});

check('challenge data: mousetrap (realm 6) is winnable and losable', () => {
  const c = realms[6].challenge;
  const best = c.steps.reduce((sum, step) => sum + step.options.find((o) => o.best).delta, 0);
  const missOne = best - Math.min(...c.steps.map((s) => s.options.find((o) => o.best).delta - Math.max(...s.options.filter((o) => !o.best).map((o) => o.delta))));
  assert.ok(best >= c.goal, 'cannot win');
  assert.ok(missOne >= c.goal, 'a single miss should still allow a win');
  const worst = c.steps.reduce((sum, step) => sum + Math.max(...step.options.filter((o) => !o.best).map((o) => o.delta)), 0);
  assert.ok(worst < c.goal, 'cannot lose');
  c.steps.forEach((step) => assert.equal(step.options.filter((o) => o.best).length, 1));
  assert.ok(c.reactions[0].min === 0);
});

check('challenge data: boss (realm 7)', () => {
  const c = realms[7].challenge;
  const elements = new Set(['character', 'setting', 'plot', 'conflict', 'dialogue']);
  c.waves.forEach((wave) => assert.ok(elements.has(wave.element) && wave.restored && wave.explain));
  for (const group of ['setting', 'conflict', 'tone']) {
    assert.equal(c.resolution[group].length, 3);
    assert.ok(c.resolution[group].some((o) => o.tag === 'hope') && c.resolution[group].some((o) => o.tag === 'tragic') && c.resolution[group].some((o) => o.tag === 'void'));
  }
  const pick = (tag) => ({ setting: c.resolution.setting.find((o) => o.tag === tag), conflict: c.resolution.conflict.find((o) => o.tag === tag), tone: c.resolution.tone.find((o) => o.tag === tag) });
  assert.equal(coherenceScore(pick('hope')), 100);
  assert.equal(coherenceScore(pick('tragic')), 100);
  assert.equal(coherenceScore({ ...pick('hope'), tone: pick('tragic').tone }), 67);
  assert.equal(coherenceScore({ setting: pick('void').setting, conflict: pick('hope').conflict, tone: pick('tragic').tone }), 33);
});

check('nexus: seven portals, library, and all interaction points reachable', () => {
  const grid = buildBlockedGrid(nexus);
  const reach = reachableTiles(grid, nexus.spawn);
  const portals = nexus.props.filter((p) => p.type === 'portal');
  assert.equal(portals.length, 7);
  portals.forEach((p) => {
    const x = Math.floor(p.x + p.w / 2);
    const y = Math.floor(p.y + p.h + 1.2);
    assert.ok(reach.has(`${x},${y}`), `portal ${p.portal} front unreachable`);
  });
  [[15, 9], [15, 15]].forEach(([x, y]) => assert.ok(reach.has(`${x},${y}`), `${x},${y}`));
});

const rectsFor = (map) => toWorldRects(blockedRects(map));
function walk3d(map, start, direction, steps, circles = []) {
  const options = { rects: rectsFor(map), circles, radius: 0.3, bounds: { minX: 0, maxX: map.width, minZ: 0, maxZ: map.height } };
  let position = { ...start };
  for (let i = 0; i < steps; i += 1) position = resolveMove(position, { x: direction.x * 0.075, z: direction.z * 0.075 }, options);
  return position;
}

check('collision: Stratford bridge crossing, river block, building block, sliding, bounds', () => {
  const map = maps[1];
  assert.ok(!rectsFor(map).some((r) => circleHitsRect(map.spawn.x + 0.5, map.spawn.y + 0.5, 0.3, r)));
  assert.ok(walk3d(map, { x: 20.5, z: 17.5 }, { x: 0, z: -1 }, 120).z < 12, 'bridge');
  assert.ok(walk3d(map, { x: 17.5, z: 17.5 }, { x: 0, z: -1 }, 120).z >= 16, 'river');
  const school = map.buildings.find((b) => b.id === 'school');
  assert.ok(walk3d(map, { x: school.x + 3.5, z: school.y + school.h + 1.5 }, { x: 0, z: -1 }, 80).z >= school.y + school.h, 'school');
  const start = { x: school.x + 3.5, z: school.y + school.h + 0.35 };
  assert.ok(walk3d(map, start, { x: 0.7, z: -0.7 }, 40).x > start.x + 1, 'slide');
  const corner = walk3d(map, { x: 3.5, z: 26.5 }, { x: -1, z: 1 }, 200);
  assert.ok(corner.x >= 0.3 && corner.z <= map.height - 0.3, 'bounds');
});

check('collision: Venice Rialto bridge crossable and canal blocked; vertical canal bridge crossable', () => {
  const map = maps[4];
  assert.ok(walk3d(map, { x: 17.5, z: 16.5 }, { x: 0, z: -1 }, 120).z < 11, 'rialto');
  assert.ok(walk3d(map, { x: 13.5, z: 16.5 }, { x: 0, z: -1 }, 120).z >= 15, 'canal');
  assert.ok(walk3d(map, { x: 6.5, z: 9.5 }, { x: 1, z: 0 }, 120).x > 12, 'vertical canal bridge');
});

check('collision: NPC circles block movement', () => {
  let position = { x: 9, z: 10 };
  const options = { rects: [], circles: [{ x: 10, z: 10, r: 0.45 }], radius: 0.3, bounds: { minX: 0, maxX: 40, minZ: 0, maxZ: 40 } };
  for (let i = 0; i < 40; i += 1) position = resolveMove(position, { x: 0.075, z: 0 }, options);
  assert.ok(position.x < 9.3);
});

check('scoring helpers', () => {
  assert.equal(computeAccuracy(3, 4), 75);
  assert.equal(computeAccuracy(0, 0), 0);
  assert.equal(shade(0xffffff, 2), 0xffffff);
  const flags = { realm1: { accuracy: 100 }, realm2: { accuracy: 80 }, realm3: { accuracy: 60 }, realm4: {} };
  assert.deepEqual(realmAccuracies(flags), { 1: 100, 2: 80, 3: 60 });
  assert.equal(overallAccuracy(flags), 80);
  assert.equal(overallAccuracy({}), 0);
});

const tmp = mkdtempSync(join(tmpdir(), 'folio3d-'));
mkdirSync(join(tmp, 'data/characters'), { recursive: true });
mkdirSync(join(tmp, 'core'), { recursive: true });
cpSync(join(root, 'src/data/characters/kit-options.json'), join(tmp, 'data/characters/kit-options.json'));
cpSync(join(root, 'src/core/SettingsStore.js'), join(tmp, 'core/SettingsStore.js'));
cpSync(join(root, 'src/core/RealmProgress.js'), join(tmp, 'core/RealmProgress.js'));
writeFileSync(join(tmp, 'package.json'), '{"type":"module"}');
writeFileSync(
  join(tmp, 'core/SaveSystem.js'),
  readFileSync(join(root, 'src/core/SaveSystem.js'), 'utf8').replace(
    "'../data/characters/kit-options.json';",
    "'../data/characters/kit-options.json' with { type: 'json' };"
  )
);
const store = new Map();
globalThis.localStorage = {
  getItem: (key) => (store.has(key) ? store.get(key) : null),
  setItem: (key, value) => store.set(key, String(value)),
  removeItem: (key) => store.delete(key)
};
const tmpHref = (path) => pathToFileURL(join(tmp, path)).href;
const { SaveSystem, defaultAppearance } = await import(tmpHref('core/SaveSystem.js'));
const { SettingsStore } = await import(tmpHref('core/SettingsStore.js'));
const { loadRealmState, saveRealmState } = await import(tmpHref('core/RealmProgress.js'));
const kitOptions = json('src/data/characters/kit-options.json');

check('save: create, reload, sanitize, corrupt, clear', () => {
  assert.equal(SaveSystem.hasSave(), false);
  SaveSystem.create({ ...defaultAppearance(), hair: kitOptions.hair[2], hairStyle: 'long' });
  assert.equal(SaveSystem.load().appearance.hairStyle, 'long');
  assert.equal(SaveSystem.load().progress.scene, 'IntroScene');
  SaveSystem.create({ skin: '#000000', hairStyle: 'mohawk' });
  assert.deepEqual(SaveSystem.load().appearance, defaultAppearance());
  store.set('unbound-folio:save', '{bad');
  assert.equal(SaveSystem.load(), null);
  SaveSystem.create(defaultAppearance());
  SaveSystem.clear();
  assert.equal(SaveSystem.hasSave(), false);
});

check('realm progress: state persists and completion records the shard', () => {
  SaveSystem.create(defaultAppearance());
  saveRealmState('realm2', 'Realm2Scene', { stage: 'gather', details: ['a'] });
  const state = loadRealmState('realm2', { stage: 'intro', details: [], extra: 1 });
  assert.equal(state.stage, 'gather');
  assert.equal(state.extra, 1);
  saveRealmState('realm2', 'Realm2Scene', { stage: 'done' }, (save) => save.progress.shards.push(2));
  assert.deepEqual(SaveSystem.load().progress.shards, [2]);
  assert.equal(SaveSystem.load().progress.scene, 'Realm2Scene');
});

check('settings: voice and motion persist, rates cycle, corrupt data falls back', () => {
  assert.equal(SettingsStore.get().voice, true);
  assert.equal(SettingsStore.get().voiceRate, 1);
  SettingsStore.set('reducedMotion', true);
  SettingsStore.set('voice', false);
  assert.equal(SettingsStore.get().reducedMotion, true);
  assert.equal(SettingsStore.get().voice, false);
  assert.equal(SettingsStore.cycleVoiceRate().voiceRate, 1.15);
  assert.equal(SettingsStore.cycleVoiceRate().voiceRate, 0.85);
  store.set('unbound-folio:settings', '%%%');
  assert.equal(SettingsStore.get().voice, true);
});

console.log(failures === 0 ? '\nAll checks passed.' : `\n${failures} check(s) failed.`);
process.exit(failures === 0 ? 0 : 1);
