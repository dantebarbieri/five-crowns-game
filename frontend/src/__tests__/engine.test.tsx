import { readFileSync } from 'node:fs';
import { act, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { GameBoard } from '@/components/game/game-board';
import lessons from '@/fixtures/lessons.json';
import { Batch, bestLayout, evaluateGroups, inspectSave, loadEngine, LocalGame, Replay, ruleSet } from '@/lib/engine';
import { allCards, applyLayout, handFromCards, labelGroups, splitHand, updateHand } from '@/lib/hand';
import { deleteGame, listGames, storeGame } from '@/lib/saves';
import { describeEvent, eventsSinceMyTurn, roundEvents, seatOrder } from '@/lib/table';
import { difference } from '@/routes/simulator';

beforeAll(async () => {
  await loadEngine(readFileSync('pkg/five_crowns_wasm_bg.wasm'));
  globalThis.ResizeObserver = class {
    observe() {}
    unobserve() {}
    disconnect() {}
  };
  Object.defineProperty(HTMLElement.prototype, 'clientWidth', { configurable: true, value: 366 });
});

const seats = [
  { name: 'Ann', strategy: null },
  { name: 'Mia', strategy: 'Greedy' },
  { name: 'Ben', strategy: null },
];

test('groups are labeled by the engine', () => {
  const hand = applyLayout(handFromCards(['9H', '9C', '9D', '4S']), bestLayout(['9H', '9C', '9D', '4S'], 7));
  const { groups } = splitHand(hand);
  expect(labelGroups(hand, evaluateGroups([], groups, 7).melds)[0]).toMatchObject({ label: 'Book of 9s', valid: true });
  const broken = updateHand(hand, ['9H', '9C', '4S']);
  const melds = evaluateGroups([], splitHand(broken).groups, 7).melds;
  expect(labelGroups(broken, melds)[0]).toMatchObject({ label: 'Not a meld yet', valid: false });
});

test('an arrangement survives cards coming and going', () => {
  const hand = applyLayout(handFromCards(['9H', '9C', '9D', '4S']), bestLayout(['9H', '9C', '9D', '4S'], 7));
  const drawn = updateHand(hand, ['4S', '9H', '9C', '9D', '9H']);
  expect(drawn[0].cards).toEqual(hand[0].cards);
  expect(drawn[1].cards.map((c) => c.key)).toEqual(['4S#1', '9H#2']);
  expect(allCards(updateHand(drawn, ['9H', '9C', '9D', '9H']))).toHaveLength(4);
});

test('Purist is only listed for Aunt Janet’s Rules', () => {
  const names = (id: string) => ruleSet(id).strategies.map((s) => s.name);
  expect(names('standard')).not.toContain('Purist');
  expect(names('aunt_janet')).toContain('Purist');
});

test('turn order starts after the viewer, and deck draws stay private', () => {
  const game = LocalGame.load(JSON.stringify(lessons.aunt_janet));
  game.act({ type: 'draw_from_deck' });
  game.act({ type: 'discard', card: game.view(0).hand![0] });
  game.botAct();
  const view = game.view(0);
  expect(seatOrder(view)).toEqual([1, 2, 3]);
  expect(seatOrder(game.view(2))).toEqual([3, 0, 1]);
  const [draw] = eventsSinceMyTurn(view);
  expect(draw).toMatchObject({ player: 1, discard: null });
  if (draw.source.from === 'deck') {
    expect(draw.drawn).toBeNull();
    expect(describeEvent(view, draw)).toBe('Mia drew from the deck');
  }
  expect(roundEvents(view)).toHaveLength(2);
});

test('a pick-up names the card and whose pile it left', () => {
  const view = LocalGame.load(JSON.stringify(lessons.aunt_janet)).view(0);
  const event = { key: 'x', player: 3, source: { from: 'pile' as const, pile: 1 }, drawn: '9H', discard: '4C' };
  expect(describeEvent(view, event)).toBe("Zoe took the 9 of hearts from Mia's pile and discarded the 4 of clubs");
  expect(describeEvent(view, { ...event, source: { from: 'pile', pile: 0 }, discard: null })).toBe(
    'Zoe took the 9 of hearts from your pile',
  );
});

test('hot seat keeps every hand off the page until someone claims it', async () => {
  const user = userEvent.setup();
  const game = LocalGame.create('aunt_janet', seats, 11);
  const { container } = render(<GameBoard game={game} settings={{ speed: 'instant', hints: true }} />);
  await waitFor(() => expect(screen.getByRole('heading', { name: /^Pass the device to/ })).toBeInTheDocument());
  expect(container.querySelectorAll('.hand-card')).toHaveLength(0);
  await user.click(screen.getByRole('button', { name: /Show my cards/ }));
  expect(container.querySelectorAll('.hand-card')).toHaveLength(3);
  await act(async () => {});
});

test('saves are stored, listed and deleted', () => {
  const game = LocalGame.create('standard', seats, 4);
  expect(storeGame('a', game.save())).toBe(true);
  expect(listGames()[0]).toMatchObject({ id: 'a', info: { finished: false, current: true, round: 0 } });
  expect(JSON.parse(game.save()).notice).toMatch(/reveals every hidden card/);
  deleteGame('a');
  expect(listGames()).toEqual([]);
});

test('an old save is recognized', () => {
  const save = { ...JSON.parse(LocalGame.create('standard', seats, 4).save()), engine_rev: 0 };
  expect(inspectSave(JSON.stringify(save))).toMatchObject({ current: false, problem: null });
  expect(() => inspectSave('{}')).toThrow();
});

test('one player’s replay leaves out the other hands', () => {
  const batch = new Batch({ rules: 'standard', strategies: ['Greedy', 'Booker'], num_games: 1, base_seed: 2 });
  batch.run(1);
  const replay = new Replay(batch.game(0));
  expect(replay.frame(5, null).analysis).toHaveLength(2);
  const own = replay.frame(5, 1);
  expect(own.analysis.map((a) => a.player)).toEqual([1]);
  expect(own.view.hand).toEqual(own.analysis[0].hand);
});

test('lessons still fit this engine', () => {
  for (const lesson of Object.values(lessons)) {
    expect(inspectSave(JSON.stringify(lesson))).toMatchObject({ current: true, problem: null });
  }
});

test('the difference of two batches combines their margins', () => {
  expect(difference({ mean: 10, margin: 3 }, { mean: 8, margin: 4 })).toEqual({ mean: -2, margin: 5 });
});
