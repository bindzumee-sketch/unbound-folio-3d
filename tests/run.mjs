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

check('every screen used by the app exists and exports its factory', () => {
  const app = readFileSync(join(root, 'src/app/App.js'), 'utf8');
  for (const name of ['Menu', 'Settings', 'Credits', 'Creator', 'Intro', 'Game']) {
    assert.ok(app.includes(`create${name}Screen`), name);
    const file = readFileSync(join(root, `src/screens/${name}Screen.js`), 'utf8');
    assert.ok(file.includes(`export function create${name}Screen`), `${name} export`);
  }
});

const map = JSON.parse(readFileSync(join(root, 'src/data/maps/stratford.json'), 'utf8'));
const realm1 = JSON.parse(readFileSync(join(root, 'src/data/realms/realm1.json'), 'utf8'));
const href = (path) => pathToFileURL(join(root, path)).href;
const { buildBlockedGrid, reachableTiles, blockedRects } = await import(href('src/world/MapGrid.js'));
const { resolveMove, toWorldRects, circleHitsRect } = await import(href('src/world/Collision.js'));
const { computeAccuracy } = await import(href('src/core/Scoring.js'));
const { shade } = await import(href('src/core/color.js'));

const grid = buildBlockedGrid(map);
const reachable = reachableTiles(grid, map.spawn);

check('map: every NPC, clue, and the scroll is reachable from spawn', () => {
  const points = [
    ...realm1.npcs.map((n) => ({ name: n.id, ...n.tile })),
    ...realm1.senseSpots.map((s) => ({ name: s.id, ...s.tile })),
    { name: 'scroll', ...realm1.scroll.tile }
  ];
  points.forEach((p) => {
    assert.equal(grid[p.y][p.x], false, `${p.name} on blocked tile`);
    assert.ok(reachable.has(`${p.x},${p.y}`), `${p.name} unreachable`);
  });
});

const rects = toWorldRects(blockedRects(map));
const bounds = { minX: 0, maxX: map.width, minZ: 0, maxZ: map.height };
const options = { rects, circles: [], radius: 0.3, bounds };

function walk3d(start, direction, steps) {
  let position = { ...start };
  for (let i = 0; i < steps; i += 1) {
    position = resolveMove(position, { x: direction.x * 0.075, z: direction.z * 0.075 }, options);
  }
  return position;
}

check('collision: spawn is clear of every solid', () => {
  assert.ok(!rects.some((rect) => circleHitsRect(map.spawn.x + 0.5, map.spawn.y + 0.5, 0.3, rect)));
});

check('collision: player crosses the bridge from south bank to north bank', () => {
  const end = walk3d({ x: 20.5, z: 17.5 }, { x: 0, z: -1 }, 120);
  assert.ok(end.z < 12, `stopped at z=${end.z}`);
});

check('collision: player cannot walk into the river beside the bridge', () => {
  const end = walk3d({ x: 17.5, z: 17.5 }, { x: 0, z: -1 }, 120);
  assert.ok(end.z >= map.river.y + map.river.h, `entered river at z=${end.z}`);
});

check('collision: player cannot walk through the school', () => {
  const school = map.buildings.find((b) => b.id === 'school');
  const end = walk3d({ x: school.x + 3.5, z: school.y + school.h + 1.5 }, { x: 0, z: -1 }, 80);
  assert.ok(end.z >= school.y + school.h, `entered school at z=${end.z}`);
});

check('collision: player slides along a wall', () => {
  const school = map.buildings.find((b) => b.id === 'school');
  const start = { x: school.x + 3.5, z: school.y + school.h + 0.35 };
  const end = walk3d(start, { x: 0.7, z: -0.7 }, 40);
  assert.ok(end.x > start.x + 1, 'did not slide');
});

check('collision: map bounds hold', () => {
  const end = walk3d({ x: 3.5, z: 26.5 }, { x: -1, z: 1 }, 200);
  assert.ok(end.x >= 0.3 && end.z <= map.height - 0.3);
});

check('collision: NPC circles block movement', () => {
  const blocking = { ...options, circles: [{ x: 10, z: 10, r: 0.45 }] };
  let position = { x: 9, z: 10 };
  for (let i = 0; i < 40; i += 1) position = resolveMove(position, { x: 0.075, z: 0 }, blocking);
  assert.ok(position.x < 9.3, `walked into NPC at x=${position.x}`);
});

check('realm1: clues, rounds, lesson, reflection all valid', () => {
  for (const category of ['sight', 'sound', 'smell']) {
    assert.equal(realm1.senseSpots.filter((s) => s.category === category).length, 2);
  }
  realm1.rounds.forEach((round, i) => {
    assert.equal(round.options.filter((o) => o.correct).length, 1, `round ${i + 1}`);
    assert.ok(round.options.length >= 3);
  });
  const phrases = realm1.senseSpots.map((s) => s.phrase.toLowerCase().replace(/[^a-z ]/g, ''));
  realm1.rounds.slice(0, 3).forEach((round) => {
    const correct = round.options.find((o) => o.correct).text.toLowerCase().replace(/[^a-z ]/g, '');
    assert.ok(phrases.includes(correct));
  });
  assert.ok(realm1.lesson.slides.length >= 3 && realm1.reflection.minWords > 0);
});

check('scoring and shade helpers', () => {
  assert.equal(computeAccuracy(3, 4), 75);
  assert.equal(computeAccuracy(0, 0), 0);
  assert.equal(shade(0xffffff, 2), 0xffffff);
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
const kitOptions = JSON.parse(readFileSync(join(root, 'src/data/characters/kit-options.json'), 'utf8'));

check('save: create, reload, and sanitize', () => {
  assert.equal(SaveSystem.hasSave(), false);
  SaveSystem.create({ ...defaultAppearance(), hair: kitOptions.hair[2], hairStyle: 'long' });
  const loaded = SaveSystem.load();
  assert.equal(loaded.appearance.hairStyle, 'long');
  assert.equal(loaded.progress.scene, 'IntroScene');
  SaveSystem.create({ skin: '#000000', hairStyle: 'mohawk' });
  assert.deepEqual(SaveSystem.load().appearance, defaultAppearance());
});

check('save: corrupt data rejected, clear works', () => {
  store.set('unbound-folio:save', '{bad');
  assert.equal(SaveSystem.load(), null);
  SaveSystem.create(defaultAppearance());
  SaveSystem.clear();
  assert.equal(SaveSystem.hasSave(), false);
});

check('realm progress: state persists and completion records the shard', () => {
  SaveSystem.create(defaultAppearance());
  saveRealmState('realm1', 'Realm1Scene', { stage: 'gather', details: ['a'] });
  const state = loadRealmState('realm1', { stage: 'intro', details: [], extra: 1 });
  assert.equal(state.stage, 'gather');
  assert.equal(state.extra, 1);
  saveRealmState('realm1', 'Realm1Scene', { stage: 'done' }, (save) => save.progress.shards.push(1));
  assert.deepEqual(SaveSystem.load().progress.shards, [1]);
  assert.equal(SaveSystem.load().progress.scene, 'Realm1Scene');
});

check('settings: persistence and corrupt data', () => {
  SettingsStore.set('reducedMotion', true);
  assert.equal(SettingsStore.get().reducedMotion, true);
  store.set('unbound-folio:settings', '%%%');
  assert.equal(SettingsStore.get().reducedMotion, false);
});

console.log(failures === 0 ? '\nAll checks passed.' : `\n${failures} check(s) failed.`);
process.exit(failures === 0 ? 0 : 1);
