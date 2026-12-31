import { expect, test, type Locator, type Page } from '@playwright/test';
import { signIn } from './accounts-stub';
import { BOTS, endOfRound, hand, openSave, positionInRound, prepare, settled, YOU } from './helpers';

const RULES = ['standard', 'aunt_janet'];
const bubble = (page: Page) => page.locator('[data-slot=bot-bubble]');
const badges = (page: Page) => page.locator('[data-slot=bot]');
const seats = (page: Page) => page.locator('[data-part=seats]');
const badge = (page: Page, name: string) =>
  seats(page).getByRole('button', { name: new RegExp(`^${name} is a bot: `) });
const press = (target: Locator) => (test.info().project.use.hasTouch ? target.tap() : target.click());
const crowd = (n: number, rules = 'aunt_janet') =>
  // Purist only plays Aunt Janet's Rules.
  [YOU, ...BOTS.slice(0, n - 1)].map((s) => (rules === 'standard' && s.strategy === 'Purist' ? { ...s, strategy: 'Greedy' } : s));
const table = (page: Page, n: number, rules = 'aunt_janet') =>
  openSave(page, positionInRound(rules, crowd(n, rules), 6, n));

/** What is wrong with the open bubble: past an edge, cut off, or under something. */
const misplaced = (page: Page) =>
  bubble(page).evaluate((el) => {
    const box = el.getBoundingClientRect();
    const inset = (side: string) =>
      parseFloat(getComputedStyle(document.documentElement).getPropertyValue(`--inset-${side}`)) || 0;
    const wrong: string[] = [];
    if (box.left < inset('left') || box.right > innerWidth - inset('right'))
      wrong.push(`from ${box.left} to ${box.right}`);
    if (box.top < inset('top') || box.bottom > innerHeight - inset('bottom'))
      wrong.push(`down from ${box.top} to ${box.bottom}`);
    if (el.scrollHeight > el.clientHeight + 1) wrong.push('scrolls');
    for (const x of [box.left + 5, box.right - 5])
      for (const y of [box.top + 5, box.bottom - 5])
        if (!el.contains(document.elementFromPoint(x, y))) wrong.push(`covered at ${x},${y}`);
    return wrong;
  });

/** Badges that a finger cannot reach over 44 by 44 px, scrolled to the middle first. */
const tooSmall = (page: Page) =>
  badges(page).evaluateAll((all) =>
    all.flatMap((el) => {
      const dialog = document.querySelector('[role=dialog]');
      if (!el.checkVisibility() || (dialog && !dialog.contains(el))) return [];
      el.scrollIntoView({ block: 'center', behavior: 'instant' });
      const box = el.getBoundingClientRect();
      const hit = (x: number, y: number) => el.contains(document.elementFromPoint(x, y));
      const reach = (x: number, y: number, dx: number, dy: number) => {
        let n = 0;
        while (n < 200 && hit(x + dx * (n + 1), y + dy * (n + 1))) n += 1;
        return n;
      };
      const [x, y] = [box.left + box.width / 2, box.top + box.height / 2];
      const wide = reach(x, y, -1, 0) + reach(x, y, 1, 0) + 1;
      const high = reach(x, y, 0, -1) + reach(x, y, 0, 1) + 1;
      return wide < 43 || high < 43 ? [`${el.getAttribute('aria-label')}: ${wide}x${high}`] : [];
    }),
  );

const places = (page: Page) =>
  page
    .locator('[data-spot], .hand-card')
    .evaluateAll((els) =>
      els.map((el) => el.getBoundingClientRect()).map((b) => [b.x, b.y, b.width, b.height].map(Math.round).join()),
    );

test('a tap opens it, and the same tap, another badge, the table or Escape closes it', async ({ page }) => {
  await table(page, 4);
  const mia = badge(page, 'Mia');
  await expect(badges(page)).toHaveCount(3);
  await expect(mia).toHaveAccessibleName('Mia is a bot: Warden');
  await expect(mia).toHaveAttribute('aria-expanded', 'false');

  await press(mia);
  await expect(bubble(page)).toContainText(/^Warden\w+, about \d+\./);
  await expect(mia).toHaveAttribute('aria-expanded', 'true');
  expect(await mia.getAttribute('aria-controls')).toBe(await bubble(page).getAttribute('id'));
  // It is still there after everything that a tap sets off.
  await page.waitForTimeout(500);
  await expect(bubble(page)).toBeVisible();
  await press(mia);
  await expect(bubble(page)).toHaveCount(0);
  await page.waitForTimeout(500);
  await expect(bubble(page)).toHaveCount(0);

  await press(mia);
  await press(badge(page, 'Zoe'));
  await expect(bubble(page)).toHaveCount(1);
  await expect(bubble(page)).toContainText('Booker');
  await press(page.getByText(/^Round 6/));
  await expect(bubble(page)).toHaveCount(0);

  await press(mia);
  await page.keyboard.press('Escape');
  await expect(bubble(page)).toHaveCount(0);

  // The game goes on under it.
  await press(mia);
  await press(page.getByRole('button', { name: /^Deck/ }));
  await expect(bubble(page)).toHaveCount(0);
  await expect(hand(page)).toHaveCount(9);
});

