import { expect, test } from '@playwright/test';

test.use({ serviceWorkers: 'allow' });

test('the app opens and simulates without a network', async ({ page, context, browserName }) => {
  test.skip(browserName === 'webkit', 'Playwright cannot take WebKit offline with a service worker');
  await page.goto('./');
  await page.evaluate(async () => {
    await navigator.serviceWorker.ready;
  });
  await context.setOffline(true);
  await page.goto('./scorecard');
  await expect(page.getByRole('heading', { name: 'Score a table game' })).toBeVisible();
  await page.reload();
  await expect(page.getByRole('heading', { name: 'Score a table game' })).toBeVisible();
  await page.goto('./simulator');
  await page.getByLabel(/^Games/).fill('5');
  await page.getByRole('button', { name: 'Run' }).click();
  await expect(page.getByText(/^10 of 10 games/)).toBeVisible({ timeout: 15_000 });

  // Every deck is there too, though only one had been used.
  await page.goto('./gallery');
  for (const name of ['Nocturne', 'Lamplight', 'Hill Town', 'Regalia', 'Original', 'Five Trades']) {
    const before = await page.locator('#courts svg').last().innerHTML();
    await page.getByRole('radio', { name }).check();
    await expect.poll(() => page.locator('#courts svg').last().innerHTML()).not.toBe(before);
  }
});

test('party links and shared replays always go to the network', async ({ page, context, browserName }) => {
  test.skip(browserName === 'webkit', 'Playwright cannot take WebKit offline with a service worker');
  await page.goto('./');
  await page.evaluate(async () => {
    await navigator.serviceWorker.ready;
  });
  await page.reload();
  await context.setOffline(true);
  for (const path of ['./party/3f1c9a52-7a0e-4d53-9d9c-0f3f6f0f7a11', `./shared/${'0'.repeat(40)}`, './api/meta'])
    await expect(page.goto(path)).rejects.toThrow(/ERR_INTERNET_DISCONNECTED/);
});
