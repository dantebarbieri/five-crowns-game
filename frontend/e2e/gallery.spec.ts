import { expect, test, type Page } from '@playwright/test';
import { DECKS, useDeck } from './helpers';

/** Notes every picture animation as it starts, so a slow machine cannot miss a short one. */
const recordGestures = (page: Page) =>
  page.evaluate(() => {
    const seen: string[][] = [];
    Object.assign(window, { seen });
    document.querySelectorAll('#pictures button').forEach((card, i) => {
      seen[i] = [];
      card.addEventListener('animationstart', (e) => seen[i].push((e as AnimationEvent).animationName));
    });
  });
const gestures = (page: Page) => page.evaluate(() => (window as unknown as { seen: string[][] }).seen);
const running = (page: Page) =>
  page
    .locator('#pictures')
    .evaluate((el) => el.getAnimations({ subtree: true }).filter((a) => a instanceof CSSAnimation).length);

for (const deck of DECKS) {
  test(`every pictured card moves once, ${deck}`, async ({ page }) => {
    await useDeck(page, deck);
    await page.goto('/gallery');
    const cards = page.locator('#pictures').getByRole('button');
    await expect(cards).toHaveCount(17);
    await recordGestures(page);
    for (const card of await cards.all()) await card.click();
    await expect.poll(async () => (await gestures(page)).filter((names) => names.length === 0)).toEqual([]);
    await expect.poll(() => running(page)).toBe(0);
    const all = (await gestures(page)).map((names) => names.sort().join());
    // The court cards of the original deck each have a gesture of their own.
    if (deck === 'original') expect(new Set(all).size).toBe(17);
    // Nothing starts over once it has ended.
    await page.waitForTimeout(500);
    expect((await gestures(page)).map((names) => names.sort().join())).toEqual(all);
  });
}

for (const deck of ['trades', 'original']) {
  test(`reduced motion keeps pictures still, ${deck}`, async ({ page }) => {
    await useDeck(page, deck);
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.goto('/gallery');
    await recordGestures(page);
    await page.locator('#pictures').getByRole('button').first().click();
    await page.waitForTimeout(500);
    expect((await gestures(page)).flat()).toEqual([]);
  });
}
