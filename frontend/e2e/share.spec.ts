import { expect, test, type Page } from '@playwright/test';
import { signIn } from './accounts-stub';
import { audit } from './audit';

// The site in front of `share-server`, where accounts are switched on.
const site = `http://localhost:${process.env.SHARE_WEB_PORT ?? 5283}`;
test.use({ baseURL: site });

interface Finished {
  id: string;
  code: string;
  session: string;
  token: string;
}

async function finishedGame(page: Page): Promise<Finished> {
  const game = (await (await page.request.post('/api/test/game')).json()) as Finished;
  await signIn(page, 'full', game.token);
  return game;
}

const heading = (page: Page, name: string) => page.getByRole('heading', { level: 1, name });
const link = (page: Page) => page.getByRole('textbox', { name: 'Link to this game' });

test('a player shares a replay, someone without an account watches it, and the player stops', async ({ page, browser }) => {
  const game = await finishedGame(page);
  await page.goto(`/replay/${game.id}`);
  await page.getByRole('button', { name: 'Share replay' }).click();
  const dialog = page.getByRole('dialog', { name: 'Share replay' });
  await expect(dialog).toContainText('see every hand');
  await expect(link(page)).toHaveCount(0);
  await dialog.getByRole('button', { name: 'Make a link' }).click();
  await expect(link(page)).toHaveValue(new RegExp(`^${site}/shared/[0-9a-f]{40}$`));
  const url = await link(page).inputValue();
  expect(url).not.toContain(game.id);
  await expect(dialog.getByRole('button', { name: /^(Copy|Send) link$/ }).first()).toBeFocused();

  const visitor = await browser.newContext({ serviceWorkers: 'block' });
  try {
    const watcher = await visitor.newPage();
    const asked: string[] = [];
    watcher.on('request', (request) => asked.push(request.url()));
    await watcher.goto(url);
    await expect(heading(watcher, 'A game shared by Robin')).toBeVisible();
    await expect(watcher).toHaveTitle(/^Shared replay/);
    await expect(watcher.getByRole('option', { name: 'Player 2' })).toBeAttached();
    await expect(watcher.getByText('Benedict')).toHaveCount(0);
    await expect(watcher.getByRole('button', { name: 'Share replay' })).toHaveCount(0);
    await expect(watcher.locator('meta[name=robots]')).toHaveAttribute('content', /noindex/);
    await expect(watcher.locator('meta[name=referrer]')).toHaveAttribute('content', 'no-referrer');
    expect(asked.filter((address) => !address.startsWith(site) && !/^(data|blob):/.test(address))).toEqual([]);

    // The link outlives the dialog, and can be stopped later.
    await page.reload();
    await page.getByRole('button', { name: 'Share replay' }).click();
    await expect(link(page)).toHaveValue(url);
    await page.getByRole('button', { name: 'Stop sharing' }).click();
    await expect(page.getByRole('status')).toContainText('The old link no longer works');
    await expect(page.getByRole('button', { name: 'Make a link' })).toBeFocused();

    await watcher.reload();
    await expect(heading(watcher, 'This link does not work any more')).toBeVisible();
    expect((await watcher.request.get(url.replace('/shared/', '/api/shared/'))).status()).toBe(404);
  } finally {
    await visitor.close();
  }
});

test('the end of an online game offers the link, and copying works from one tap', async ({ page, context, browserName }) => {
  if (browserName === 'chromium') await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  const game = await finishedGame(page);
  await page.addInitScript(
    ([code, session]) => localStorage.setItem('five-crowns.rooms', JSON.stringify([[code, session]])),
    [game.code, game.session],
  );
  await page.goto(`/rooms/${game.code}`);
  await page.getByRole('button', { name: 'Share replay' }).click();
  await page.getByRole('button', { name: 'Make a link' }).click();
  const url = await link(page).inputValue();
  await page.getByRole('button', { name: 'Copy link' }).click();
  await expect(page.getByRole('status')).toHaveText('Link copied.');
  if (browserName === 'chromium') expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(url);
  await page.keyboard.press('Escape');
  await expect(page.getByRole('button', { name: 'Share replay' })).toBeFocused();
});

test('the share sheet opens within the tap where a phone has one', async ({ page }, { project }) => {
  test.skip(project.name.startsWith('desktop'), 'Only for phones');
  const game = await finishedGame(page);
  await page.addInitScript(() => {
    navigator.share = async (data) => {
      Object.assign(window, { shared: { ...data, active: navigator.userActivation?.isActive } });
    };
  });
  await page.goto(`/replay/${game.id}`);
  await page.getByRole('button', { name: 'Share replay' }).click();
  await page.getByRole('button', { name: 'Make a link' }).click();
  const url = await link(page).inputValue();
  await page.getByRole('button', { name: 'Send link' }).click();
  expect(await page.evaluate(() => (window as unknown as { shared: object }).shared)).toMatchObject({
    url,
    title: 'Five Crowns replay',
    active: true,
  });
});

test('no button where sharing cannot work', async ({ page }) => {
  const game = (await (await page.request.post('/api/test/game')).json()) as Finished;
  await signIn(page, 'full', 'not-a-player');
  const answer = page.waitForResponse(/\/share$/);
  await page.goto(`/replay/${game.id}`);
  expect((await answer).status()).toBe(404);
  await expect(page.getByRole('button', { name: 'Share replay' })).toHaveCount(0);
});

test('a replay from another version is explained', async ({ page }) => {
  await page.route('**/api/shared/*', (route) => route.fulfill({ status: 422, body: 'Other version' }));
  await page.goto(`/shared/${'0'.repeat(40)}`);
  await expect(heading(page, 'This replay cannot be played here')).toBeVisible();
});

test('sharing fits the smallest phone, light and dark', async ({ page }, { project }) => {
  test.skip(project.name.startsWith('desktop'), 'Only for phones');
  const game = await finishedGame(page);
  await page.setViewportSize({ width: 320, height: 568 });
  const fits = async () => {
    for (const colorScheme of ['light', 'dark'] as const) {
      await page.emulateMedia({ colorScheme });
      await expect.poll(() => page.evaluate(audit)).toEqual([]);
    }
  };
  await page.goto(`/replay/${game.id}`);
  await page.getByRole('button', { name: 'Share replay' }).click();
  await fits();
  await page.getByRole('button', { name: 'Make a link' }).click();
  await expect(link(page)).toBeVisible();
  await fits();
  const url = await link(page).inputValue();
  await page.goto(url);
  await expect(heading(page, 'A game shared by Robin')).toBeVisible();
  await fits();
  await page.goto(url.slice(0, -1));
  await expect(heading(page, 'This link does not work any more')).toBeVisible();
  await fits();
});
