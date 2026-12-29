import { expect, test } from '@playwright/test';
import { signIn } from './accounts-stub';
import { hand, takeTurn } from './helpers';

test('a signed-in player is matched and taken to the table', async ({ page, request, browserName }) => {
  test.skip(browserName === 'webkit', 'WebKit connects accounts in a popup');
  const service = await signIn(page);
  const { room_code } = await (
    await request.post('/api/rooms', { data: { player_name: 'Sam', num_players: 2, rules: 'aunt_janet' } })
  ).json();

  await page.goto('/online');
  await expect(page.getByText('Robin')).toBeVisible();
  await expect(page.getByLabel('Your name')).toHaveCount(0);
  const match = page.getByRole('region', { name: 'Find a match' });
  await match.getByText("Aunt Janet's Rules").click();
  await match.getByText('Rated', { exact: true }).click();
  await match.getByRole('button', { name: 'Find players' }).click();
  await expect(page.getByText('Looking for players…')).toBeVisible();
  expect(service.queued).toEqual({
    game: 'fivecrowns',
    variant: 'aunt_janet',
    pool: 'aunt_janet-rated',
    rated: true,
    rules_version: '1',
  });

  // It follows them around the site.
  await page.getByRole('link', { name: 'Rules', exact: true }).click();
  service.state = { state: 'reserved', request_id: 'r1' };
  await page.getByRole('button', { name: 'Accept' }).click({ timeout: 40_000 });
  service.state = { state: 'assigned', request_id: 'r1', url: `/rooms/${room_code}` };
  await page.waitForURL(`**/rooms/${room_code}`, { timeout: 40_000 });
  await expect(page.getByText('(you)')).toBeVisible();
});

test('a finished game against a bot goes to the account’s history', async ({ page, browserName }) => {
  test.skip(browserName === 'webkit', 'WebKit connects accounts in a popup');
  test.setTimeout(120_000);
  const service = await signIn(page);
  await page.addInitScript(() => {
    localStorage.setItem(
      'five-crowns.setup',
      '{"rules":"standard","seats":[{"name":"You","strategy":null},{"name":"Mia","strategy":"Warden"}]}',
    );
    localStorage.setItem('five-crowns.settings', '{"speed":"instant"}');
  });
  await page.goto('/play');
  await expect(page.getByText('Robin')).toBeVisible();
  await page.getByRole('button', { name: 'Deal the first round' }).click();
  const again = page.getByRole('button', { name: 'Play again' });
  for (let i = 0; i < 5000 && !(await again.isVisible()); i += 1) {
    const next = page.getByRole('button', { name: /^Deal round/ });
    if (await next.isVisible()) await next.click();
    else if (await hand(page).count()) await takeTurn(page);
  }
  await expect.poll(() => service.saved.length).toBe(1);
  expect(service.saved[0]).toMatchObject({ schema: 1, human_seat: 0, record: { rules: 'standard' } });
});
