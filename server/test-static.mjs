import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createApp } from './index.js';

let failures = 0;
const check = async (name, fn) => {
  try {
    await fn();
    console.log(`PASS ${name}`);
  } catch (error) {
    failures += 1;
    console.log(`FAIL ${name}\n  ${error.message}`);
  }
};

const root = mkdtempSync(join(tmpdir(), 'folio-static-'));
mkdirSync(join(root, 'assets'));
writeFileSync(join(root, 'index.html'), '<!doctype html><title>game</title>');
writeFileSync(join(root, 'assets', 'app-abc123.js'), 'console.log(1)');
writeFileSync(join(root, 'sw.js'), '// sw');
writeFileSync(join(root, '..', 'folio-secret.txt'), 'secret');

const app = createApp({ staticDir: root, teacherPassword: 'pw', requireApproval: true });
const port = await app.listen(0);
const base = `http://127.0.0.1:${port}`;

await check('serves the game page at / with safe headers', async () => {
  const r = await fetch(`${base}/`);
  assert.equal(r.status, 200);
  assert.match(r.headers.get('content-type'), /text\/html/);
  assert.equal(r.headers.get('x-content-type-options'), 'nosniff');
  assert.equal(r.headers.get('cache-control'), 'no-cache');
});

await check('hashed assets are cached long, service worker is not', async () => {
  const a = await fetch(`${base}/assets/app-abc123.js`);
  assert.match(a.headers.get('cache-control'), /immutable/);
  assert.match(a.headers.get('content-type'), /javascript/);
  assert.equal((await fetch(`${base}/sw.js`)).headers.get('cache-control'), 'no-cache');
});

await check('config.json points the game at its own origin (https behind a proxy)', async () => {
  const { request } = await import('node:http');
  const r = await new Promise((resolve, reject) => {
    const req = request({ host: '127.0.0.1', port, path: '/config.json', headers: { host: 'folio.example.com', 'x-forwarded-proto': 'https' } }, (res) => {
      let body = '';
      res.on('data', (d) => (body += d));
      res.on('end', () => resolve({ headers: res.headers, body }));
    });
    req.on('error', reject);
    req.end();
  });
  assert.equal(r.headers['cache-control'], 'no-store');
  assert.deepEqual(JSON.parse(r.body), { serverUrl: 'https://folio.example.com' });
});

await check('path traversal and unknown files are refused', async () => {
  for (const p of ['/../folio-secret.txt', '/%2e%2e/folio-secret.txt', '/..%2ffolio-secret.txt', '/%00', '/missing.js']) {
    const r = await fetch(`${base}${p}`);
    assert.ok([401, 404].includes(r.status), `${p} -> ${r.status}`);
  }
  const raw = await new Promise((resolve) => {
    import('node:net').then(({ createConnection }) => {
      const sock = createConnection(port, '127.0.0.1', () => sock.write('GET /../folio-secret.txt HTTP/1.1\r\nHost: x\r\nConnection: close\r\n\r\n'));
      let data = '';
      sock.on('data', (d) => (data += d));
      sock.on('close', () => resolve(data));
    });
  });
  assert.ok(!raw.includes('secret'), 'raw dot-dot path must not leak files');
});

await check('API and teacher dashboard still work next to the static files', async () => {
  assert.equal((await fetch(`${base}/api/health`)).status, 200);
  assert.equal((await fetch(`${base}/teacher`)).status, 200);
  assert.equal((await fetch(`${base}/api/saves/x`)).status, 401);
});

await app.close();
console.log(failures === 0 ? '\nAll static hosting checks passed.' : `\n${failures} static check(s) failed.`);
process.exit(failures === 0 ? 0 : 1);
