import { readFileSync } from 'node:fs';
import path from 'node:path';
import { afterEach, beforeAll, beforeEach, expect, test, vi } from 'vitest';
import type { AccountsClient } from '@danteb/accounts-client';
import { loadEngine, LocalGame, reviewGame } from '@/lib/engine';
import { recordReview } from '@/lib/review';
import { enqueue, flush, isWaiting, remember, settle, submissionFor, unclaimed, waiting } from '@/lib/local-history';
import { newGameId } from '@/lib/saves';

beforeAll(() => loadEngine(readFileSync(path.resolve(import.meta.dirname, '../../pkg/five_crowns_wasm_bg.wasm'))));
beforeEach(() => localStorage.clear());
afterEach(() => void vi.unstubAllGlobals());

const ROBIN = { id: 'robin', kind: 'full' };
const ANNA = { id: 'anna', kind: 'full' };
const GUEST = { id: 'guest', kind: 'guest' };

/** Bots play a whole game, then seat 0 is relabeled as a person. */
function finished(): string {
  const seats = ['Ann', 'Mia'].map((name) => ({ name, strategy: 'Greedy' }));
  const game = LocalGame.create('standard', seats, 7);
  while (game.view(null).phase !== 'game_over') {
    if (!game.botAct()) game.act({ type: 'continue_to_next_round' });
  }
  const save = JSON.parse(game.save());
  save.seats[0].strategy = null;
  return JSON.stringify(save);
}

test('only a finished game with one person is worth sending', () => {
  const id = newGameId();
  const text = finished();
  const sent = submissionFor(id, text, 0, 60_000)!;
  expect(sent.client_game_id).toBe(id);
  expect(sent.human_seat).toBe(0);
  expect(sent.record.actions).toEqual(JSON.parse(text).actions);
  const running = LocalGame.create('standard', [
    { name: 'Ann', strategy: null },
    { name: 'Mia', strategy: 'Greedy' },
  ]);
  expect(submissionFor(id, running.save(), 0, 1)).toBeNull();
});

test('a private history receipt sends only the owner’s calibrated summary and tolerates failure', async () => {
  const text = finished();
  const review = reviewGame(text, 0);
  expect(review.estimate).toBeTruthy();
  const ref = newGameId();
  const api = vi.fn().mockRejectedValue(new Error('unavailable'));
  const client = { getState: () => ({ account: ROBIN }), api } as unknown as AccountsClient;
  await recordReview(client, ANNA.id, ref, 0, review);
  await recordReview(client, ROBIN.id, ref, 0, { ...review, estimate: null });
  expect(api).not.toHaveBeenCalled();
  vi.stubGlobal('fetch', vi.fn().mockResolvedValue(Response.json({ local_ref: ref })));
  enqueue(submissionFor(newGameId(), text, 0, 60_000)!, ROBIN);
  await flush(ROBIN.id, async () => 'token', true, client);
  expect(waiting()).toEqual([]);
  expect(api).toHaveBeenCalledExactlyOnceWith(`/v1/me/reviews/fivecrowns/${ref}`, {
    method: 'PUT',
    body: JSON.stringify({ seat: 0, version: 'fc-1', decisions: review.moves.length, ...review.estimate }),
  });
});

test('a game waits until the server takes it', async () => {
  const submission = submissionFor(newGameId(), finished(), 0, 60_000)!;
  enqueue(submission, ROBIN);
  enqueue(submission, ROBIN);
  expect(waiting()).toHaveLength(1);
  const fetch = vi.fn().mockResolvedValue(new Response('', { status: 503 }));
  vi.stubGlobal('fetch', fetch);
  await flush(ROBIN.id, async () => 'token');
  expect(waiting()[0].tries).toBe(1);
  await flush(ROBIN.id, async () => 'token');
  expect(fetch).toHaveBeenCalledTimes(1);

  vi.spyOn(Date, 'now').mockReturnValue(Date.now() + 60_000);
  fetch.mockResolvedValue(new Response('{}'));
  await flush(ROBIN.id, async () => 'token');
  expect(waiting()).toHaveLength(0);
});

test('a game finished before any account was known is only sent once someone claims it', async () => {
  const fetch = vi.fn().mockImplementation(async () => new Response('{}'));
  vi.stubGlobal('fetch', fetch);
  const text = finished();
  const game = () => submissionFor(newGameId(), text, 0, 60_000)!;

  enqueue(game(), null);
  await flush(ROBIN.id, async () => 'token');
  remember(ROBIN);
  await flush(ROBIN.id, async () => 'token', true);
  expect(fetch).not.toHaveBeenCalled();
  expect(unclaimed()).toBe(1);
  settle(ROBIN.id);
  await flush(ROBIN.id, async () => 'token');
  expect(fetch).toHaveBeenCalledTimes(1);
  expect(waiting()).toHaveLength(0);

  // Robin plays offline later, then someone else signs in here: it stays Robin's.
  enqueue(game(), null);
  expect(unclaimed()).toBe(0);
  remember(ANNA);
  settle(ANNA.id);
  await flush(ANNA.id, async () => 'token');
  expect(waiting().map((w) => w.owner)).toEqual([ROBIN.id]);
});

test('guests have no history, but leave the games that wait for an account', async () => {
  const submission = submissionFor(newGameId(), finished(), 0, 60_000)!;
  enqueue(submission, GUEST);
  expect(waiting()).toHaveLength(0);
  enqueue(submission, null);
  remember(GUEST);
  expect(unclaimed()).toBe(1);
  expect(isWaiting(submission.client_game_id)).toBe(false);
  settle(null);
  expect(waiting()).toHaveLength(0);
});

test('someone who signed out is not who plays here anymore', () => {
  remember(ROBIN);
  remember(null);
  enqueue(submissionFor(newGameId(), finished(), 0, 60_000)!, null);
  expect(unclaimed()).toBe(1);
});

test('a token is asked for the account the game belongs to', async () => {
  vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response('{}')));
  enqueue(submissionFor(newGameId(), finished(), 0, 60_000)!, ROBIN);
  const getToken = vi.fn().mockResolvedValue('token');
  await flush(ROBIN.id, getToken);
  expect(getToken).toHaveBeenCalledWith(false, ROBIN.id);
});

test('connecting again sends at once what was put off', async () => {
  const fetch = vi.fn().mockImplementation(async () => new Response('{}'));
  vi.stubGlobal('fetch', fetch);
  enqueue(submissionFor(newGameId(), finished(), 0, 60_000)!, ROBIN);

  // The connection comes back while a try without one is still under way.
  let fail = (_: null) => {};
  const failing = flush(ROBIN.id, () => new Promise<null>((resolve) => (fail = resolve)));
  await flush(ROBIN.id, async () => 'token', true);
  expect(fetch).not.toHaveBeenCalled();
  fail(null);
  await failing;
  expect(fetch).toHaveBeenCalledTimes(1);
  expect(waiting()).toHaveLength(0);
});
