import { readFileSync } from 'node:fs';
import { expect, test, type Browser, type BrowserContextOptions, type Page } from '@playwright/test';
import { best_turn, initSync, LocalGame } from '../pkg/five_crowns_wasm.js';

export interface TestSeat {
  name: string;
  strategy: string | null;
}

/** Choose the lineup and speed before the app starts, and the deal, so that no test depends on luck. */
export async function prepare(page: Page, rules: string, seats: TestSeat[], settings: object = { speed: 'instant' }) {
  await page.addInitScript(
    ([setup, options]) => {
      localStorage.setItem('five-crowns.setup', setup);
      if (!localStorage.getItem('five-crowns.settings')) localStorage.setItem('five-crowns.settings', options);
      // The app asks for exactly this when it picks a seed.
      const random = crypto.getRandomValues.bind(crypto);
      crypto.getRandomValues = <T extends ArrayBufferView>(array: T): T => {
        if (!(array instanceof Uint32Array) || array.length !== 2) return random(array as never) as T;
        array.set([0, 90]);
        return array;
      };
    },
    [JSON.stringify({ rules, seats }), JSON.stringify(settings)],
  );
}

export async function deal(page: Page) {
  await page.goto('./play');
  // The account bar can push the button away from under the first click.
  await expect(async () => {
    await page.getByRole('button', { name: 'Deal the first round' }).click({ timeout: 5000 });
    await page.waitForURL(/\/play\/.+/, { timeout: 5000 });
  }).toPass();
}

export const DECKS = ['trades', 'nocturne', 'lamplight', 'hilltown', 'regalia', 'original'];

/** Plays with this deck until the test chooses another. */
export const useDeck = (page: Page, deck: string) =>
  page.addInitScript((id) => {
    if (!localStorage.getItem('five-crowns.deck')) localStorage.setItem('five-crowns.deck', id);
  }, deck);

export const hand = (page: Page) => page.getByRole('group', { name: 'Your hand' }).getByRole('button');

/** Waits until everything that moves has come to rest, however long this machine takes. */
export async function settled(page: Page) {
  await page.waitForFunction(() => {
    const still = document.getAnimations().length === 0;
    const w = window as unknown as { still?: number };
    // Twice in a row, since one move can start the next.
    w.still = still ? (w.still ?? 0) + 1 : 0;
    return w.still > 2;
  });
}

/** Says how far a long game has come, so a slow run can be told from a stuck one. */
export function tracker(label: string) {
  const start = Date.now();
  let round = 0;
  let turns = 0;
  let since = start;
  const say = (text: string) =>
    console.log(
      `${new Date().toISOString()} [${test.info().project.name}] ${label}: ${text}, ${((Date.now() - start) / 1000).toFixed(1)} s`,
    );
  return {
    /** Call after every turn taken by hand. */
    async turn(page: Page) {
      turns += 1;
      const now = Number(
        /Round (\d+)\//.exec((await page.getByText(/^Round \d+\//).textContent()) ?? '')?.[1] ?? round,
      );
      if (now === round) return;
      if (round > 0) say(`round ${now}, ${turns} turns, ${Math.round((Date.now() - since) / turns)} ms a turn`);
      round = now;
      turns = 0;
      since = Date.now();
    },
    done: () => say('finished'),
  };
}

/** The deck, while it can be drawn from. A deck that was just used stays focusable, so `:enabled` is not enough. */
export const openDeck = (page: Page) => page.getByRole('button', { name: /^Deck/, disabled: false });

/** Take one full turn the way the hints suggest. */
export async function takeTurn(page: Page, from = /^Deck/) {
  await page.getByRole('button', { name: from, disabled: false }).first().click();
  // Online, the card arrives a moment later.
  const finish = page.getByRole('button', { name: /^(Discard$|Discard the|Lay down$|Go out$)/ }).first();
  await finish.waitFor();
  await page.getByRole('button', { name: 'Suggest melds' }).click();
  const goOut = page.getByRole('button', { name: 'Go out', exact: true });
  const layDown = page.getByRole('button', { name: 'Lay down', exact: true });
  if (await goOut.isVisible()) await goOut.click();
  else if (await layDown.isVisible()) await layDown.click();
  else await page.getByRole('button', { name: /^Discard the/ }).click();
  // Online, the turn is over once the server says so.
  await finish.waitFor({ state: 'hidden' });
}

export const BOTS = ['Mia', 'Leo', 'Zoe', 'Max', 'Eva', 'Sam'].map((name, i) => ({
  name,
  strategy: ['Warden', 'Actuary', 'Booker', 'Greedy', 'Purist', 'Dumper'][i],
}));
export const YOU: TestSeat = { name: 'You', strategy: null };

/**
 * A save in which seat 0 is about to draw in the given round, played there by the
 * engine itself, so tests of a position never depend on luck. With `laid`, seat 0
 * is on its last turn and at least that many hands are down.
 */
