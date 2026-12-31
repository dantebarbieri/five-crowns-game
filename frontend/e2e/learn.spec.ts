import { expect, test } from '@playwright/test';
import { settled } from './helpers';

test.beforeEach(async ({ page }) => {
  await page.goto('./rules');
});

test('building a book, a run and a wild meld', async ({ page }) => {
  const book = page.locator('#book');
  for (const card of ['9 of hearts', '9 of spades', '4 of clubs'])
    await book.getByRole('button', { name: card }).click();
  await expect(book.getByText('That is not a meld.')).toBeVisible();
  await book.getByRole('button', { name: '4 of clubs' }).click();
  await book.getByRole('button', { name: '9 of stars' }).click();
  await expect(book.getByText(/^Book of 9s/)).toBeVisible();

  const run = page.locator('#run');
  for (const card of ['5', '6', '7']) await run.getByRole('button', { name: `${card} of clubs` }).click();
  await expect(run.getByText(/^Clubs 5 to 7/)).toBeVisible();

  const wild = page.locator('#wilds');
  for (const card of ['6 of hearts', '8 of hearts', '4 of clubs, wild'])
    await wild.getByRole('button', { name: card }).click();
  await expect(wild.getByText('The 4 of clubs stands in for the 7 of hearts.')).toBeVisible();
});

test('going out in the lesson', async ({ page }) => {
  const lesson = page.locator('[data-lesson=go_out]');
  await lesson.getByRole('button', { name: /^Deck/ }).click();
  await lesson.getByRole('button', { name: 'Go out' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Go out' }).click();
  await expect(lesson.getByText(/You scored nothing/)).toBeVisible({ timeout: 20_000 });
});

test('the last turn warns about a worse arrangement', async ({ page }) => {
  const lesson = page.locator('[data-lesson=last_turn]');
  await lesson.getByRole('button', { name: /^Deck/ }).click();
  const cards = lesson.getByRole('group', { name: 'Your hand' }).getByRole('button');
  await expect(cards).toHaveCount(7);
  await settled(page);
  await cards.last().click({ position: { x: 30, y: 30 } });
  await lesson.getByRole('button', { name: 'Lay down' }).click();
  await expect(page.getByRole('heading', { name: /^You can do better than/ })).toBeVisible();
  await page.getByRole('button', { name: 'Use these melds' }).click();
  await expect(lesson.getByText(/You scored \d+ points/)).toBeVisible({ timeout: 20_000 });
});

test('Aunt Janet’s piles appear, and one of them helps', async ({ page }) => {
  const lesson = page.locator('[data-lesson=aunt_janet]');
  await expect(lesson.getByText(/nothing to take/)).toBeVisible();
  await expect(lesson.getByRole('img', { name: /discard pile, empty$/ })).toHaveCount(4);
  await lesson.getByRole('button', { name: /^Deck/ }).click();
  await lesson.getByRole('button', { name: 'Suggest melds' }).click();
  await lesson.getByRole('button', { name: /^Discard the/ }).click();
  await expect(lesson.getByText(/on Leo's pile completes your hand/)).toBeVisible({ timeout: 25_000 });
  await lesson.getByRole('button', { name: /^Leo's discard pile/ }).click();
  await expect(lesson.getByRole('button', { name: 'Go out' })).toBeVisible();
});
