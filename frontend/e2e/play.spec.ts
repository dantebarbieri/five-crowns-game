import { expect, test } from '@playwright/test';
import {
  BOTS,
  deal,
  hand,
  openDeck,
  openSave,
  positionInRound,
  prepare,
  settled,
  takeTurn,
  tracker,
  YOU,
} from './helpers';

test('a whole game against bots, then its replay', async ({ page, browserName }) => {
  // 106 s on the CI runner in WebKit, at a steady 3 to 4 s a turn.
  test.setTimeout(browserName === 'webkit' ? 300_000 : 120_000);
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await prepare(page, 'standard', [YOU, BOTS[0], BOTS[2]]);
  await deal(page);
  const progress = tracker('against bots');
  const again = page.getByRole('button', { name: 'Play again' });
  const next = page.getByRole('button', { name: /^Deal round/ });
  const deck = page.getByRole('button', { name: /^Deck/ });
  while (!(await again.isVisible())) {
    if (await next.isVisible()) await next.click();
    else if (await openDeck(page).count()) {
      await takeTurn(page);
      await progress.turn(page);
    } else await page.waitForTimeout(10);
  }
  progress.done();
  await expect(page.getByRole('heading', { name: /wins?$|share the win/ })).toBeVisible();
  await page.getByRole('button', { name: 'Review moves' }).click();
  await expect(page.getByText('Deck luck:')).toBeVisible();
  await page.getByRole('dialog').getByRole('button', { name: 'Close', exact: true }).click();
  await page.getByRole('button', { name: 'Watch the replay' }).click();
  await expect(page.getByRole('heading', { name: 'Replay' })).toBeVisible();
  await expect(page.getByText(/^Best arrangement/)).toHaveCount(3);
  await page.getByLabel('See the game as').selectOption({ label: 'You' });
  await expect(page.getByText(/Best arrangement|Fewest points left now|the best discard for points left/)).toHaveCount(
    1,
  );
  await page.getByRole('button', { name: 'Step forward' }).click();
  await page.getByRole('button', { name: 'End', exact: true }).click();
  await expect(page.getByRole('heading', { name: /wins?$|share the win/ })).toBeVisible();
  await page.getByRole('button', { name: 'Review moves' }).click();
  await page.getByLabel('Review player').selectOption('1');
  const filters = page.getByRole('group', { name: 'Filter decisions' });
  const category = filters.getByRole('button', { name: / ([2-9]|\d{2,})$/ }).first();
  const label = await category.getAttribute('aria-label');
  await category.click();
  const links = page.getByRole('button', { name: /^See move / });
  await expect(links).toHaveCount(Number(label!.split(' ').at(-1)));
  const positions = (await links.allTextContents()).map((s) => String(Number(s.slice(9)) - 1));
  await links.first().click();
  await expect(page.getByLabel('See the game as')).toHaveValue('1');
  await expect(page.getByRole('slider')).toHaveValue(positions[0]);
  await page.getByRole('button', { name: 'Next insight' }).click();
  await expect(page.getByRole('slider')).toHaveValue(positions[1]);
  await page.getByRole('button', { name: 'Previous insight' }).click();
  await expect(page.getByRole('slider')).toHaveValue(positions[0]);
  await page.getByLabel('See the game as').selectOption('0');
  await expect(page.getByRole('region', { name: 'Replay insights' })).toHaveCount(0);
});

test('a few turns with every animation on', async ({ page }) => {
  await prepare(page, 'aunt_janet', [YOU, BOTS[0], BOTS[2]], { speed: 'normal' });
  await openSave(page, positionInRound('aunt_janet', [YOU, BOTS[0], BOTS[2]], 9));
  const problems: string[] = [];
  page.on('pageerror', (e) => problems.push(e.message));
  const deck = openDeck(page);
  for (let i = 0; i < 2; i += 1) {
    await deck.click({ timeout: 20_000 });
    await expect(hand(page)).toHaveCount(12);
    await expect(hand(page).and(page.getByRole('button', { name: /just drawn$/ }))).toHaveCount(1);
    const card = hand(page).first();
    await card.click({ position: { x: 12, y: 30 } });
    const discard = page.getByRole('button', { name: /^Discard the/ });
    // A bot may have gone out, which makes this the last turn.
    await expect(discard.or(page.getByRole('button', { name: 'Lay down', exact: true }))).toBeVisible();
    if (!(await discard.isVisible())) break;
    await discard.click();
    await expect(hand(page)).toHaveCount(11);
  }
  expect(problems).toEqual([]);
});

