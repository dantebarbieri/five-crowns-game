/**
 * Score sheets for games played with real cards. People type each round's scores; nothing
 * here judges a hand, so these games have no replay.
 */

export const ROUNDS = 11;
// Public sheets discard text. Store ranks as 3 through 13, and Joker as 14.
export const rankLabels = ['3','4','5','6','7','8','9','10','J','Q','K','Joker'];
const WILDS = ['3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K'];
const KEY = 'five-crowns.scorecards';
const LIMIT = 50;

export interface ManualPlayer {
  seatId: string;
  name: string;
}

export interface ManualRound {
  cards?: Record<string, number[]>;
  /** A seat is missing until its score is entered. */
  scores: Record<string, number>;
  /** Seats marked as having gone out, which score 0. */
  wentOut?: string[];
}

export interface Standing {
  seatId: string;
  name: string;
  total: number;
  /** 1 for the lowest total; tied players share a place. */
  place: number;
}

export interface ManualResult {
  standings: Standing[];
  winners: string[];
}

export interface ManualGame {
  version: 1;
  kind: 'manual';
  game: 'five-crowns';
  id: string;
  startedAt: string;
  finishedAt: string | null;
  players: ManualPlayer[];
  /** Index into players of who dealt the first round. */
  firstDealer: number;
  /** Always eleven entries. */
  rounds: ManualRound[];
  result: ManualResult | null;
  /** About the whole game. Sheets from before this was asked have none. */
  details?: { rules?: string };
  /** Set once the sheet is saved to an account. Older sheets have none. */
  account?: AccountCopy;
}

/** Where a sheet was saved, and whether the account has its latest scores. */
export interface AccountCopy {
  /** The account it was saved to. */
  accountId: string;
  /** Its id in that account's history. */
  historyId: string;
  /** The recorder's own seat, or null if they only kept score. */
  recorderSeat: string | null;
  savedAt: string;
  /** Edited since it was last saved. */
  pending?: boolean;
}

/** The sheet as Accounts stores it, without what only this device needs. */
export function accountSheet(game: ManualGame) {
  const { account, ...sheet } = game;
  return sheet;
}

/** Marks a saved sheet as needing to be saved again. */
export function edited(game: ManualGame): ManualGame {
  return game.account ? { ...game, account: { ...game.account, pending: true } } : game;
}

/** The wild rank of a round, counting from 0. */
export function wildCard(round: number): string {
  return WILDS[round];
}

export function handSize(round: number): number {
  return round + 3;
}

export function dealer(game: ManualGame, round: number): ManualPlayer {
  return game.players[(game.firstDealer + round) % game.players.length];
}

export function newId(): string {
  if (typeof crypto !== 'undefined' && 'randomUUID' in crypto) return crypto.randomUUID();
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    return (c === 'x' ? r : (r & 3) | 8).toString(16);
  });
}

export function createGame(names: string[], firstDealer = 0, now = new Date(), rules?: string): ManualGame {
  const cleaned = names.map((n) => n.trim()).filter(Boolean);
  if (cleaned.length < 2) throw new Error('A game needs at least two players.');
  return {
    version: 1,
    kind: 'manual',
    game: 'five-crowns',
    id: newId(),
    startedAt: now.toISOString(),
    finishedAt: null,
    players: cleaned.map((name, i) => ({ seatId: `s${i + 1}`, name })),
    firstDealer: Math.min(Math.max(0, firstDealer), cleaned.length - 1),
    rounds: Array.from({ length: ROUNDS }, () => ({ scores: {} })),
    result: null,
    ...(rules && { details: { rules } }),
  };
}

/** Accepts whole numbers from 0 up; anything else is not a score. */
export function parseScore(text: string): number | null {
  const t = text.trim();
  if (!/^\d+$/.test(t)) return null;
  const n = Number(t);
  return Number.isSafeInteger(n) ? n : null;
}

export function roundComplete(game: ManualGame, round: number): boolean {
  const scores = game.rounds[round]?.scores ?? {};
  return game.players.every((p) => typeof scores[p.seatId] === 'number');
}

/** The first round still missing a score, or null when all eleven are in. */
export function currentRound(game: ManualGame): number | null {
  for (let r = 0; r < ROUNDS; r++) if (!roundComplete(game, r)) return r;
  return null;
}

export function totals(game: ManualGame, through = ROUNDS - 1): Record<string, number> {
  const sum: Record<string, number> = {};
  for (const p of game.players) {
    sum[p.seatId] = 0;
    for (let r = 0; r <= through && r < ROUNDS; r++) sum[p.seatId] += game.rounds[r].scores[p.seatId] ?? 0;
  }
  return sum;
}

