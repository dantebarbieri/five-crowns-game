// Screenshots of every page for review: node scripts/shots.mjs [out-dir] [name-filter]
// Expects `pnpm build && pnpm preview` on port 5183, and the server on 3101. The
// server allows 30 new tables in ten minutes, so restart it between runs.
import { mkdirSync, readFileSync } from 'node:fs';
import { chromium, webkit } from '@playwright/test';
import { signIn } from '../e2e/accounts-stub.ts';
import { BOTS, hand, openDeck, openSave, positionInRound, takeTurn, YOU } from '../e2e/helpers.ts';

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
/** Another person in the same browser. */
const guest = async (page, code, how = 'Take a seat', name = 'Ben') => {
  const context = await page.context().browser().newContext({ baseURL: 'http://localhost:5183' });
  const other = await context.newPage();
  await other.addInitScript(() => localStorage.setItem('five-crowns.settings', '{"speed":"instant"}'));
  await other.goto(`/rooms/${code}`);
  await other.getByLabel('Your name').fill(name);
  await other.getByRole('button', { name: how }).click();
  await other.getByRole('button', { name: how }).waitFor({ state: 'detached' });
  return other;
};
const guest0 = async (page) =>
  (await page.context().browser().newContext({ baseURL: 'http://localhost:5183' })).newPage();
const table = async (page, { rules = 'Standard', seats = 4 } = {}) => {
  await page.goto('/online');
  await page.getByLabel('Your name').fill('Ann');
  await page.getByText(rules, { exact: true }).first().click();
  await page.getByRole('combobox', { name: 'Seats' }).selectOption(String(seats));
  await page.getByRole('button', { name: 'Start a table' }).click();
  await page.waitForURL(/rooms/);
  return page.url().split('/').at(-1);
};
const dealt = async (page) => {
  await page.getByRole('button', { name: 'Fill open seats with bots' }).click();
  await page.getByRole('button', { name: 'Deal the first round' }).click();
  await hand(page).first().waitFor();
};
const playUntil = async (pages, goal) => {
  while (!(await goal.isVisible())) {
    for (const p of pages) {
      const ready = p.getByRole('button', { name: /^Ready for round/ });
      if (await goal.isVisible()) return;
      if (await ready.isVisible()) {
        await ready.click();
        await ready.waitFor({ state: 'hidden' });
      } else if (await openDeck(p).count()) {
        await takeTurn(p);
        await p.waitForTimeout(60);
      }
    }
    await pages[0].waitForTimeout(20);
  }
};
const SCENES = {
  online: async (page) => page.goto('/online'),
  'online-account': async (page) => {
    const service = await signIn(page);
    service.state = { state: 'reserved', request_id: 'r' };
    await page.goto('/online');
    await page.getByRole('button', { name: 'Accept' }).waitFor({ timeout: 40_000 });
  },
  'online-guest-rated': async (page) => {
    await signIn(page, 'guest');
    await page.goto('/online');
    await page.getByText('Rated', { exact: true }).click();
    await page.getByText(/Rated games need/).scrollIntoViewIfNeeded();
  },
  'online-lobby': async (page) => {
    await guest(page, await table(page, { rules: "Aunt Janet's Rules" }));
    await page.getByLabel('Who plays seat 3').selectOption('Warden');
    await page.getByText('Ben').waitFor();
  },
  'online-lobby-guest': async (page) => {
    const code = await table(await guest0(page));
    await page.goto(`/rooms/${code}`);
    await page.getByLabel('Your name').fill('Ben');
    await page.getByRole('button', { name: 'Take a seat' }).click();
    await page.getByText('(you)').waitFor();
  },
  'online-join': async (page) => page.goto(`/rooms/${await table(await guest0(page))}`),
  'online-play': async (page) => {
    await guest(page, await table(page, { rules: "Aunt Janet's Rules", seats: 7 }));
    await dealt(page);
    await page.waitForTimeout(3000);
  },
  'online-dropped': async (page) => {
    const other = await guest(page, await table(page, { seats: 2 }));
    await page.getByRole('button', { name: 'Deal the first round' }).click();
    await hand(page).first().waitFor();
    const deck = openDeck(page);
    if (await deck.count()) await takeTurn(page);
    await other.context().close();
    await page.getByText(/lost their connection/).waitFor();
  },
  'online-watch': async (page) => {
    const host = await guest0(page);
    const code = await table(host);
    await dealt(host);
    await page.goto(`/rooms/${code}`);
    await page.getByRole('button', { name: 'Just watch' }).click();
    await page.getByText('You are watching.').waitFor();
  },
  'online-between': async (page) => {
    const other = await guest(page, await table(page, { seats: 2 }));
    await page.getByRole('button', { name: 'Deal the first round' }).click();
    await playUntil([page, other], page.getByRole('button', { name: /^Ready for round 2/ }));
  },
  'online-over': async (page) => {
    const other = await guest(page, await table(page, { seats: 2 }));
    await page.getByRole('button', { name: 'Deal the first round' }).click();
    await playUntil([page, other], page.getByRole('link', { name: 'Watch the replay' }));
  },
  'online-elsewhere': async (page) => {
    const code = await table(page);
    await page.getByText('(you)').waitFor();
    const second = await page.context().newPage();
    await second.goto(`/rooms/${code}`);
    await page.getByText(/open somewhere else/).waitFor();
  },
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
  levels: async (page) => {
    await page.goto('/play');
    await page.getByText('What the levels mean').click();
  },
  'setup-purist': async (page) => {
    await page.goto('/play');
    await page.getByText("Aunt Janet's Rules", { exact: true }).click();
    await page.getByRole('combobox', { name: 'Who plays seat 2' }).selectOption('Purist');
  },
  replays: async (page) => page.goto('/replay'),
  'no-page': async (page) => page.goto('/nowhere'),
  'no-game': async (page) => page.goto('/play/nothing-here'),
  'large-text-game': async (page) => {
    await openSave(page, janetFour);
    await enlarge(page);
  },
  'large-text-setup': async (page) => {
    await page.goto('/play');
    await enlarge(page);
  },
};
const enlarge = (page) => page.evaluate(() => (document.documentElement.style.fontSize = '200%'));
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
