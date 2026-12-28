// Screenshots of the gallery for review: node scripts/gallery-shots.mjs [out-dir]
// Expects `pnpm preview` (or `pnpm dev`) on port 5183.
import { mkdirSync } from 'node:fs';
import { chromium } from '@playwright/test';

const out = process.argv[2] ?? 'gallery-shots';
mkdirSync(out, { recursive: true });

const SCREENS = [
  { name: 'phone', width: 390, height: 844, scale: 2, touch: true },
  { name: 'desktop', width: 1440, height: 900, scale: 1, touch: false },
];
const SECTIONS = ['courts', 'hands', 'janet', 'standard', 'last', 'motion', 'pictures', 'states', 'faces'];

const browser = await chromium.launch();
let failed = false;
for (const theme of ['light', 'dark']) {
  for (const { name, width, height, scale, touch } of SCREENS) {
    const page = await browser.newPage({
      viewport: { width, height },
      deviceScaleFactor: scale,
      hasTouch: touch,
      colorScheme: theme,
    });
    page.on('pageerror', (e) => {
      failed = true;
      console.error(`${name} ${theme}: ${e.message}`);
    });
    page.on('console', (m) => {
      if (m.type() === 'error') {
        failed = true;
        console.error(`${name} ${theme}: ${m.text()}`);
      }
    });
    await page.goto('http://localhost:5183/');
    await page.evaluate(() => document.fonts.ready);
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    );
    if (overflow > 0) {
      failed = true;
      console.error(`${name} ${theme}: page is ${overflow}px too wide`);
    }
    await page.locator('#motion').getByRole('button', { name: 'Deal' }).click();
    await page.waitForTimeout(1000);
    const states = page.locator('#hands [role=group]').first().getByRole('button');
    await states.nth(3).click();
    await states.nth(4).click();
    await page.waitForTimeout(250);
    await page.screenshot({ path: `${out}/${name}-${theme}-top.png` });
    for (const id of SECTIONS) {
      await page.locator(`#${id}`).screenshot({ path: `${out}/${name}-${theme}-${id}.png` });
    }
    await page.close();
  }
}
await browser.close();
process.exit(failed ? 1 : 0);
