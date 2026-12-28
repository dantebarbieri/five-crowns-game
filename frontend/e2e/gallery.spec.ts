import { expect, test } from '@playwright/test';

test('every pictured card has its own gesture, played once', async ({ page }) => {
  await page.goto('/gallery');
  const cards = page.locator('#pictures').getByRole('button');
  await expect(cards).toHaveCount(17);
  const gestures = new Set<string>();
  for (const card of await cards.all()) {
    await card.click();
    const names = await card.evaluate((el) =>
      el.getAnimations({ subtree: true }).flatMap((a) => (a instanceof CSSAnimation ? [a.animationName] : [])),
    );
    expect(names.length, (await card.textContent()) ?? '').toBeGreaterThan(0);
    gestures.add(names.sort().join());
  }
  expect(gestures.size).toBe(17);
  await expect
    .poll(() =>
      page
        .locator('#pictures')
        .evaluate((el) => el.getAnimations({ subtree: true }).filter((a) => a instanceof CSSAnimation).length),
    )
    .toBe(0);
});

test('reduced motion keeps pictures still', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/gallery');
  const card = page.locator('#pictures').getByRole('button').first();
  await card.click();
  expect(
    await card.evaluate((el) => el.getAnimations({ subtree: true }).filter((a) => a instanceof CSSAnimation).length),
  ).toBe(0);
});
