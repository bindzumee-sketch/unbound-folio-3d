// Optional browser check: measures the real built CSS and fails if on-screen controls overlap.
// Needs a built game and Playwright with a browser:  npm run build && node scripts/layout-check.mjs
// Set CHROME_PATH to use an existing Chrome/Chromium.
import { readdirSync, readFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';

let chromium;
try {
  ({ chromium } = await import('playwright-core'));
} catch {
  console.log('SKIP layout check: playwright-core is not installed.');
  process.exit(0);
}
const assets = join('dist', 'assets');
if (!existsSync(assets)) {
  console.log('SKIP layout check: run `npm run build` first.');
  process.exit(0);
}
const css = readFileSync(join(assets, readdirSync(assets).find((f) => f.endsWith('.css'))), 'utf8');
const page_html = `<!doctype html><meta name=viewport content="width=device-width,initial-scale=1"><style>${css}</style><div id=app><div class="stage" style="position:absolute;inset:0"><div class="hud"><div class="hud-panel"><div class="hud-title">Realm 1: Stratford</div><div class="hud-objective">Find the clues in the market square and speak to Master Jenkins.</div><div class="hud-counts">Clues 3/10</div><div class="hud-stats">Level 2</div><div class="hud-xp"><div class="hud-xp-fill"></div></div></div><div class="hud-buttons"><button class="hud-button">Journal</button><button class="hud-button">Side Tasks</button><button class="hud-button">Hint</button><button class="hud-button">Nexus</button><button class="hud-button">Save</button><button class="hud-button">Menu</button></div></div><div class="touch-pad"></div><div class="touch-action">Act</div><div class="touch-rotate rotate-left">&lt;</div><div class="touch-rotate rotate-right">&gt;</div><div class="touch-zoom zoom-in">+</div><div class="touch-zoom zoom-out">-</div></div></div>`;
const browser = await chromium.launch(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH, args: ['--no-sandbox'] } : {});
const fixed = { pad: '.touch-pad', act: '.touch-action', rotL: '.rotate-left', rotR: '.rotate-right', zIn: '.zoom-in', zOut: '.zoom-out', panel: '.hud-panel' };
let failures = 0;
let total = 0;
for (const w of [568, 640, 667, 740, 812, 844, 896, 926, 1024]) {
  for (const h of [300, 320, 360, 375, 390, 414, 430, 480, 500, 520, 600, 768]) {
    if (h > w) continue;
    const page = await browser.newPage({ viewport: { width: w, height: h } });
    await page.setContent(page_html);
    const rects = await page.evaluate((map) => {
      const out = {};
      const box = (e) => { const r = e.getBoundingClientRect(); return { l: r.left, t: r.top, r: r.right, b: r.bottom }; };
      Object.entries(map).forEach(([k, s]) => (out[k] = box(document.querySelector(s))));
      document.querySelectorAll('.hud-button').forEach((n, i) => (out[`btn${i}`] = box(n)));
      return out;
    }, fixed);
    const keys = Object.keys(rects);
    const hits = [];
    for (let i = 0; i < keys.length; i += 1) {
      for (let j = i + 1; j < keys.length; j += 1) {
        if (keys[i].startsWith('btn') && keys[j].startsWith('btn')) continue;
        const a = rects[keys[i]];
        const c = rects[keys[j]];
        if (a.l < c.r && c.l < a.r && a.t < c.b && c.t < a.b) hits.push(`${keys[i]}/${keys[j]}`);
      }
    }
    total += 1;
    if (hits.length) { failures += 1; console.log(`FAIL ${w}x${h}: ${hits.join(', ')}`); }
    await page.close();
  }
}
await browser.close();
console.log(failures ? `Layout check failed in ${failures} of ${total} viewports.` : `Layout check passed in ${total} viewports.`);
process.exit(failures ? 1 : 0);
