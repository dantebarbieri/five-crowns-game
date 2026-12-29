/**
 * Finished games against bots, sent to the signed-in account's history. They
 * wait in this browser until the server has taken them.
 */
import { inspectSave } from '@/lib/engine';
import type { GameSeed, PlayerAction, Seat } from '@/types';

const KEY = 'five-crowns.history-queue';
const MAX_WAITING = 50;
const BASE_MS = 30_000;
const MAX_MS = 60 * 60_000;

export interface Submission {
  schema: 1;
  client_game_id: string;
  rules_rev: number;
  engine_build: string;
  started_at: string;
  ended_at: string;
  human_seat: number;
  record: { rules: string; seed: GameSeed; seats: Seat[]; actions: PlayerAction[] };
}

interface Waiting {
  submission: Submission;
  tries: number;
  next: number;
}

/** What to send for a finished game, or null for one that has no place in a history. */
export function submissionFor(id: string, save: string, started: number, ended: number): Submission | null {
  const { finished, seats, engine_rev } = inspectSave(save);
  const people = seats.flatMap((s, i) => (s.strategy === null ? [i] : []));
  if (!finished || people.length !== 1 || !/^[0-9a-f-]{36}$/.test(id)) return null;
  const { rules, seed, actions } = JSON.parse(save) as Submission['record'];
  return {
    schema: 1,
    client_game_id: id,
    rules_rev: engine_rev,
    engine_build: `web-${engine_rev}`,
    started_at: new Date(started).toISOString(),
    ended_at: new Date(ended).toISOString(),
    human_seat: people[0],
    record: { rules, seed, seats, actions },
  };
}

export function waiting(): Waiting[] {
  try {
    return JSON.parse(localStorage.getItem(KEY) ?? '[]') as Waiting[];
  } catch {
    return [];
  }
}

function store(list: Waiting[]) {
  try {
    localStorage.setItem(KEY, JSON.stringify(list.slice(-MAX_WAITING)));
  } catch {
    // Storage is full: the game itself matters more than its history entry.
  }
}

export function enqueue(submission: Submission): void {
  const list = waiting();
  if (list.some((w) => w.submission.client_game_id === submission.client_game_id)) return;
  store([...list, { submission, tries: 0, next: 0 }]);
}

/** Whether the server is done with a submission, whatever it decided. */
async function deliver(submission: Submission, getToken: (force?: boolean) => Promise<string | null>) {
  for (const force of [false, true]) {
    const token = await getToken(force);
    if (!token) return false;
    const res = await fetch('/api/history/local', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify(submission),
    });
    if (res.status === 401) continue;
    return res.ok || res.status === 409 || res.status === 422;
  }
  return false;
}

let running = false;

/** Send everything that is due, one at a time. */
export async function flush(getToken: (force?: boolean) => Promise<string | null>): Promise<void> {
  if (running) return;
  running = true;
  try {
    for (const { submission } of waiting().filter((w) => w.next <= Date.now())) {
      const id = submission.client_game_id;
      const done = await deliver(submission, getToken).catch(() => false);
      store(
        waiting().flatMap((w) => {
          if (w.submission.client_game_id !== id) return [w];
          if (done) return [];
          return [{ ...w, tries: w.tries + 1, next: Date.now() + Math.min(BASE_MS * 2 ** w.tries, MAX_MS) }];
        }),
      );
    }
  } finally {
    running = false;
  }
}
