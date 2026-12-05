import { mkdirSync, readFileSync, writeFileSync, renameSync, existsSync } from 'node:fs';
import { join } from 'node:path';

export function createStore(dir) {
  const files = { players: {}, saves: {}, leaderboard: {}, students: {}, events: {}, settings: {} };
  if (dir) {
    mkdirSync(dir, { recursive: true });
    Object.keys(files).forEach((name) => {
      const path = join(dir, `${name}.json`);
      if (existsSync(path)) {
        try {
          files[name] = JSON.parse(readFileSync(path, 'utf8'));
        } catch {
          files[name] = {};
        }
      }
    });
  }
  const timers = {};
  const flush = (name) => {
    if (!dir) return;
    clearTimeout(timers[name]);
    timers[name] = setTimeout(() => {
      const path = join(dir, `${name}.json`);
      writeFileSync(`${path}.tmp`, JSON.stringify(files[name]));
      renameSync(`${path}.tmp`, path);
    }, 300);
  };
  return {
    get: (name, key) => files[name][key],
    set(name, key, value) {
      files[name][key] = value;
      flush(name);
    },
    all: (name) => files[name]
  };
}
