import { createHash } from 'node:crypto';
import { readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { join, relative, resolve } from 'node:path';

function walk(dir) {
  return readdirSync(dir).flatMap((entry) => {
    const full = join(dir, entry);
    return statSync(full).isDirectory() ? walk(full) : [full];
  });
}

export function injectServiceWorker(outDir) {
  const root = resolve(outDir);
  const files = walk(root)
    .map((file) => relative(root, file).split('\\').join('/'))
    .filter((file) => !['sw.js', 'config.json'].includes(file) && !file.startsWith('videos/') && !file.endsWith('.map'));
  const build = createHash('sha1').update(files.join('|') + Date.now()).digest('hex').slice(0, 10);
  const swPath = join(root, 'sw.js');
  const source = readFileSync(swPath, 'utf8').replace('__BUILD_ID__', build).replace('__PRECACHE__', JSON.stringify(['./', ...files]));
  writeFileSync(swPath, source);
  return { build, files };
}
