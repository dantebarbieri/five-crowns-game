import { expect, test, type Page } from '@playwright/test';
import { audit } from './audit';
import { BOTS, DECKS, hand, openSave, positionInRound, useDeck, YOU } from './helpers';

// The smallest phone, a usual one on its side, and one with a notch on its side and upright.
// `scripts/sweep.mjs` measures every state at more sizes.
const SIZES = [
  { width: 320, height: 568, inset: [0, 0, 0, 0] },
  { width: 667, height: 375, inset: [0, 0, 0, 0] },
  { width: 844, height: 390, inset: [0, 59, 21, 59] },
  { width: 390, height: 844, inset: [59, 0, 34, 0] },
];

const LONG = ['Guest-8f3a21bc', 'Bartholomew-Longname', 'Alexandria_Whitmore1', 'WWWWWWWWWWWWWWWWWWWW'];
const crowd = [YOU, ...BOTS].map((seat, i) => ({
  name: LONG[i] ?? seat.name,
  // Purist only plays Aunt Janet's Rules.
  strategy: seat.strategy === 'Purist' ? 'Greedy' : seat.strategy,
}));

test.beforeEach(({}, { project }) => {
  test.skip(project.name.startsWith('desktop'), 'Only for phones');
});

/** Turns one page through every size, as turning a phone does, and lists what is wrong. */
async function findings(page: Page) {
  const all: string[] = [];
  for (const { width, height, inset } of SIZES) {
    await page.setViewportSize({ width, height });
    await page.evaluate(
      (px) =>
        ['top', 'right', 'bottom', 'left'].forEach((side, i) =>
          document.documentElement.style.setProperty(`--inset-${side}`, `${px[i]}px`),
        ),
      inset,
    );
    // Cards slide to their new places, late on a slow machine. Only what stays wrong counts.
    let found = await page.evaluate(audit);
    for (let i = 0; i < 25 && (i < 2 || found.length); i++) {
      await page.waitForTimeout(200);
      found = await page.evaluate(audit);
    }
    for (const f of found) all.push(`${width}x${height} ${f.kind}: ${f.what}, ${f.detail}`);
  }
  return all;
}

for (const [rules, deck] of [['standard', 'trades'], ...DECKS.map((deck) => ['aunt_janet', deck] as const)] as const) {
  test(`a last turn with seven players fits every phone, ${rules}, ${deck}`, async ({ page }) => {
    await useDeck(page, deck);
    await openSave(page, positionInRound(rules, crowd, 11, 0, 4));
    await page.getByRole('button', { name: /^Deck/ }).click();
    await expect(hand(page)).toHaveCount(14);
    await page.getByRole('button', { name: 'Suggest melds' }).click();
    await expect(page.getByRole('button', { name: 'Lay down' })).toBeEnabled();
    expect(await findings(page)).toEqual([]);

    await page.getByRole('button', { name: 'Scores' }).click();
    await expect(page.getByRole('dialog')).toBeVisible();
    await expect(page.getByRole('list', { name: 'Bots at this table' }).getByRole('listitem')).toHaveCount(6);
    expect(await findings(page)).toEqual([]);
    await page.getByRole('button', { name: 'Close' }).click();

    await page.getByRole('button', { name: 'Options' }).click();
    await expect(page.getByRole('radio', { name: 'Original' })).toBeVisible();
    expect(await findings(page)).toEqual([]);
  });
}

for (const path of ['./', './play', './online', './rules', './simulator', './gallery', './party/broken']) {
  test(`${path} fits every phone`, async ({ page }) => {
    await page.goto(path);
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    expect(await findings(page)).toEqual([]);
  });
}

test('a card on its way from a wide seat keeps its size', async ({ page }) => {
  await page.setViewportSize({ width: 667, height: 375 });
  await openSave(page, positionInRound('standard', crowd.slice(0, 2), 3));
  await page.evaluate(() => {
    localStorage.setItem('five-crowns.settings', JSON.stringify({ speed: 'normal' }));
  });
  await page.reload();
  await expect(hand(page).first()).toBeVisible();
  await page.evaluate(() => {
    const sizes = Object.assign(window, { widest: 0 });
    const look = () => {
      for (const card of document.querySelectorAll('[data-spot^=pile] .playing-card'))
        sizes.widest = Math.max(sizes.widest, card.getBoundingClientRect().width);
      requestAnimationFrame(look);
    };
    look();
  });
  await page.getByRole('button', { name: /^Deck/ }).click();
  await hand(page).first().click();
  await page.getByRole('button', { name: /^Discard the/ }).click();
  // The other player draws and discards.
  await expect(page.getByText(/^Your turn/)).toBeVisible();
  await page.waitForTimeout(600);
  expect(await page.evaluate(() => (window as unknown as { widest: number }).widest)).toBeLessThan(110);
});
