// Every state worth looking at, shared by shots.mjs and sweep.mjs.
import { readFileSync } from 'node:fs';
import { signIn } from '../e2e/accounts-stub.ts';
import { best_turn, LocalGame } from '../pkg/five_crowns_wasm.js';
import { BOTS, hand, openDeck, openSave, positionInRound, takeTurn, YOU } from '../e2e/helpers.ts';

export const WEB = `http://localhost:${process.env.WEB_PORT ?? 5183}/fivecrowns/`;

const janet = positionInRound('aunt_janet', [YOU, ...BOTS], 11, 7);
const janetFour = positionInRound('aunt_janet', [YOU, ...BOTS.slice(0, 3)], 6, 5);
const janetLast = positionInRound('aunt_janet', [YOU, ...BOTS], 11, 0, 4);
const standard = positionInRound('standard', [YOU, ...BOTS.slice(0, 3)], 8, 5);
const lessons = JSON.parse(readFileSync(new URL('../src/fixtures/lessons.json', import.meta.url), 'utf8'));
const people = ['Ann', 'Ben'].map((name) => ({ name, strategy: null }));

const draw = async (page) => {
  await page.getByRole('button', { name: /^Deck/ }).click();
  await page.waitForTimeout(1200);
};
/** Another person in the same browser. */
const guest = async (page, code, how = 'Take a seat', name = 'Ben') => {
  const context = await page.context().browser().newContext({ baseURL: WEB });
  const other = await context.newPage();
  await other.addInitScript(() => localStorage.setItem('five-crowns.settings', '{"speed":"instant"}'));
  await other.goto(`./rooms/${code}`);
  await other.getByLabel('Your name').fill(name);
  await other.getByRole('button', { name: how }).click();
  await other.getByRole('button', { name: how }).waitFor({ state: 'detached' });
  return other;
};
const guest0 = async (page) => (await page.context().browser().newContext({ baseURL: WEB })).newPage();
const table = async (page, { rules = 'Standard', seats = 4 } = {}) => {
  await page.goto('./online');
  await page.getByLabel('Your name').fill('Ann');
  await page.getByText(rules, { exact: true }).first().click();
  await page.getByRole('combobox', { name: 'Seats' }).selectOption(String(seats));
  await page.getByRole('button', { name: 'Start a table' }).click();
  await page.waitForURL(/rooms/);
  return page.url().split('/').at(-1);
};
const dealt = async (page) => {
  await page.getByRole('button', { name: 'Fill open seats with bots' }).click();
  await page.getByRole('button', { name: 'Deal the first round' }).click();
  await hand(page).first().waitFor();
};
/** With `from`, the first person draws there and not from the deck. */
const playUntil = async (pages, goal, from) => {
  while (!(await goal.isVisible())) {
    for (const p of pages) {
      const ready = p.getByRole('button', { name: /^Ready for round/ });
      if (await goal.isVisible()) return;
      if (await ready.isVisible()) {
        await ready.click();
        await ready.waitFor({ state: 'hidden' });
      } else if (await openDeck(p).count()) {
        await takeTurn(p, p === pages[0] ? from : undefined);
        await p.waitForTimeout(60);
      }
    }
    await pages[0].waitForTimeout(20);
  }
};
const LONG = [
  'Guest-8f3a21bc',
  'Bartholomew-Longname',
  'Alexandria_Whitmore1',
  'Guest-00c4d7e9',
  'Maximilian-The-Third',
  'WWWWWWWWWWWWWWWWWWWW',
  'Guest-77aa10ff',
];
/** Bots that lose badly, for scores of three digits. */
const crowd = (n) =>
  Array.from({ length: n }, (_, i) => ({ name: LONG[i], strategy: i ? ['Dumper', 'Greedy', 'Random'][i % 3] : null }));
