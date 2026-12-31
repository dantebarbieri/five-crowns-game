import { expect, test, type Browser, type Page } from '@playwright/test';
import { hand, openDeck, settled, takeTurn, tracker } from './helpers';

/** A person with their own browser. */
async function person(browser: Browser, name: string, reducedMotion: 'reduce' | 'no-preference' = 'reduce') {
  const context = await browser.newContext({ reducedMotion });
  await context.addInitScript((who) => {
    localStorage.setItem('five-crowns.name', who);
    if (!localStorage.getItem('five-crowns.settings')) {
      localStorage.setItem('five-crowns.settings', '{"speed":"instant"}');
    }
  }, name);
  const page = await context.newPage();
  const urls: string[] = [];
  page.on('request', (r) => urls.push(r.url()));
  const sent: string[] = [];
  page.on('websocket', (ws) => {
    urls.push(ws.url());
    ws.on('framesent', (frame) => sent.push(String(frame.payload)));
  });
  return { page, context, urls, sent };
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
const myTurn = (page: Page) => openDeck(page).count();
const ready = (page: Page) => page.getByRole('button', { name: /^Ready for round/ });
/** The round on screen, or 0 between rounds. */
const roundOf = async (page: Page) => {
  if (!(await hand(page).count())) return 0;
  return Number(/\d+/.exec((await page.getByText(/^Round \d+\//).textContent()) ?? '')?.[0] ?? 0);
};
const cardKeys = (page: Page) =>
  hand(page).evaluateAll((els) => els.map((el) => el.getAttribute('data-key')!.split('#')[0]).sort());

for (const rules of ['Standard', "Aunt Janet's Rules"]) {
  test(`two people play a whole ${rules} game, and one drops out and returns`, async ({ browser }) => {
    // WebKit on the CI runner has no GPU and takes 2.9 to 3.6 s a turn, steadily, against
    // 0.3 to 0.8 s in Chromium. The fixed deal needs up to 58 turns: about three and a half
    // minutes there, plus the drop, the replay and a runner having a bad day.
    test.setTimeout(browser.browserType().name() === 'webkit' ? 600_000 : 240_000);
    const ann = await person(browser, 'Ann');
    const ben = await person(browser, 'Ben');
    const code = await openTable(ann.page, rules, 2);
    await sit(ben.page, code);
    await start(ann.page);
    await expect(hand(ann.page)).toHaveCount(3);
    await expect(hand(ben.page)).toHaveCount(3);

    const over = ann.page.getByRole('heading', { name: /wins?$|share the win/ });
    const progress = tracker(`two people, ${rules}`);
    let dropped = false;
    while (!(await over.isVisible())) {
      let moved = false;
      for (const { page } of [ann, ben]) {
        if (await ready(page).isVisible()) {
          await ready(page).click();
          await expect(ready(page)).toBeHidden();
          moved = true;
        } else if (await myTurn(page)) {
          await takeTurn(page);
          await progress.turn(page);
          await expect.poll(() => myTurn(page), { intervals: [20] }).toBe(0);
          moved = true;
        }
      }
      // Ben leaves on Ann's turn, from round 3 on, while he still holds his cards: a hand
      // that is laid down is not in front of him any more.
      const round = await roundOf(ben.page);
      if (
        !dropped &&
        round >= 3 &&
        (await myTurn(ann.page)) &&
        !(await ann.page.getByText(/^Your last turn/).isVisible())
      ) {
        dropped = true;
        await expect(hand(ben.page)).toHaveCount(round + 2);
        const before = await cardKeys(ben.page);
        await ben.page.close();
        await expect(ann.page.getByText('Offline')).toBeVisible();
        ben.page = await ben.context.newPage();
        await ben.page.goto('/online');
        await ben.page.getByRole('link', { name: `Return to table ${code}` }).click();
        await expect(hand(ben.page)).toHaveCount(round + 2);
        expect(await cardKeys(ben.page)).toEqual(before);
        await expect(ann.page.getByText('Offline')).toHaveCount(0);
      }
      if (!moved) await ann.page.waitForTimeout(20);
    }
    progress.done();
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
  await expect.poll(async () => (await myTurn(ann.page)) + (await myTurn(ben.page))).toBe(1);
  const { page: waiting, sent } = (await myTurn(ann.page)) ? ben : ann;
  await settled(waiting);
  for (const card of await hand(waiting).all()) await card.click({ position: { x: 12, y: 30 } });
  await waiting.getByRole('button', { name: 'Group', exact: true }).click();
  const grouped = waiting.getByRole('button', { name: /, in / });
  await expect(grouped).toHaveCount(3);
  await expect.poll(() => sent.some((message) => message.includes('"Arrange"'))).toBe(true);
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

test('the table can be sent again while cards are moving', async ({ browser }) => {
  const ann = await person(browser, 'Ann', 'no-preference');
  const problems: string[] = [];
  ann.page.on('pageerror', (e) => problems.push(e.message));
  ann.page.on('console', (m) => m.type() === 'error' && problems.push(m.text()));
  await ann.page.addInitScript(() => localStorage.setItem('five-crowns.settings', '{"speed":"slow"}'));
  let drop = () => {};
  let connections = 0;
  await ann.page.routeWebSocket(/\/api\/rooms\//, (page) => {
    const server = page.connectToServer();
    connections += 1;
    page.onMessage((m) => server.send(m));
    // Everything arrives three times, the copies in the middle of the animation.
    server.onMessage((m) => {
      page.send(m);
      for (const ms of [90, 260]) setTimeout(() => page.send(m), ms);
    });
    drop = () => void page.close({ code: 3000 }).then(() => server.close());
  });
  await openTable(ann.page, "Aunt Janet's Rules", 4);
  await ann.page.getByRole('button', { name: 'Fill open seats with bots' }).click();
  // Late copies from before the seats were filled turn the button off for a moment.
  await ann.page.waitForTimeout(500);
  await start(ann.page);
  await expect(hand(ann.page)).toHaveCount(3);
  for (let i = 0; i < 6; i += 1) {
    // Reconnecting at uneven moments catches cards at every stage of a move.
    await ann.page.waitForTimeout(500 + i * 170);
    if (await myTurn(ann.page)) await ann.page.getByRole('button', { name: /^Deck/ }).click();
    await ann.page.waitForTimeout(60 + i * 60);
    drop();
    await expect.poll(() => connections).toBeGreaterThan(i + 1);
  }
  await expect(hand(ann.page).first()).toBeVisible();

  // The same in the middle of dragging a card.
  await settled(ann.page);
  const cards = await hand(ann.page).count();
  const from = (await hand(ann.page).first().boundingBox())!;
  const to = (await hand(ann.page).last().boundingBox())!;
  await ann.page.mouse.move(from.x + 12, from.y + 25);
  await ann.page.mouse.down();
  await ann.page.mouse.move(from.x + 40, from.y + 20, { steps: 4 });
  const seen = connections;
  drop();
  await expect.poll(() => connections).toBeGreaterThan(seen);
  await ann.page.waitForTimeout(400);
  await ann.page.mouse.move(to.x + to.width - 6, to.y + 25, { steps: 4 });
  await ann.page.mouse.up();
  await expect(hand(ann.page)).toHaveCount(cards);
  await expect(ann.page.getByText(/^Round 1\//)).toBeVisible();
  expect(problems).toEqual([]);
  await ann.context.close();
});

test('a party link brings everyone to one table', async ({ browser }) => {
  const link = `/party/${crypto.randomUUID()}`;
  const [ann, ben, eve] = await Promise.all(['Ann', 'Ben', 'Eve'].map((name) => person(browser, name)));
  await Promise.all([ann.page.goto(`${link}#name=Mom`), ben.page.goto(link)]);
  for (const { page } of [ann, ben]) {
    await page.waitForURL(/\/rooms\/[^#]+$/);
    await expect(page.getByText('(you)')).toBeVisible();
    await expect(page.getByText('Open seat', { exact: true }).locator('visible=true')).toHaveCount(5);
  }
  expect(ann.page.url()).toBe(ben.page.url());
  await expect(ben.page.getByText('Mom', { exact: true })).toBeVisible();

  // Opening it again is no second seat.
  await ben.page.goto(link);
  await expect(ben.page.getByText('(you)')).toBeVisible();
  const [host, guest] = (await ann.page.getByRole('button', { name: 'Remove open seats' }).count())
    ? [ann, ben]
    : [ben, ann];
  await host.page.getByRole('button', { name: 'Remove open seats' }).click();
  await start(host.page);
  await expect(hand(guest.page)).toHaveCount(3);

  await eve.page.goto(link);
  await expect(eve.page.getByRole('alert')).toContainText('That game has already started');
  await eve.page.getByRole('button', { name: 'Just watch' }).click();
  await expect(eve.page.getByText('You are watching.')).toBeVisible();
  for (const { context } of [ann, ben, eve]) await context.close();
});

test('someone whose seat was freed while they were away is seated again', async ({ browser }) => {
  const link = `/party/${crypto.randomUUID()}`;
  const [ann, ben] = await Promise.all(['Ann', 'Ben'].map((name) => person(browser, name)));
  await ann.page.goto(link);
  await expect(ann.page.getByText('(you)')).toBeVisible();
  let away = false;
  let drop = () => {};
  await ben.page.routeWebSocket(/\/api\/rooms\//, (page) => {
    if (away) return void page.close({ code: 3000 });
    const server = page.connectToServer();
    drop = () => void page.close({ code: 3000 }).then(() => server.close());
  });
  await ben.page.goto(link);
  await expect(ben.page.getByText('(you)')).toBeVisible();

  away = true;
  drop();
  await expect(ann.page.getByText('Not connected')).toBeVisible();
  await expect(ben.page.getByText('You are offline. Reconnecting…')).toBeVisible();
  await ann.page.getByRole('button', { name: 'Remove Ben' }).click();
  await expect(ann.page.getByRole('button', { name: 'Remove Ben' })).toHaveCount(0);

  away = false;
  await ben.page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));
  await expect(ann.page.getByRole('button', { name: 'Remove Ben' })).toBeVisible();
  await expect(ben.page.getByText('(you)')).toBeVisible();
  await expect(ben.page.getByText('You are offline. Reconnecting…')).toHaveCount(0);
  for (const { context } of [ann, ben]) await context.close();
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