test('dragging rearranges the hand without selecting', async ({ page }) => {
  await openSave(page, positionInRound('standard', [YOU, BOTS[1]], 4));
  await expect(hand(page).first()).toBeVisible();
  const names = () => hand(page).evaluateAll((els) => els.map((el) => el.getAttribute('data-key')));
  await settled(page);
  const before = await names();
  const from = (await hand(page).first().boundingBox())!;
  const to = (await hand(page)
    .nth(before.length - 1)
    .boundingBox())!;
  await page.mouse.move(from.x + 15, from.y + 30);
  await page.mouse.down();
  await page.mouse.move(to.x + to.width - 8, to.y + 30, { steps: 8 });
  await page.mouse.up();
  await expect.poll(names).toEqual([...before.slice(1), before[0]]);
  await expect(hand(page).and(page.locator('[aria-pressed=true]'))).toHaveCount(0);
  await hand(page)
    .first()
    .click({ position: { x: 12, y: 30 } });
  await expect(hand(page).and(page.locator('[aria-pressed=true]'))).toHaveCount(1);
});

test('touch pointers drag a card', async ({ page, browserName, hasTouch }) => {
  test.skip(!hasTouch, 'phones only');
  await openSave(page, positionInRound('standard', [YOU, BOTS[1]], 4));
  const card = hand(page).first();
  await expect(card).toBeVisible();
  await expect(card).toHaveCSS('touch-action', 'none');
  await settled(page);
  const names = () => hand(page).evaluateAll((els) => els.map((el) => el.getAttribute('data-key')));
  const before = await names();
  const last = (await hand(page)
    .nth(before.length - 1)
    .boundingBox())!;
  // Touch pointers, as a phone sends them. Neither engine can synthesize a real finger drag.
  await card.evaluate(
    (el, x) => {
      const box = el.getBoundingClientRect();
      const send = (type: string, clientX: number) =>
        el.dispatchEvent(
          new PointerEvent(type, {
            pointerId: 7,
            pointerType: 'touch',
            isPrimary: true,
            button: 0,
            bubbles: true,
            clientX,
            clientY: box.y + 30,
          }),
        );
      el.setPointerCapture = () => {};
      send('pointerdown', box.x + 15);
      requestAnimationFrame(() => {
        send('pointermove', x);
        requestAnimationFrame(() => send('pointerup', x));
      });
    },
    last.x + last.width - 8,
  );
  await expect.poll(names, browserName).toEqual([...before.slice(1), before[0]]);
});

test('hot seat hides hands until the next person is ready', async ({ page }) => {
  await prepare(page, 'aunt_janet', [
    { name: 'Ann', strategy: null },
    { name: 'Ben', strategy: null },
  ]);
  await deal(page);
  for (let i = 0; i < 2; i += 1) {
    await expect(page.getByRole('heading', { name: /^Pass the device to/ })).toBeVisible();
    await expect(page.locator('.hand-card')).toHaveCount(0);
    await page.getByRole('button', { name: /Show my cards$/ }).click();
    await expect(hand(page)).toHaveCount(3);
    await takeTurn(page);
  }
});

test('seven players under Aunt Janet’s Rules fit a phone', async ({ page }) => {
  await openSave(page, positionInRound('aunt_janet', [YOU, ...BOTS], 11));
  await page.getByRole('button', { name: /^Deck/ }).click();
  await expect(hand(page)).toHaveCount(14);
  await hand(page)
    .first()
    .click({ position: { x: 12, y: 30 } });
  await expect(page.getByRole('button', { name: /^Discard the/ })).toBeInViewport({ ratio: 1 });
  await expect(page.getByText('After you')).toBeInViewport();
  await expect(page.getByText('Before you')).toBeInViewport();
  const extra = await page.evaluate(() => {
    const el = document.documentElement;
    return [el.scrollWidth - el.clientWidth, el.scrollHeight - el.clientHeight];
  });
  expect(extra).toEqual([0, 0]);
});

