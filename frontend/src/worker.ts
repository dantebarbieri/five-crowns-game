import { Batch, errorText, loadEngine, ruleSet } from '@/lib/engine';
import type { GameRow, SimulationConfig, SimulationSummary } from '@/types';

export type WorkerRequest =
  | { type: 'start'; runs: SimulationConfig[] }
  | { type: 'pause' | 'resume' | 'stop' }
  | { type: 'game'; run: number; index: number }
  | { type: 'speed'; rules: string; players: number };

export interface SpeedRow {
  bot: string;
  games_per_second: number;
  /** Microseconds for a whole turn, including the engine's own work. */
  turn_us: number;
}

export type WorkerResponse =
  | { type: 'progress'; summaries: SimulationSummary[]; rows: GameRow[][]; elapsed: number; finished: boolean }
  | { type: 'game'; text: string }
  | { type: 'speed'; rows: SpeedRow[]; finished: boolean }
  | { type: 'error'; message: string };

const post = (message: WorkerResponse) => self.postMessage(message);
const ready = loadEngine();

/** Compute this long before looking at messages, so pause and stop feel instant. */
const SLICE_MS = 40;
const REPORT_MS = 150;

let batches: Batch[] = [];
let totals: number[] = [];
let pending: GameRow[][] = [];
let elapsed = 0;
let reported = 0;
let state: 'idle' | 'running' | 'paused' = 'idle';
let ticket = 0;

function report(finished: boolean) {
  reported = performance.now();
  post({ type: 'progress', summaries: batches.map((b) => b.summary()), rows: pending, elapsed, finished });
  pending = batches.map(() => []);
}

function tick(mine: number) {
  if (mine !== ticket || state !== 'running') return;
  try {
    const start = performance.now();
    while (performance.now() - start < SLICE_MS) {
      const open = batches.map((b, i) => i).filter((i) => batches[i].done < totals[i]);
      if (open.length === 0) break;
      // Rule sets under comparison advance together.
      for (const i of open) pending[i].push(...batches[i].run(1));
    }
    elapsed += performance.now() - start;
    const finished = batches.every((b, i) => b.done >= totals[i]);
    if (finished || performance.now() - reported > REPORT_MS) report(finished);
    if (finished) state = 'idle';
    else setTimeout(() => tick(mine), 0);
  } catch (error) {
    state = 'idle';
    post({ type: 'error', message: errorText(error) });
  }
}

function measure(rules: string, players: number) {
  const rows: SpeedRow[] = [];
  const bots = ruleSet(rules).strategies.map((s) => s.name);
  const next = () => {
    const bot = bots[rows.length];
    const batch = new Batch({ rules, strategies: Array(players).fill(bot), num_games: 1_000_000, base_seed: 1 });
    batch.run(2);
    const start = performance.now();
    let games = 0;
    let turns = 0;
    while (performance.now() - start < 400) {
      turns += batch.run(1)[0].turns;
      games += 1;
    }
    const ms = performance.now() - start;
    batch.free();
    rows.push({ bot, games_per_second: (games / ms) * 1000, turn_us: (ms * 1000) / turns });
    const finished = rows.length === bots.length;
    post({ type: 'speed', rows, finished });
    if (!finished) setTimeout(next, 0);
  };
  next();
}

self.onmessage = async ({ data }: MessageEvent<WorkerRequest>) => {
  try {
    await ready;
    switch (data.type) {
      case 'start':
        batches.forEach((b) => b.free());
        batches = data.runs.map((config) => new Batch(config));
        totals = data.runs.map((config) => config.num_games);
        pending = batches.map(() => []);
        elapsed = 0;
        reported = performance.now();
        state = 'running';
        ticket += 1;
        tick(ticket);
        break;
      case 'pause':
        if (state === 'running') {
          state = 'paused';
          report(false);
        }
        break;
      case 'resume':
        if (state === 'paused') {
          state = 'running';
          ticket += 1;
          tick(ticket);
        }
        break;
      case 'stop':
        if (state !== 'idle') {
          state = 'idle';
          report(true);
        }
        break;
      case 'game':
        post({ type: 'game', text: batches[data.run].game(data.index) });
        break;
      case 'speed':
        measure(data.rules, data.players);
        break;
    }
  } catch (error) {
    state = 'idle';
    post({ type: 'error', message: errorText(error) });
  }
};
