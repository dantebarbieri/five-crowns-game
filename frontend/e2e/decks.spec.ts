import { expect, test, type Page } from '@playwright/test';
import { BOTS, DECKS, hand, openSave, positionInRound, useDeck, YOU } from './helpers';

const loadedDecks = (page: Page) =>
  page.evaluate(
    (decks) =>
      performance
        .getEntriesByType('resource')
        .flatMap(({ name }) => /assets\/(\w+)-[^/]+\.js$/.exec(name)?.[1] ?? [])
        .filter((name) => decks.includes(name)),
    DECKS,
  );
// Not by role: behind an open dialog the hand has none.
const picture = (page: Page) => page.locator('.hand-card svg').first().innerHTML();
const table = (page: Page) => openSave(page, positionInRound('standard', [YOU, ...BOTS.slice(0, 2)], 4));

test('only the chosen deck loads, and a changed one is there after a reload', async ({ page }) => {
  await page.goto('./');
  await expect(page.locator('.playing-card').first()).toBeVisible();
  expect(await loadedDecks(page)).toEqual(['trades']);

  await table(page);
  const before = await picture(page);
  await page.getByRole('button', { name: 'Options' }).click();
  await expect(page.getByRole('radio', { name: 'Five Trades' })).toBeChecked();
  // By keyboard, in the middle of a game, and at once.
  await page.getByRole('radio', { name: 'Five Trades' }).focus();
  await page.keyboard.press('ArrowDown');
  await expect(page.getByRole('radio', { name: 'Nocturne' })).toBeChecked();
  await expect.poll(() => picture(page)).not.toBe(before);
  const after = await picture(page);
  await page.keyboard.press('Escape');

  await page.reload();
  await expect(hand(page).first()).toBeVisible();
  expect(await picture(page)).toBe(after);
  expect(await loadedDecks(page)).toEqual(['nocturne']);
});

test('a saved deck that no longer exists gives the usual one', async ({ page }) => {
  await useDeck(page, 'tarot');
  await page.goto('./gallery');
  await expect(page.getByRole('radio', { name: 'Five Trades' })).toBeChecked();
});

test('a deck that does not load leaves the cards as they are', async ({ page }) => {
  await page.route(/assets\/regalia-.*\.js/, (route) => route.abort());
  await table(page);
  const before = await picture(page);
  await page.getByRole('button', { name: 'Options' }).click();
  await page.getByText('Regalia', { exact: true }).click();
  await expect(page.getByRole('alert')).toContainText('did not load');
  await expect(page.getByRole('radio', { name: 'Five Trades' })).toBeChecked();
  expect(await picture(page)).toBe(before);
});

for (const deck of DECKS.filter((d) => d !== 'original')) {
  test(`rank and suit stay in the part of a covered card that shows, ${deck}`, async ({ page }) => {
    await useDeck(page, deck);
    await page.goto('./gallery');
    await expect(page.locator('#faces')).toBeVisible();
    const spots = await page.evaluate(() =>
      [...document.querySelectorAll<SVGGElement>('.playing-card .corner')].map((el) => {
        const { x, y, width, height } = el.getBBox();
        const small = el.closest<HTMLElement>('.playing-card')!.style.width.replace('px', '');
        return { x, y, right: x + width, bottom: y + height, small: +small < 50 };
      }),
    );
    expect(spots.length).toBeGreaterThan(55);
    // At worst 29% of the width shows, and 42% of the height. Small cards show half their width.
    const cut = spots.filter((s) => s.x < 0 || s.y < 0 || s.right > (s.small ? 130 : 73) || s.bottom > 148);
    expect(cut).toEqual([]);
  });
}
