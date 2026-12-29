// Measures and photographs every scene at every size of phone and tablet:
//   node scripts/sweep.mjs <out-dir> <webkit|chromium> [name-filter] [large]
// Set DECK to look at another deck, such as DECK=nocturne.
// Expects the same servers as shots.mjs. Findings go to <out-dir>/<engine>.json.
import { mkdirSync, writeFileSync } from 'node:fs';
import { chromium, webkit } from '@playwright/test';
import { audit } from '../e2e/audit.ts';
import { enlarge, SCENES, WEB } from './scenes.mjs';

const [out, engine, only = '', large] = process.argv.slice(2);
mkdirSync(out, { recursive: true });
const notch = { top: 59, bottom: 34, left: 0, right: 0 };
const notchSide = { top: 0, bottom: 21, left: 59, right: 59 };
const none = { top: 0, bottom: 0, left: 0, right: 0 };
export const SIZES = large
  ? [
      [375, 667, none],
      [390, 844, none],
      [844, 390, none],
    ]
  : [
      [320, 568, none],
      [360, 640, none],
      [375, 667, none],
      [390, 664, none],
      [390, 844, notch],
      [430, 932, notch],
      [768, 1024, none],
      [568, 320, none],
      [667, 375, none],
      [844, 390, notchSide],
    ];
const browser = await (engine === 'webkit' ? webkit : chromium).launch();
const report = [];
const names = Object.keys(SCENES).filter((n) => !n.startsWith('large-text') && new RegExp(only).test(n));
const one = async (name) => {
  const context = await browser.newContext({
    baseURL: WEB,
    viewport: { width: 390, height: 844 },
    deviceScaleFactor: 1,
    hasTouch: true,
    isMobile: engine === 'chromium' || undefined,
    serviceWorkers: 'block',
    colorScheme: names.indexOf(name) % 2 ? 'dark' : 'light',
  });
  if (process.env.DECK) {
    await context.addInitScript((deck) => localStorage.setItem('five-crowns.deck', deck), process.env.DECK);
  }
  const page = await context.newPage();
  page.on('pageerror', (e) => report.push({ name, size: '', kind: 'exception', what: e.message, detail: '' }));
  try {
    await SCENES[name](page);
    if (large) await enlarge(page);
    for (const [width, height, inset] of SIZES) {
      await page.setViewportSize({ width, height });
      await page.evaluate((i) => {
        for (const side in i) document.documentElement.style.setProperty(`--inset-${side}`, `${i[side]}px`);
      }, inset);
      await page.waitForTimeout(350);
      const size = `${width}x${height}`;
      await page.screenshot({ path: `${out}/${engine}-${name}-${size}.png` });
      for (const f of await page.evaluate(audit)) report.push({ name, size, ...f });
    }
  } catch (e) {
    report.push({ name, size: '', kind: 'scene failed', what: String(e).slice(0, 300), detail: '' });
  }
  await context.close();
};
const queue = [...names];
await Promise.all(
  Array.from({ length: 5 }, async () => {
    while (queue.length) await one(queue.shift());
  }),
);
await browser.close();
writeFileSync(`${out}/${engine}.json`, JSON.stringify(report, null, 1));
const groups = new Map();
for (const { kind, what, name, size, detail } of report) {
  const key = `${kind}: ${what}`;
  const g = groups.get(key) ?? { n: 0, scenes: new Set(), sizes: new Set(), detail };
  g.n += 1;
  g.scenes.add(name);
  g.sizes.add(size);
  groups.set(key, g);
}
for (const [key, g] of [...groups].sort()) {
  console.log(
    `${key} | ${g.detail} | ${[...g.scenes].slice(0, 4)}${g.scenes.size > 4 ? ` +${g.scenes.size - 4}` : ''} | ${[...g.sizes].join(' ')}`,
  );
}
