import { beforeEach, expect, test } from 'vitest';
import {
  clearRound,
  createGame,
  currentRound,
  dealer,
  getScorecard,
  handSize,
  leaders,
  listScorecards,
  markWentOut,
  parseScore,
  saveScorecard,
  setScore,
  standings,
  totals,
  wildCard,
  type ManualGame,
} from '@/lib/scorecard';

beforeEach(() => localStorage.removeItem('five-crowns.scorecards'));

function fill(game: ManualGame, perRound: number[][]): ManualGame {
  perRound.forEach((row, r) =>
    row.forEach((score, i) => {
      game = setScore(game, r, game.players[i].seatId, score);
    }),
  );
  return game;
}

test('eleven rounds from 3s wild to kings wild', () => {
  expect(Array.from({ length: 11 }, (_, r) => wildCard(r))).toEqual([
    '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K',
  ]);
  expect(handSize(0)).toBe(3);
  expect(handSize(10)).toBe(13);
});

test('a new game is versioned and needs two players', () => {
  const game = createGame(['Ann', ' ', 'Bo'], 1);
  expect(game).toMatchObject({ version: 1, kind: 'manual', game: 'five-crowns', finishedAt: null, result: null });
  expect(game.players.map((p) => p.name)).toEqual(['Ann', 'Bo']);
  expect(game.rounds).toHaveLength(11);
  expect(() => createGame(['Ann'])).toThrow();
});

test('the deal moves left each round', () => {
  const game = createGame(['Ann', 'Bo', 'Cy'], 2);
  expect([0, 1, 2, 3].map((r) => dealer(game, r).name)).toEqual(['Cy', 'Ann', 'Bo', 'Cy']);
});

test('scores are whole numbers from zero up', () => {
  expect(parseScore(' 12 ')).toBe(12);
  expect(parseScore('0')).toBe(0);
  expect(parseScore('-3')).toBeNull();
  expect(parseScore('1.5')).toBeNull();
  expect(parseScore('')).toBeNull();
  const game = createGame(['Ann', 'Bo']);
  expect(setScore(game, 0, 's1', -1)).toBe(game);
});

test('totals, leaders and the current round', () => {
  let game = createGame(['Ann', 'Bo', 'Cy']);
  expect(leaders(game)).toEqual([]);
  game = fill(game, [[0, 10, 5]]);
  expect(currentRound(game)).toBe(1);
  game = setScore(game, 1, 's1', 20);
  expect(currentRound(game)).toBe(1);
  expect(totals(game)).toEqual({ s1: 20, s2: 10, s3: 5 });
  expect(leaders(game)).toEqual(['s3']);
});

test('going out scores 0 and a later score clears the mark', () => {
  let game = markWentOut(createGame(['Ann', 'Bo']), 0, 's2');
  expect(game.rounds[0]).toEqual({ scores: { s2: 0 }, wentOut: ['s2'] });
  game = setScore(game, 0, 's2', 4);
  expect(game.rounds[0].wentOut).toBeUndefined();
});

test('the game ends after eleven rounds, ties share a place, and corrections reopen it', () => {
  const rows = Array.from({ length: 11 }, () => [1, 1, 2]);
  let game = fill(createGame(['Ann', 'Bo', 'Cy']), rows);
  expect(currentRound(game)).toBeNull();
  expect(game.finishedAt).not.toBeNull();
  expect(game.result?.winners).toEqual(['s1', 's2']);
  expect(standings(game).map((s) => s.place)).toEqual([1, 1, 3]);

  const finished = game.finishedAt;
  game = setScore(game, 4, 's1', 3);
  expect(game.finishedAt).toBe(finished);
  expect(game.result?.winners).toEqual(['s2']);

  game = clearRound(game, 10);
  expect(game.finishedAt).toBeNull();
  expect(game.result).toBeNull();
  expect(currentRound(game)).toBe(10);
});

test('sheets survive a reload', () => {
  const game = setScore(createGame(['Ann', 'Bo']), 0, 's1', 7);
  expect(saveScorecard(game)).toBe(true);
  expect(getScorecard(game.id)).toEqual(game);
  localStorage.setItem('five-crowns.scorecards', JSON.stringify([...listScorecards(), { kind: 'other' }]));
  expect(listScorecards()).toHaveLength(1);
});

test('only one player is marked as going out in a round', () => {
  let game = markWentOut(createGame(['Ann', 'Bo']), 0, 's1');
  game = markWentOut(game, 0, 's2');
  expect(game.rounds[0]).toEqual({ scores: { s1: 0, s2: 0 }, wentOut: ['s2'] });
});