test('a badge and the pile under it do not get in each other’s way', async ({ page, hasTouch }) => {
  test.skip(!hasTouch, 'Only for phones');
  await page.setViewportSize({ width: 320, height: 568 });
  await table(page, 7);
  const pile = seats(page).getByRole('button', { name: "Max's discard pile" });
  await settled(page);
  const at = (await pile.boundingBox())!;
  await page.touchscreen.tap(at.x + at.width / 2, at.y - 3);
  await expect(bubble(page)).toContainText('Greedy');
  await expect(hand(page)).toHaveCount(8);
  await page.keyboard.press('Escape');
  await expect(bubble(page)).toHaveCount(0);
  await page.touchscreen.tap(at.x + at.width / 2, at.y + 3);
  await expect(hand(page)).toHaveCount(9);
  await expect(bubble(page)).toHaveCount(0);
});

test('a mouse opens it by being there, and a click keeps it', async ({ page, hasTouch }) => {
  test.skip(hasTouch, 'desktop only');
  await table(page, 4);
  const away = () => page.mouse.move(2, 2);
  await badge(page, 'Mia').hover();
  await expect(bubble(page)).toContainText('Warden');
  await bubble(page).hover();
  await page.waitForTimeout(400);
  await expect(bubble(page)).toBeVisible();
  await away();
  await expect(bubble(page)).toHaveCount(0);

  await badge(page, 'Mia').click();
  await away();
  await page.waitForTimeout(400);
  await expect(bubble(page)).toBeVisible();
  await badge(page, 'Leo').hover();
  await expect(bubble(page)).toHaveCount(1);
  await expect(bubble(page)).toContainText('Actuary');

  // Closed by a click, it stays closed while the mouse is still there.
  await badge(page, 'Leo').click();
  await badge(page, 'Leo').click();
  await expect(bubble(page)).toHaveCount(0);
  await badge(page, 'Leo').hover({ position: { x: 3, y: 12 } });
  await page.waitForTimeout(300);
  await expect(bubble(page)).toHaveCount(0);

  // A badge that scrolls to a mouse that does not move stays shut too.
  await page.goto('./play');
  await page.setViewportSize({ width: 1000, height: 500 });
  await expect(badges(page)).toHaveCount(3);
  const box = (await badges(page).first().boundingBox())!;
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2 - 150);
  await page.evaluate(() => window.scrollBy({ top: 150, behavior: 'instant' }));
  await page.waitForTimeout(500);
  await expect(bubble(page)).toHaveCount(0);
});

test('Enter and Space open it, and the focus stays', async ({ page, hasTouch }) => {
  test.skip(hasTouch, 'desktop only');
  await table(page, 4);
  const mia = badge(page, 'Mia');
  await mia.focus();
  await expect(bubble(page)).toHaveCount(0);
  for (const key of ['Enter', 'Space']) {
    await page.keyboard.press(key);
    await expect(bubble(page)).toBeVisible();
    await expect(mia).toBeFocused();
    await page.keyboard.press(key);
    await expect(bubble(page)).toHaveCount(0);
  }
  await page.keyboard.press('Enter');
  await page.keyboard.press('Escape');
  await expect(bubble(page)).toHaveCount(0);
  await expect(mia).toBeFocused();
  await page.keyboard.press('Enter');
  await page.keyboard.press('Tab');
  await expect(bubble(page)).toHaveCount(0);

  // In a dialog, Escape closes one thing at a time.
  await page.getByRole('button', { name: 'Scores' }).click();
  const listed = page.getByRole('list', { name: 'Bots at this table' }).getByRole('button').first();
  await listed.focus();
  await page.keyboard.press('Enter');
  await expect(bubble(page)).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(bubble(page)).toHaveCount(0);
  await expect(page.getByRole('dialog')).toBeVisible();
  await expect(listed).toBeFocused();
});

