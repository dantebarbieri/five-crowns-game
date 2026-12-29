import { expect, test, type Browser, type Page } from '@playwright/test';
import { hand, takeTurn } from './helpers';

/** A person with their own browser. */
async function person(browser: Browser, name: string) {
  const context = await browser.newContext();
  await context.addInitScript((who) => {
    localStorage.setItem('five-crowns.name', who);
    if (!localStorage.getItem('five-crowns.settings')) {
      localStorage.setItem('five-crowns.settings', '{"speed":"instant"}');
    }
  }, name);
  const page = await context.newPage();
  const urls: string[] = [];
  page.on('request', (r) => urls.push(r.url()));
  page.on('websocket', (ws) => urls.push(ws.url()));
  return { page, context, urls };
}

async function openTable(page: Page, rules: string, seats: number) {
  await page.goto('/online');
  await page.getByText(rules, { exact: true }).first().click();
  await page.getByRole('combobox', { name: 'Seats' }).selectOption(String(seats));
  await page.getByRole('button', { name: 'Start a table' }).click();
  await page.waitForURL(/\/rooms\/.+/);
  return page.url().split('/').at(-1)!;
}

async function sit(page: Page, code: string) {
  await page.goto(`/rooms/${code}`);
  await page.getByRole('button', { name: 'Take a seat' }).click();
  await expect(page.getByText('(you)')).toBeVisible();
}

const start = (page: Page) => page.getByRole('button', { name: 'Deal the first round' }).click();
const myTurn = (page: Page) => page.getByRole('button', { name: /^Deck/ }).and(page.locator(':enabled')).count();
const ready = (page: Page) => page.getByRole('button', { name: /^Ready for round/ });
const cardKeys = (page: Page) =>
  hand(page).evaluateAll((els) => els.map((el) => el.getAttribute('data-key')!.split('#')[0]).sort());

for (const rules of ['Standard', "Aunt Janet's Rules"]) {
  test(`two people play a whole ${rules} game, and one drops out and returns`, async ({ browser }) => {
    test.setTimeout(240_000);
    const ann = await person(browser, 'Ann');
    const ben = await person(browser, 'Ben');
    const code = await openTable(ann.page, rules, 2);
    await sit(ben.page, code);
    await start(ann.page);
    await expect(hand(ann.page)).toHaveCount(3);
    await expect(hand(ben.page)).toHaveCount(3);

    const over = ann.page.getByRole('heading', { name: /wins?$|share the win/ });
    let dropped = false;
    for (let i = 0; i < 3000 && !(await over.isVisible()); i += 1) {
      let moved = false;
      for (const { page } of [ann, ben]) {
        if (await ready(page).isVisible()) {
          await ready(page).click();
          await expect(ready(page)).toBeHidden();
          moved = true;
        } else if (await myTurn(page)) {
          await takeTurn(page);
          await expect.poll(() => myTurn(page), { intervals: [20] }).toBe(0);
          moved = true;
        }
      }
      const third = ben.page.getByText('Round 3/11', { exact: true });
      if (!dropped && (await third.isVisible()) && (await myTurn(ann.page))) {
        dropped = true;
        await expect(hand(ben.page)).toHaveCount(5);
        const before = await cardKeys(ben.page);
        await ben.page.close();
        await expect(ann.page.getByText('Offline')).toBeVisible();
        ben.page = await ben.context.newPage();
        await ben.page.goto('/online');
        await ben.page.getByRole('link', { name: `Return to table ${code}` }).click();
        await expect(hand(ben.page)).toHaveCount(5);
        expect(await cardKeys(ben.page)).toEqual(before);
        await expect(ann.page.getByText('Offline')).toHaveCount(0);
      }
      if (!moved) await ann.page.waitForTimeout(20);
    }
    expect(dropped).toBe(true);
    await expect(over).toBeVisible();
    await expect(ben.page.getByRole('heading', { name: /wins?$|share the win/ })).toBeVisible();

    await ben.page.getByRole('link', { name: 'Watch the replay' }).click();
    await ben.page.waitForURL(/\/replay\/.+/);
    await expect(ben.page.getByText(/^Best arrangement/)).toHaveCount(2);

    const secret = await ann.page.evaluate(() => JSON.parse(localStorage.getItem('five-crowns.rooms')!)[0][1]);
    expect(secret.length).toBeGreaterThan(20);
    expect(ann.urls.filter((url) => url.includes(secret))).toEqual([]);
    expect(ann.urls.some((url) => url.startsWith('ws'))).toBe(true);
    await ann.context.close();
    await ben.context.close();
  });
}

test('an arrangement made out of turn survives a reload', async ({ browser }) => {
  const ann = await person(browser, 'Ann');
  const ben = await person(browser, 'Ben');
  const code = await openTable(ann.page, 'Standard', 2);
  await sit(ben.page, code);
  await start(ann.page);
  await expect(hand(ann.page)).toHaveCount(3);
  await expect(hand(ben.page)).toHaveCount(3);
  const waiting = (await myTurn(ann.page)) ? ben.page : ann.page;
  await waiting.waitForTimeout(500);
  for (const card of await hand(waiting).all()) await card.click({ position: { x: 12, y: 30 } });
  await waiting.getByRole('button', { name: 'Group', exact: true }).click();
  const grouped = waiting.getByRole('button', { name: /, in / });
  await expect(grouped).toHaveCount(3);
  await waiting.waitForTimeout(600);
  await waiting.reload();
  await expect(hand(waiting)).toHaveCount(3);
  await expect(grouped).toHaveCount(3);
  await ann.context.close();
  await ben.context.close();
});

test('a table with bots, hints off, and someone watching', async ({ browser }) => {
  const ann = await person(browser, 'Ann');
  const eve = await person(browser, 'Eve');
  const code = await openTable(ann.page, "Aunt Janet's Rules", 4);
  await ann.page.getByLabel('Allow hints').click();
  await ann.page.getByRole('button', { name: 'Fill open seats with bots' }).click();
  await start(ann.page);
  await expect(hand(ann.page)).toHaveCount(3);
  await expect(ann.page.getByRole('button', { name: 'Suggest melds' })).toHaveCount(0);

  await eve.page.goto(`/rooms/${code}`);
  await eve.page.getByRole('button', { name: 'Just watch' }).click();
  await expect(eve.page.getByText('You are watching.')).toBeVisible();
  await expect(eve.page.getByRole('group', { name: 'Your hand' })).toHaveCount(0);

  await expect.poll(() => myTurn(ann.page), { timeout: 20_000 }).toBe(1);
  await ann.page.getByRole('button', { name: /^Deck/ }).click();
  await expect(hand(ann.page)).toHaveCount(4);
  await ann.context.close();
  await eve.context.close();
});

test('the host can remove someone, who is told why', async ({ browser }) => {
  const ann = await person(browser, 'Ann');
  const ben = await person(browser, 'Ben');
  const code = await openTable(ann.page, 'Standard', 3);
  await sit(ben.page, code);
  await ann.page.getByRole('button', { name: 'Remove Ben' }).click();
  await expect(ben.page.getByRole('heading', { name: 'You are not at this table' })).toBeVisible();
  await ben.page.getByRole('button', { name: 'Try to join again' }).click();
  await expect(ben.page.getByRole('button', { name: 'Take a seat' })).toBeVisible();
  await ben.page.goto('/rooms/NOSUCH');
  await expect(ben.page.getByRole('alert')).toContainText('There is no room with that code');
  await ann.context.close();
  await ben.context.close();
});
