// Photographs a full hand in every deck, at the sizes where cards are covered most:
//   node scripts/decks.mjs <out-dir>
// Expects `pnpm build && pnpm preview`.
import { mkdirSync } from 'node:fs';
import { chromium } from '@playwright/test';
import { hand } from '../e2e/helpers.ts';
import { SCENES, WEB } from './scenes.mjs';

const out = process.argv[2];
const only = new RegExp(process.argv[3] ?? '');
mkdirSync(out, { recursive: true });
const SIZES = [
  [320, 568],
  [390, 664],
  [667, 375],
  [568, 320],
];
const browser = await chromium.launch();
for (const deck of ['trades', 'nocturne', 'lamplight', 'hilltown', 'regalia', 'original']) {
  for (const colorScheme of ['light', 'dark']) {
    for (const scene of ['janet7-last', 'janet7-last-loose']) {
      if (!only.test(`${deck}-${colorScheme}-${scene}`)) continue;
      const context = await browser.newContext({ baseURL: WEB, colorScheme, deviceScaleFactor: 2, hasTouch: true });
      await context.addInitScript((id) => localStorage.setItem('five-crowns.deck', id), deck);
      const page = await context.newPage();
      await page.setViewportSize({ width: 390, height: 664 });
      await SCENES[scene](page);
      // One selected card among the loose ones, besides the discard that Suggest melds picks.
      if (scene.endsWith('loose'))
        await hand(page)
          .nth(4)
          .click({ position: { x: 8, y: 12 } });
      for (const [width, height] of SIZES) {
        await page.setViewportSize({ width, height });
        await page.waitForTimeout(500);
        await page.screenshot({ path: `${out}/${deck}-${colorScheme}-${scene}-${width}x${height}.png` });
      }
      await context.close();
    }
  }
}
await browser.close();