const cache = {};
const position = (key, ...args) => (cache[key] ??= positionInRound(...args));
const sheet = (scene, name) => async (page) => {
  await SCENES[scene](page);
  await page.getByRole('button', { name, exact: true }).click();
  await page.getByRole('dialog').waitFor();
};
/** Ann and Ben, one hand each to lay down, who will both have taken a discard last. */
const bothTook = () => {
  for (let round = 11; ; round -= 1) {
    const save = JSON.parse(positionInRound('standard', [people[0], { ...people[1], strategy: 'Actuary' }], round, 0, 0));
    save.seats = [LONG[1], LONG[5]].map((name) => ({ name, strategy: null }));
    const game = LocalGame.load(JSON.stringify(save));
    game.act('{"type":"draw_from_pile","pile":0}');
    const { discard, layout } = JSON.parse(best_turn(JSON.stringify(JSON.parse(game.view(0)).hand), round + 2));
    game.act(JSON.stringify({ type: 'lay_down', discard, melds: layout.melds.map((m) => m.cards) }));
    if (JSON.parse(game.view(0)).what_ifs?.length === 2) return game.save();
  }
};
const suggest = (page) => page.getByRole('button', { name: 'Suggest melds' }).click();
/** Connections pass through here, so a scene can cut them. */
const cuttable = async (page) => {
  const live = [];
  let cut = false;
  await page.routeWebSocket(/\/ws$/, (ws) => {
    if (cut) return ws.close();
    ws.connectToServer();
    live.push(ws);
  });
  return () => {
    cut = true;
    live.forEach((ws) => ws.close());
  };
};
export const SCENES = {
  'long-setup': async (page) => {
    await page.goto('./play');
    await page.getByText("Aunt Janet's Rules", { exact: true }).click();
    for (let i = 0; i < 3; i += 1) await page.getByRole('button', { name: 'Add a player' }).click();
    for (let i = 1; i <= 7; i += 1) {
      await page.getByLabel(`Name of player ${i}`).fill(LONG[i - 1].slice(0, 16));
      if (i > 1) await page.getByLabel(`Who plays seat ${i}`).selectOption('Purist');
    }
  },
  'saved-games': async (page) => {
    await openSave(page, position('l1', 'standard', crowd(7), 1));
    await page.goto('./play');
    await page.getByRole('button', { name: 'Delete' }).first().click();
  },
  'bad-save': async (page) => {
    await page.goto('./play');
    await page
      .getByLabel('Save file')
      .setInputFiles({ name: 'x.json', mimeType: 'application/json', buffer: Buffer.from('nonsense') });
    await page.getByRole('alert').waitFor();
  },
  'two-first': async (page) => openSave(page, position('two1', 'standard', crowd(2), 1)),
  'two-last-discard': async (page) => {
    await openSave(page, position('two11', 'standard', crowd(2), 11, 6));
    await draw(page);
  },
  'two-last-arranged': async (page) => {
    await SCENES['two-last-discard'](page);
    await suggest(page);
  },
  'two-janet': async (page) => {
    await openSave(page, position('twoj', 'aunt_janet', crowd(2), 11, 5));
    await draw(page);
    await suggest(page);
  },
  'seven-first': async (page) => openSave(page, position('s1', 'standard', crowd(7), 1)),
  'seven-last': async (page) => {
    await openSave(page, position('s11', 'standard', crowd(7), 11, 8));
    await draw(page);
  },
  'seven-janet-first': async (page) => openSave(page, position('sj1', 'aunt_janet', crowd(7), 1)),
  'seven-janet-last': async (page) => {
    await openSave(page, position('sj11', 'aunt_janet', crowd(7), 11, 8));
    await draw(page);
    await suggest(page);
  },
  'four-draw': async (page) => openSave(page, position('f8', 'standard', crowd(4), 8, 5)),
  'final-many-melds': async (page) => {
    await openSave(
      page,
      position(
        'fin',
        'standard',
        [YOU, ...BOTS].map((s, i) => ({ name: LONG[i], strategy: s.strategy === 'Purist' ? 'Greedy' : s.strategy })),
        11,
        0,
        5,
      ),
    );
    await draw(page);
    await suggest(page);
  },
  'melds-sheet': async (page) => {
    await SCENES['final-many-melds'](page);
    const open = page.getByRole('button', { name: /^Melds on the table/ });
    if (await open.isVisible()) await open.click();
  },
  'score-sheet': sheet('seven-last', 'Scores'),
  'turns-sheet': sheet('seven-janet-last', 'Turns this round'),
  'options-sheet': sheet('two-first', 'Options'),
  'long-over': async (page) => {
    await SCENES['final-many-melds'](page);
    await page.getByRole('button', { name: 'Lay down' }).click();
    const best = page.getByRole('button', { name: 'Use these melds' });
    await page.waitForTimeout(300);
    if (await best.isVisible()) await best.click();
    await page.getByRole('button', { name: 'Play again' }).waitFor({ timeout: 20_000 });
  },
  'queue-in-game': async (page) => {
    const service = await signIn(page);
    service.state = { state: 'reserved', request_id: 'r' };
    await openSave(page, position('two11', 'standard', crowd(2), 11, 6));
    await draw(page);
    await page.getByRole('button', { name: 'Accept' }).waitFor({ timeout: 40_000 });
  },
  'queue-looking': async (page) => {
    const service = await signIn(page, 'guest');
    service.state = { state: 'queued', request_id: 'r' };
    await page.goto('./online');
    await page.getByText('Looking for players').waitFor({ timeout: 40_000 });
  },
  'lobby-crowded': async (page) => {
    const code = await table(page, { rules: "Aunt Janet's Rules", seats: 7 });
    await guest(page, code, 'Take a seat', LONG[1]);
    await guest(page, code, 'Take a seat', LONG[5]);
    await guest(page, code, 'Just watch', LONG[2]);
    await page.getByLabel('Who plays seat 4').selectOption('Purist');
    await page.getByText(LONG[5]).waitFor();
  },
  'online-reconnecting': async (page) => {
    const cut = await cuttable(page);
    await guest(page, await table(page, { seats: 7 }), 'Take a seat', LONG[5]);
    await dealt(page);
    cut();
    await page.getByText(/You are offline/).waitFor();
  },
  'online-no-room': async (page) => page.goto('./rooms/NOPE12'),

  online: async (page) => page.goto('./online'),
  'online-account': async (page) => {
    const service = await signIn(page);
    service.state = { state: 'reserved', request_id: 'r' };
    await page.goto('./online');
    await page.getByRole('button', { name: 'Accept' }).waitFor({ timeout: 40_000 });
  },
  'online-guest-rated': async (page) => {
    await signIn(page, 'guest');
    await page.goto('./online');
    await page.getByText('Rated', { exact: true }).click();
    await page.getByText(/Rated games need/).scrollIntoViewIfNeeded();
  },
  'online-lobby': async (page) => {
    await guest(page, await table(page, { rules: "Aunt Janet's Rules" }));
    await page.getByLabel('Who plays seat 3').selectOption('Warden');
    await page.getByText('Ben').waitFor();
  },
  'online-lobby-guest': async (page) => {
    const code = await table(await guest0(page));
    await page.goto(`./rooms/${code}`);
    await page.getByLabel('Your name').fill('Ben');
    await page.getByRole('button', { name: 'Take a seat' }).click();
    await page.getByText('(you)').waitFor();
  },
  'online-join': async (page) => page.goto(`./rooms/${await table(await guest0(page))}`),
  'online-play': async (page) => {
    await guest(page, await table(page, { rules: "Aunt Janet's Rules", seats: 7 }));
    await dealt(page);
    await page.waitForTimeout(3000);
  },
  'online-dropped': async (page) => {
    const other = await guest(page, await table(page, { seats: 2 }));
    await page.getByRole('button', { name: 'Deal the first round' }).click();
    await hand(page).first().waitFor();
    const deck = openDeck(page);
    if (await deck.count()) await takeTurn(page);
    await other.context().close();
    await page.getByText(/lost their connection/).waitFor();
  },
  'online-watch': async (page) => {
    const host = await guest0(page);
    const code = await table(host);
    await dealt(host);
    await page.goto(`./rooms/${code}`);
    await page.getByRole('button', { name: 'Just watch' }).click();
    await page.getByText('You are watching.').waitFor();
  },
  'online-between': async (page) => {
    const other = await guest(page, await table(page, { seats: 2 }));
    await page.getByRole('button', { name: 'Deal the first round' }).click();
    await playUntil([page, other], page.getByRole('button', { name: /^Ready for round 2/ }));
  },
  'online-what-if': async (page) => {
    const other = await guest(page, await table(page, { seats: 2 }));
    await page.getByRole('button', { name: 'Deal the first round' }).click();
    await playUntil([page, other], page.getByRole('button', { name: /^What if/ }), /pile: /);
  },
  'online-over': async (page) => {
    const other = await guest(page, await table(page, { seats: 2 }));
    await page.getByRole('button', { name: 'Deal the first round' }).click();
    await playUntil([page, other], page.getByRole('link', { name: 'Watch the replay' }));
  },
  'online-elsewhere': async (page) => {
    const code = await table(page);
    await page.getByText('(you)').waitFor();
    const second = await page.context().newPage();
    await second.goto(`./rooms/${code}`);
    await page.getByText(/open somewhere else/).waitFor();
  },
  home: async (page) => page.goto('./'),
  setup: async (page) => page.goto('./play'),
  'janet7-draw': async (page) => openSave(page, janet),
  'janet7-melds': async (page) => {
    await openSave(page, janet);
    await draw(page);
    await page.getByRole('button', { name: 'Suggest melds' }).click();
  },
  'janet7-last': async (page) => {
    await openSave(page, janetLast);
    await draw(page);
    await page.getByRole('button', { name: 'Suggest melds' }).click();
  },
  'janet7-last-loose': async (page) => {
    await openSave(page, janetLast);
    await draw(page);
  },
  'janet4-discard': async (page) => {
    await openSave(page, janetFour);
    await draw(page);
    await hand(page)
      .nth(2)
      .click({ position: { x: 12, y: 30 } });
  },
  'standard-draw': async (page) => openSave(page, standard),
  'last-turn': async (page) => {
    await openSave(page, JSON.stringify(lessons.last_turn));
    await draw(page);
    await hand(page)
      .last()
      .click({ position: { x: 30, y: 30 } });
  },
  'last-turn-warning': async (page) => {
    await SCENES['last-turn'](page);
    await page.getByRole('button', { name: 'Lay down' }).click();
  },
  'round-over': async (page) => {
    await SCENES['last-turn-warning'](page);
    await page.getByRole('button', { name: 'Use these melds' }).click();
    await page.getByRole('button', { name: /^Deal round/ }).waitFor({ timeout: 20_000 });
  },
  'what-if-ask': async (page) => {
    await openSave(page, position('wi', 'standard', crowd(2), 10, 0, 0));
    await takeTurn(page, /pile: /);
    await page.getByRole('button', { name: /^What if/ }).waitFor({ timeout: 20_000 });
  },
  'what-if': async (page) => {
    await SCENES['what-if-ask'](page);
    await page.getByRole('button', { name: /^What if/ }).click();
    await page.waitForTimeout(2000);
  },
  'what-if-two': async (page) => {
    await openSave(page, bothTook());
    await page.getByRole('button', { name: /^What if/ }).click();
    for (let i = 0; i < 2; i += 1) await page.getByRole('button', { name: 'Turn over the card' }).first().click();
    await page.waitForTimeout(2000);
  },
  'go-out': async (page) => {
    await openSave(page, JSON.stringify(lessons.go_out));
    await draw(page);
    await page.getByRole('button', { name: 'Go out' }).click();
  },
  'pictures-moving': async (page) => {
    await page.goto('./gallery');
    const section = page.locator('#pictures');
    await section.scrollIntoViewIfNeeded();
    for (const card of await section.getByRole('button').all()) await card.click();
    await page.evaluate(() => {
      for (const a of document.querySelector('#pictures').getAnimations({ subtree: true })) {
        a.pause();
        a.currentTime = 270;
      }
    });
  },
  'hand-over': async (page) => {
    await openSave(
      page,
      positionInRound('standard', [people[0], BOTS[0]], 2).replace('"Warden"', 'null').replace('Mia', 'Ben'),
    ).catch(() => {});
  },
  rules: async (page) => page.goto('./rules'),
  simulator: async (page) => {
    await page.goto('./simulator');
    await page.getByRole('button', { name: 'Run' }).click();
    await page.waitForFunction(() => document.body.innerText.includes('2,000 of 2,000'), null, { timeout: 60_000 });
  },
  replay: async (page) => {
    await page.goto('./simulator');
    await page.getByLabel(/^Games/).fill('5');
    await page.getByRole('button', { name: 'Run' }).click();
    await page.locator('#games ~ ul button').first().click();
    await page.waitForURL(/replay/);
    await page.getByRole('combobox').nth(1).selectOption('6');
    for (let i = 0; i < 9; i += 1) await page.getByRole('button', { name: 'Step forward' }).click();
  },
  'replay-one': async (page) => {
    await SCENES.replay(page);
    await page.getByLabel('See the game as').selectOption('1');
  },
  gallery: async (page) => page.goto('./gallery'),
  levels: async (page) => {
    await page.goto('./play');
    await page.getByText('What the levels mean').click();
  },
  'setup-purist': async (page) => {
    await page.goto('./play');
    await page.getByText("Aunt Janet's Rules", { exact: true }).click();
    await page.getByRole('combobox', { name: 'Who plays seat 2' }).selectOption('Purist');
  },
  replays: async (page) => page.goto('./replay'),
  'no-page': async (page) => page.goto('./nowhere'),
  'no-game': async (page) => page.goto('./play/nothing-here'),
  'large-text-game': async (page) => {
    await openSave(page, janetFour);
    await enlarge(page);
  },
  'large-text-setup': async (page) => {
    await page.goto('./play');
    await enlarge(page);
  },
};
export const enlarge = (page) => page.evaluate(() => (document.documentElement.style.fontSize = '200%'));
