import { expect, test } from '@playwright/test';

test('comparing rule sets, stopping early and watching a game', async ({ page }) => {
  await page.goto('./simulator');
  await expect(page.getByRole('option', { name: 'Purist' })).toHaveCount(0);
  await page.getByLabel(/^Games/).fill('200000');
  await page.getByRole('button', { name: 'Run' }).click();
  await expect(page.getByRole('table', { name: /Standard against/ })).toBeVisible();
  await page.getByRole('button', { name: 'Pause' }).click();
  await expect(page.getByText(/, paused/)).toBeVisible();
  await page.getByRole('button', { name: 'Resume' }).click();
  await page.getByRole('button', { name: 'Stop' }).click();
  await expect(page.getByText(/stopped early/)).toBeVisible();
  await page.locator('#games ~ ul button').first().click();
  await expect(page.getByRole('heading', { name: 'Replay' })).toBeVisible();
});

test('Purist is offered for Aunt Janet’s Rules only', async ({ page }) => {
  await page.goto('./simulator');
  await page
    .getByText('Aunt Janet’s Rules', { exact: true })
    .or(page.getByText("Aunt Janet's Rules", { exact: true }))
    .first()
    .click();
  await expect(page.getByLabel('Bot 1').getByRole('option', { name: 'Purist' })).toHaveCount(1);
});
