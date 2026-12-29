import { readFileSync } from 'node:fs';
import path from 'node:path';
import { afterEach, beforeAll, beforeEach, expect, test, vi } from 'vitest';
import { loadEngine, LocalGame } from '@/lib/engine';
import { enqueue, flush, submissionFor, waiting } from '@/lib/local-history';
import { newGameId } from '@/lib/saves';

beforeAll(() => loadEngine(readFileSync(path.resolve(import.meta.dirname, '../../pkg/five_crowns_wasm_bg.wasm'))));
beforeEach(() => localStorage.clear());
afterEach(() => void vi.unstubAllGlobals());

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

test('a game waits until the server takes it', async () => {
  const submission = submissionFor(newGameId(), finished(), 0, 60_000)!;
  enqueue(submission);
  enqueue(submission);
  expect(waiting()).toHaveLength(1);
  const fetch = vi.fn().mockResolvedValue(new Response('', { status: 503 }));
  vi.stubGlobal('fetch', fetch);
  await flush(async () => 'token');
  expect(waiting()[0].tries).toBe(1);
  await flush(async () => 'token');
  expect(fetch).toHaveBeenCalledTimes(1);

  vi.spyOn(Date, 'now').mockReturnValue(Date.now() + 60_000);
  fetch.mockResolvedValue(new Response('{}'));
  await flush(async () => 'token');
  expect(waiting()).toHaveLength(0);
});