test('a last turn with seven players and 14 cards fits a phone', async ({ page }) => {
  await openSave(page, positionInRound('aunt_janet', [YOU, ...BOTS], 11, 0, 4));
  await page.getByRole('button', { name: /^Deck/ }).click();
  await expect(hand(page)).toHaveCount(14);
  await page.getByRole('button', { name: 'Suggest melds' }).click();
  for (const name of [/^Lay down$/, /^Melds on the table/, 'Suggest melds']) {
    const button = page.getByRole('button', { name });
    if (name === 'Suggest melds' || (await button.isVisible())) await expect(button).toBeInViewport({ ratio: 1 });
  }
  await expect(page.getByRole('button', { name: 'Lay down' })).toBeInViewport({ ratio: 1 });
  for (const card of await hand(page).all()) await expect(card).toBeInViewport({ ratio: 0.95 });
  const extra = await page.evaluate(() => document.documentElement.scrollHeight - innerHeight);
  expect(extra).toBeLessThanOrEqual(0);
});

test('a game survives a reload', async ({ page }) => {
  await openSave(page, positionInRound('standard', [YOU, BOTS[3]], 1));
  await page.getByRole('button', { name: /^Deck/ }).click();
  await expect(hand(page)).toHaveCount(4);
  const names = () => hand(page).evaluateAll((els) => els.map((el) => el.getAttribute('data-key')).sort());
  const before = await names();
  await page.reload();
  await expect(hand(page)).toHaveCount(4);
  await expect.poll(names).toEqual(before);
});

test('a save from another engine revision asks first', async ({ page }) => {
  await page.goto('./play');
  const save = {
    format: 'five-crowns-save',
    version: 1,
    engine_rev: 0,
    rules: 'standard',
    seed: 5,
    seats: [YOU, BOTS[0]],
    actions: [],
  };
  const file = (body: object) => ({
    name: 'game.json',
    mimeType: 'application/json',
    buffer: Buffer.from(JSON.stringify(body)),
  });
  await page.getByLabel('Save file').setInputFiles(file(save));
  await expect(page.getByText(/engine revision 0/)).toBeVisible();
  await page.getByRole('button', { name: 'Open anyway' }).click();
  await expect(page.getByRole('link', { name: 'Continue' })).toBeVisible();
  await page.getByLabel('Save file').setInputFiles(file({ ...save, actions: [{ type: 'continue_to_next_round' }] }));
  await expect(page.getByRole('heading', { name: 'This save cannot be opened' })).toBeVisible();
});

test('a round with a full hand left over fits the screen', async ({ page }) => {
  await prepare(page, 'standard', [YOU, BOTS[0]], { speed: 'instant', hints: false });
  await openSave(page, positionInRound('standard', [YOU, BOTS[0]], 11, 0, 0));
  await page.getByRole('button', { name: /^Deck/ }).click();
  await hand(page)
    .first()
    .click({ position: { x: 12, y: 30 } });
  await page.getByRole('button', { name: 'Lay down', exact: true }).click();
  await expect(page.getByRole('heading', { name: /wins?$|share the win/ })).toBeVisible();
  const spare = await page.evaluate(() => document.documentElement.clientWidth - document.documentElement.scrollWidth);
  expect(spare).toBe(0);
});

for (const rules of ['standard', 'aunt_janet']) {
  test(`after drawing a discard last, the deck card can be seen, ${rules}`, async ({ page }) => {
    await openSave(page, positionInRound(rules, [YOU, BOTS[0]], 9, 0, 0));
    await expect(openDeck(page)).toBeVisible();
    const ask = page.getByRole('button', { name: /^What if/ });
    await expect(ask).toHaveCount(0);
    await takeTurn(page, /pile: /);
    await ask.click();
    const dialog = page.getByRole('dialog');
    await expect(dialog.getByRole('status')).toHaveText(/was on the deck\. .*\d+ points?/);
    await expect(dialog.getByText(/^Your best hand with it/)).toBeVisible();
    await dialog.getByRole('button', { name: 'Close' }).click();
    await page.getByRole('button', { name: /^Deal round 10/ }).click();
    await expect(ask).toHaveCount(0);
  });
}