const SIZES = [
  { width: 320, height: 568, inset: [0, 0, 0, 0] },
  { width: 568, height: 320, inset: [0, 0, 0, 0] },
  { width: 844, height: 390, inset: [0, 59, 21, 59] },
  { width: 390, height: 844, inset: [59, 0, 34, 0] },
  { width: 768, height: 1024, inset: [0, 0, 0, 0] },
];
for (const players of [2, 4, 7]) {
  test(`every bubble fits every screen with ${players} players`, async ({ page, hasTouch }) => {
    test.skip(!hasTouch, 'Only for phones');
    test.setTimeout(240_000);
    for (const rules of RULES) {
      await table(page, players, rules);
      for (const { width, height, inset } of SIZES) {
        await page.setViewportSize({ width, height });
        await page.evaluate(
          (px) =>
            ['top', 'right', 'bottom', 'left'].forEach((side, i) =>
              document.documentElement.style.setProperty(`--inset-${side}`, `${px[i]}px`),
            ),
          inset,
        );
        await page.waitForTimeout(200);
        await settled(page);
        const where = `${rules}, ${width}x${height}`;
        const before = await places(page);
        await expect(badges(page)).toHaveCount(players - 1);
        expect.soft(await tooSmall(page), where).toEqual([]);
        for (const one of await badges(page).all()) {
          await one.tap();
          await expect(bubble(page)).toBeVisible();
          await expect.poll(() => misplaced(page), `${where}, ${await one.getAttribute('aria-label')}`).toEqual([]);
          expect(await places(page), where).toEqual(before);
          // It may lie over the next badge.
          await page.keyboard.press('Escape');
          await expect(bubble(page)).toHaveCount(0);
        }
      }
    }
  });
}

test('setup, results and scores have it too', async ({ page, hasTouch }) => {
  await prepare(page, 'aunt_janet', crowd(4));
  if (hasTouch) await page.setViewportSize({ width: 320, height: 568 });
  const reachable = async () => hasTouch && expect(await tooSmall(page)).toEqual([]);
  await page.goto('./play');
  await expect(badges(page)).toHaveCount(3);
  await reachable();
  await press(badges(page).first());
  await expect(bubble(page)).toContainText('Warden');
  expect(await misplaced(page)).toEqual([]);
  await page.evaluate(() => window.scrollBy(0, 60));
  await expect(bubble(page)).toHaveCount(0);

  await openSave(page, endOfRound('aunt_janet', crowd(4), 6));
  await expect(badges(page)).toHaveCount(3);
  await reachable();
  await press(badges(page).first());
  await expect(bubble(page)).toBeVisible();
  await page.keyboard.press('Escape');
  await page.getByRole('button', { name: 'Scores' }).click();
  await reachable();
  await expect(page.getByRole('dialog').getByText('Warden')).toHaveCount(0);
  await press(page.getByRole('dialog').getByRole('button', { name: 'Leo is a bot: Actuary' }));
  await expect(bubble(page)).toContainText('Actuary');
  expect(await misplaced(page)).toEqual([]);
});

test('it goes when the device goes to the next person', async ({ page }) => {
  await prepare(page, 'standard', [YOU, { name: 'Ann', strategy: null }, BOTS[0]], { speed: 'slow' });
  await openSave(page, positionInRound('standard', [YOU, BOTS[0], BOTS[1]], 3).replace('"strategy":"Actuary"', '"strategy":null'));
  await page.getByRole('button', { name: /Show my cards$/ }).click();
  await press(page.getByRole('button', { name: /^Deck/ }));
  await expect(hand(page)).toHaveCount(6);
  await hand(page).first().click();
  await page.getByRole('button', { name: /^Discard the/ }).click();
  await press(badge(page, 'Mia'));
  await expect(bubble(page)).toBeVisible();
  await expect(page.getByRole('dialog', { name: /^Pass the device/ })).toBeVisible();
  await expect(bubble(page)).toHaveCount(0);
});

test('the lobby has it, and the bubble goes with its seat', async ({ page }) => {
  await page.goto('./online');
  await page.getByRole('combobox', { name: 'Seats' }).selectOption('4');
  await page.getByRole('button', { name: 'Start a table' }).click();
  await page.getByRole('button', { name: 'Fill open seats with bots' }).click();
  await expect(badges(page)).toHaveCount(3);
  if (test.info().project.use.hasTouch) expect(await tooSmall(page)).toEqual([]);
  const mia = page.getByRole('button', { name: 'Mia is a bot: Warden' });
  await press(mia);
  await expect(bubble(page)).toContainText(/about \d+/);
  await expect(page.getByText('Warden bot')).toHaveCount(0);
  await page.getByRole('combobox', { name: 'Who plays seat 2' }).evaluate((el: HTMLSelectElement) => {
    el.value = '';
    el.dispatchEvent(new Event('change', { bubbles: true }));
  });
  await expect(mia).toHaveCount(0);
  await expect(bubble(page)).toHaveCount(0);
});