export function standings(game: ManualGame): Standing[] {
  const sum = totals(game);
  const sorted = game.players
    .map((p, i) => ({ ...p, total: sum[p.seatId], i }))
    .sort((a, b) => a.total - b.total || a.i - b.i);
  return sorted.map(({ seatId, name, total }) => ({
    seatId,
    name,
    total,
    place: sorted.findIndex((s) => s.total === total) + 1,
  }));
}

/** Seats with the lowest total so far, or none before any score is in. */
export function leaders(game: ManualGame): string[] {
  const any = game.rounds.some((r) => Object.keys(r.scores).length > 0);
  if (!any) return [];
  return standings(game)
    .filter((s) => s.place === 1)
    .map((s) => s.seatId);
}

/** Sets finishedAt and result when all eleven rounds are in, and clears them when not. */
function settle(game: ManualGame, now: Date): ManualGame {
  if (currentRound(game) !== null) return { ...game, finishedAt: null, result: null };
  const table = standings(game);
  return {
    ...game,
    finishedAt: game.finishedAt ?? now.toISOString(),
    result: { standings: table, winners: table.filter((s) => s.place === 1).map((s) => s.seatId) },
  };
}

function withRound(game: ManualGame, round: number, change: (r: ManualRound) => ManualRound, now: Date) {
  if (round < 0 || round >= ROUNDS) return game;
  const rounds = game.rounds.map((r, i) => (i === round ? change(r) : r));
  return settle({ ...game, rounds }, now);
}

/** Sets one score, or clears it with null. */
export function setScore(
  game: ManualGame,
  round: number,
  seatId: string,
  score: number | null,
  now = new Date(),
  hand?: number[],
): ManualGame {
  if (score !== null && (!Number.isInteger(score) || score < 0)) return game;
  return withRound(
    game,
    round,
    (r) => {
      const scores = { ...r.scores };
      if (score === null) delete scores[seatId];
      else scores[seatId] = score;
      const wentOut = (r.wentOut ?? []).filter((s) => s !== seatId || score === 0);
      const cards = { ...r.cards };
      if (hand) cards[seatId] = hand;
      else delete cards[seatId];
      return {
        ...r,
        scores,
        cards: Object.keys(cards).length ? cards : undefined,
        wentOut: wentOut.length ? wentOut : undefined,
      };
    },
    now,
  );
}

export function markWentOut(game: ManualGame, round: number, seatId: string, now = new Date()): ManualGame {
  return withRound(
    game,
    round,
    (r) => ({
      ...r,
      scores: { ...r.scores, [seatId]: 0 },
      cards: r.cards && Object.fromEntries(Object.entries(r.cards).filter(([id]) => id !== seatId)),
      // Only one player goes out; anyone else who scores 0 just melded everything.
      wentOut: [seatId],
    }),
    now,
  );
}

export function clearRound(game: ManualGame, round: number, now = new Date()): ManualGame {
  return withRound(game, round, () => ({ scores: {} }), now);
}

export function isManualGame(value: unknown): value is ManualGame {
  const g = value as ManualGame;
  return (
    !!g &&
    g.version === 1 &&
    g.kind === 'manual' &&
    g.game === 'five-crowns' &&
    typeof g.id === 'string' &&
    Array.isArray(g.players) &&
    Array.isArray(g.rounds) &&
    g.rounds.length === ROUNDS
  );
}

export function listScorecards(): ManualGame[] {
  try {
    const all = JSON.parse(localStorage.getItem(KEY) ?? '[]') as unknown[];
    return all.filter(isManualGame).sort((a, b) => b.startedAt.localeCompare(a.startedAt));
  } catch {
    return [];
  }
}

export function getScorecard(id: string): ManualGame | undefined {
  return listScorecards().find((g) => g.id === id);
}

/** Returns false if the browser refused to store it. */
export function saveScorecard(game: ManualGame): boolean {
  const others = listScorecards().filter((g) => g.id !== game.id);
  try {
    localStorage.setItem(KEY, JSON.stringify([game, ...others].slice(0, LIMIT)));
    return true;
  } catch {
    return false;
  }
}

export function deleteScorecard(id: string): void {
  const rest = listScorecards().filter((g) => g.id !== id);
  try {
    localStorage.setItem(KEY, JSON.stringify(rest));
  } catch {
    // Nothing to do; the sheet stays.
  }
}
