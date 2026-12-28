// Screenshots of every page for review: node scripts/shots.mjs [out-dir] [name-filter]
// Expects `pnpm build && pnpm preview` on port 5183.
import { mkdirSync, readFileSync } from 'node:fs';
import { chromium, webkit } from '@playwright/test';
import { BOTS, hand, openSave, positionInRound, YOU } from '../e2e/helpers.ts';

const out = process.argv[2] ?? 'shots';
const only = process.argv[3] ?? '';
mkdirSync(out, { recursive: true });
const janet = positionInRound('aunt_janet', [YOU, ...BOTS], 11, 7);
const janetFour = positionInRound('aunt_janet', [YOU, ...BOTS.slice(0, 3)], 6, 5);
const janetLast = positionInRound('aunt_janet', [YOU, ...BOTS], 11, 0, 4);
const standard = positionInRound('standard', [YOU, ...BOTS.slice(0, 3)], 8, 5);
const lessons = JSON.parse(readFileSync(new URL('../src/fixtures/lessons.json', import.meta.url), 'utf8'));
const people = ['Ann', 'Ben'].map((name) => ({ name, strategy: null }));

const draw = async (page) => {
  await page.getByRole('button', { name: /^Deck/ }).click();
  await page.waitForTimeout(1200);
};
const SCENES = {
  home: async (page) => page.goto('/'),
  setup: async (page) => page.goto('/play'),
  'janet7-draw': async (page) => openSave(page, janet),
  'janet7-melds': async (page) => {
    await openSave(page, janet);
    await draw(page);
    await page.getByRole('button', { name: 'Suggest melds' }).click();
  },
  'janet7-last': async (page) => {
    await openSave(page, janetLast);
    await draw(page);
    await page.getByRole('button', { name: 'Suggest melds' }).click();
  },
  'janet7-last-loose': async (page) => {
    await openSave(page, janetLast);
    await draw(page);
  },
  'janet4-discard': async (page) => {
    await openSave(page, janetFour);
    await draw(page);
    await hand(page)
      .nth(2)
      .click({ position: { x: 12, y: 30 } });
  },
  'standard-draw': async (page) => openSave(page, standard),
  'last-turn': async (page) => {
    await openSave(page, JSON.stringify(lessons.last_turn));
    await draw(page);
    await hand(page)
      .last()
      .click({ position: { x: 30, y: 30 } });
  },
  'last-turn-warning': async (page) => {
    await SCENES['last-turn'](page);
    await page.getByRole('button', { name: 'Lay down' }).click();
  },
  'round-over': async (page) => {
    await SCENES['last-turn-warning'](page);
    await page.getByRole('button', { name: 'Use these melds' }).click();
    await page.getByRole('button', { name: /^Deal round/ }).waitFor({ timeout: 20_000 });
  },
  'go-out': async (page) => {
    await openSave(page, JSON.stringify(lessons.go_out));
    await draw(page);
    await page.getByRole('button', { name: 'Go out' }).click();
  },
  'pictures-moving': async (page) => {
    await page.goto('/gallery');
    const section = page.locator('#pictures');
    await section.scrollIntoViewIfNeeded();
    for (const card of await section.getByRole('button').all()) await card.click();
    await page.evaluate(() => {
      for (const a of document.querySelector('#pictures').getAnimations({ subtree: true })) {
        a.pause();
        a.currentTime = 270;
      }
    });
  },
  'hand-over': async (page) => {
    await openSave(
      page,
      positionInRound('standard', [people[0], BOTS[0]], 2).replace('"Warden"', 'null').replace('Mia', 'Ben'),
    ).catch(() => {});
  },
  rules: async (page) => page.goto('/rules'),
  simulator: async (page) => {
    await page.goto('/simulator');
    await page.getByRole('button', { name: 'Run' }).click();
    await page.waitForFunction(() => document.body.innerText.includes('2,000 of 2,000'), null, { timeout: 60_000 });
  },
  replay: async (page) => {
    await page.goto('/simulator');
    await page.getByLabel(/^Games/).fill('5');
    await page.getByRole('button', { name: 'Run' }).click();
    await page.locator('#games ~ ul button').first().click();
    await page.getByRole('combobox').nth(1).selectOption('6');
    for (let i = 0; i < 9; i += 1) await page.getByRole('button', { name: 'Step forward' }).click();
  },
  'replay-one': async (page) => {
    await SCENES.replay(page);
    await page.getByLabel('See the game as').selectOption('1');
  },
  gallery: async (page) => page.goto('/gallery'),
};
const SCREENS = [
  { name: 'safari', engine: webkit, width: 390, height: 660, scale: 2, touch: true, themes: ['light', 'dark'] },
  { name: 'phone', engine: webkit, width: 390, height: 844, scale: 2, touch: true, themes: ['light'] },
  { name: 'desktop', engine: chromium, width: 1440, height: 900, scale: 1, touch: false, themes: ['light', 'dark'] },
];
const FULL_PAGE = ['home', 'setup', 'rules', 'simulator', 'replay', 'replay-one', 'gallery'];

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
