import { expect, test } from '@playwright/test';

test.use({ serviceWorkers: 'allow' });

test('the app opens and simulates without a network', async ({ page, context, browserName }) => {
  test.skip(browserName === 'webkit', 'Playwright cannot take WebKit offline with a service worker');
  await page.goto('/');
  await page.evaluate(async () => {
    await navigator.serviceWorker.ready;
  });
  await context.setOffline(true);
  await page.goto('/simulator');
  await page.getByLabel(/^Games/).fill('5');
  await page.getByRole('button', { name: 'Run' }).click();
  await expect(page.getByText(/^10 of 10 games/)).toBeVisible({ timeout: 15_000 });
});
