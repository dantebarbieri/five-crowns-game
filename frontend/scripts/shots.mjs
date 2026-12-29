// Screenshots of every page for review: node scripts/shots.mjs [out-dir] [name-filter]
// Expects `pnpm build && pnpm preview` on port 5183, and the server on 3101. The
// server allows 30 new tables in ten minutes, so restart it between runs.
import { mkdirSync } from 'node:fs';
import { chromium, webkit } from '@playwright/test';
import { SCENES } from './scenes.mjs';

const out = process.argv[2] ?? 'shots';
const only = process.argv[3] ?? '';
mkdirSync(out, { recursive: true });
const SCREENS = [
  { name: 'safari', engine: webkit, width: 390, height: 660, scale: 2, touch: true, themes: ['light', 'dark'] },
  { name: 'phone', engine: webkit, width: 390, height: 844, scale: 2, touch: true, themes: ['light'] },
  { name: 'desktop', engine: chromium, width: 1440, height: 900, scale: 1, touch: false, themes: ['light', 'dark'] },
];
const FULL_PAGE = [
  'online',
  'online-account',
  'online-lobby',
  'online-lobby-guest',
  'home',
  'setup',
  'rules',
  'simulator',
  'replay',
  'replay-one',
  'gallery',
  'levels',
  'setup-purist',
  'large-text-game',
  'large-text-setup',
];

let failed = false;
for (const { name, engine, width, height, scale, touch, themes } of SCREENS) {
  const browser = await engine.launch();
  for (const colorScheme of themes) {
    for (const [scene, setUp] of Object.entries(SCENES)) {
      const id = `${name}-${colorScheme}-${scene}`;
      if (!id.includes(only)) continue;
      const context = await browser.newContext({
        baseURL: 'http://localhost:5183',
        viewport: { width, height },
        deviceScaleFactor: scale,
        hasTouch: touch,
        colorScheme,
        serviceWorkers: 'block',
      });
      const page = await context.newPage();
      const complain = (text) => {
        failed = true;
        console.error(`${id}: ${text}`);
      };
      page.on('pageerror', (e) => complain(e.message));
      page.on('console', (m) => m.type() === 'error' && complain(m.text()));
      await setUp(page);
      await page.evaluate(() => document.fonts.ready.then(() => {}));
      await page.waitForTimeout(1600);
      const wide = await page.evaluate(
        () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
      );
      if (wide > 0) complain(`${wide}px too wide`);
      await page.screenshot({ path: `${out}/${id}.png`, fullPage: FULL_PAGE.includes(scene) });
      await context.close();
    }
  }
  await browser.close();
}
process.exit(failed ? 1 : 0);