test('a bot in the seat of someone who left, or may come back', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 568 });
  // One table for all of them, since the server limits how many one visitor opens.
  let change: object = {};
  let again = () => {};
  const NAME = 'Bartholomew-Longname';
  await page.routeWebSocket(/\/api\/rooms\//, (socket) => {
    const server = socket.connectToServer();
    let room = '';
    const send = (text: string) => {
      const message = JSON.parse(text);
      if (message.type === 'RoomState' && message.state.phase === 'in_game')
        Object.assign(message.state.players[1], { name: NAME, connected: false }, change);
      if (message.type === 'GameState') message.state.player_names[1] = NAME;
      socket.send(JSON.stringify(message));
    };
    again = () => send(room);
    socket.onMessage((m) => server.send(m));
    server.onMessage((m) => {
      if (String(m).includes('"type":"RoomState"')) room = String(m);
      send(String(m));
    });
  });
  await page.goto('./online');
  await page.getByRole('combobox', { name: 'Seats' }).selectOption('7');
  await page.getByRole('button', { name: 'Start a table' }).click();
  await page.getByRole('button', { name: 'Fill open seats with bots' }).click();
  await page.getByRole('button', { name: 'Deal the first round' }).click();
  await expect(badges(page)).toHaveCount(6);

  const person = { kind: 'Human' };
  const seat = seats(page).locator('li', { hasText: NAME });
  for (const [next, type, text, note] of [
    [{ player_type: { kind: 'Bot', strategy: 'Greedy' }, forfeited: true }, 'Greedy', `Playing for ${NAME}, who left.`, 'Left'],
    [{ player_type: person, forfeited: false, away: true, stand_in: 'Greedy' }, 'Greedy', `Playing for ${NAME} while they are away.`, 'Away'],
    // An older server does not say which bot it is.
    [{ player_type: person, away: true, stand_in: undefined }, null, `Playing for ${NAME} while they are away.`, 'Away'],
  ] as const) {
    change = next;
    again();
    const name = `A bot is playing for ${NAME}${type ? `: ${type}` : ''}`;
    await press(seats(page).getByRole('button', { name, exact: true }));
    await expect(bubble(page)).toContainText(text);
    await expect(bubble(page).locator('p').first()).toHaveText(type ?? 'Bot');
    await expect.poll(() => misplaced(page)).toEqual([]);
    await expect(seat).toContainText(note);
    await page.keyboard.press('Escape');
    await expect(bubble(page)).toHaveCount(0);
  }
  // Back again: the badge goes, and an open bubble with it.
  await press(seat.locator('[data-slot=bot]'));
  await expect(bubble(page)).toBeVisible();
  change = { player_type: person, away: false };
  again();
  await expect(bubble(page)).toHaveCount(0);
  await expect(badges(page)).toHaveCount(5);
});

test.describe('replays', () => {
  // The site in front of `share-server`, where accounts are switched on.
  test.use({ baseURL: `http://localhost:${process.env.SHARE_WEB_PORT ?? 5283}/fivecrowns/` });

  test('a replay and its public copy mark bots, and the copy keeps names hidden', async ({ page, hasTouch }) => {
    const game = await (await page.request.post('./api/test/game')).json();
    await signIn(page, 'full', game);
    if (hasTouch) await page.setViewportSize({ width: 320, height: 568 });
    // As if Benedict had left, and a bot had finished the game for him.
    const left = (bundle: { seats: object[] }) => Object.assign(bundle.seats[1], { bot_strategy: 'Greedy', forfeited: true });
    for (const path of ['**/api/replays/*', '**/api/shared/*'])
      await page.route(path, async (route) => {
        const response = await route.fetch();
        const json = await response.json();
        left(json);
        await route.fulfill({ response, json });
      });

    const check = async (name: string) => {
      const label = `A bot is playing for ${name}: Greedy`;
      // At the table and over the open hand.
      await expect(page.getByRole('button', { name: label })).toHaveCount(2);
      await expect(page.getByRole('button', { name: /is a bot: Greedy$/ })).toHaveCount(2);
      if (hasTouch) expect(await tooSmall(page)).toEqual([]);
      await page.getByRole('button', { name: label }).first().scrollIntoViewIfNeeded();
      await press(page.getByRole('button', { name: label }).first());
      await expect(bubble(page)).toContainText(`Playing for ${name}, who left.`);
      await expect.poll(() => misplaced(page)).toEqual([]);
      await page.keyboard.press('Escape');
      await page.getByRole('button', { name: 'End', exact: true }).click();
      await page.getByText('Scores so far').click();
      await expect(page.getByRole('button', { name: label })).toHaveCount(2);
    };
    await page.goto(`./replay/${game.id}`);
    await check('Benedict');

    await page.getByRole('button', { name: 'Share replay' }).click();
    await page.getByRole('button', { name: 'Make a link' }).click();
    const url = await page.getByRole('textbox', { name: 'Link to this game' }).inputValue();
    await page.goto(url);
    await check('Player 2');
    expect(await page.content()).not.toContain('Benedict');
  });
});