export function positionInRound(rules: string, seats: TestSeat[], round: number, minTurns = 0, laid = -1): string {
  initSync({ module: readFileSync(new URL('../pkg/five_crowns_wasm_bg.wasm', import.meta.url)) });
  for (let seed = 1; ; seed += 1) {
    const game = new LocalGame(JSON.stringify({ rules, seats, seed }));
    for (;;) {
      if (game.bot_act()) continue;
      const view = JSON.parse(game.view(0));
      if (view.phase === 'game_over' || view.round + 1 > round) break;
      if (view.phase === 'round_over') {
        game.act('{"type":"continue_to_next_round"}');
        continue;
      }
      if (view.phase === 'draw') {
        const fits = laid < 0 ? !view.final_turn : view.final_turn && view.laid.length >= laid;
        if (view.round + 1 === round && fits && view.turns.length >= minTurns) return game.save();
        game.act('{"type":"draw_from_deck"}');
        continue;
      }
      finishTurn(game, view);
    }
    game.free();
  }
}

function finishTurn(game: LocalGame, view: { hand: string[]; wild_rank: number; final_turn: boolean }) {
  const { discard, layout } = JSON.parse(best_turn(JSON.stringify(view.hand), view.wild_rank));
  const melds = layout.melds.map((m: { cards: string[] }) => m.cards);
  const type = view.final_turn ? 'lay_down' : layout.points === 0 ? 'go_out' : 'discard';
  game.act(JSON.stringify(type === 'discard' ? { type, card: discard } : { type, discard, melds }));
}

/** The same, at the scores of that round. */
export function endOfRound(rules: string, seats: TestSeat[], round: number): string {
  const game = LocalGame.load(positionInRound(rules, seats, round));
  for (;;) {
    if (game.bot_act()) continue;
    const view = JSON.parse(game.view(0));
    if (view.phase === 'round_over') return game.save();
    if (view.phase === 'draw') game.act('{"type":"draw_from_deck"}');
    else finishTurn(game, view);
  }
}

export async function openSave(page: Page, text: string) {
  await page.goto('./play');
  await page
    .getByLabel('Save file')
    .setInputFiles({ name: 'game.json', mimeType: 'application/json', buffer: Buffer.from(text) });
  await page.getByRole('link', { name: 'Continue', exact: true }).first().click();
  await page.waitForURL(/\/play\/.+/);
}

/** A person with their own browser. */
export async function person(browser: Browser, name: string, options: BrowserContextOptions = {}) {
  const context = await browser.newContext({ reducedMotion: 'reduce', ...options });
  await context.addInitScript((who) => {
    localStorage.setItem('five-crowns.name', who);
    if (!localStorage.getItem('five-crowns.settings')) {
      localStorage.setItem('five-crowns.settings', '{"speed":"instant"}');
    }
  }, name);
  const page = await context.newPage();
  const urls: string[] = [];
  page.on('request', (r) => urls.push(r.url()));
  const sent: string[] = [];
  page.on('websocket', (ws) => {
    urls.push(ws.url());
    ws.on('framesent', (frame) => sent.push(String(frame.payload)));
  });
  return { page, context, urls, sent };
}

export async function openTable(page: Page, rules: string, seats: number) {
  await page.goto('./online');
  await page.getByText(rules, { exact: true }).first().click();
  await page.getByRole('combobox', { name: 'Seats' }).selectOption(String(seats));
  await page.getByRole('button', { name: 'Start a table' }).click();
  await page.waitForURL(/\/rooms\/.+/);
  return page.url().split('/').at(-1)!;
}

export async function sit(page: Page, code: string) {
  await page.goto(`./rooms/${code}`);
  await page.getByRole('button', { name: 'Take a seat' }).click();
  await expect(page.getByText('(you)')).toBeVisible();
}

export const start = (page: Page) => page.getByRole('button', { name: 'Deal the first round' }).click();
export const myTurn = (page: Page) => openDeck(page).count();
const ready = (page: Page) => page.getByRole('button', { name: /^Ready for round/ });
export const over = (page: Page) => page.getByRole('heading', { name: /wins?$|share the win/ });
/** Everyone does what is asked of them, once. `turned` hears of every turn taken. */
export async function round(pages: Page[], turned?: (page: Page) => Promise<void>) {
  let moved = false;
  for (const page of pages) {
    if (await ready(page).isVisible()) {
      await ready(page).click();
      await expect(ready(page)).toBeHidden();
      moved = true;
    } else if (await myTurn(page)) {
      await takeTurn(page);
      await turned?.(page);
      await expect.poll(() => myTurn(page), { intervals: [20] }).toBe(0);
      moved = true;
    }
  }
  if (!moved) await pages[0].waitForTimeout(20);
}
