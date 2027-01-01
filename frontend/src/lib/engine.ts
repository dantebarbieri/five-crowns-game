import init, * as wasm from '../../pkg/five_crowns_wasm';
import type {
  BestTurn,
  CardCode,
  Evaluation,
  GameRow,
  GameView,
  Layout,
  PlayerAction,
  ReplayFrame,
  ReplayInfo,
  Review,
  RuleSet,
  SaveInfo,
  Seat,
  SimulationConfig,
  SimulationSummary,
} from '@/types';

/** Load the engine. Everything else here needs this to have finished. */
export async function loadEngine(bytes?: BufferSource): Promise<void> {
  await init(bytes && { module_or_path: bytes });
}

export function errorText(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

export const engineRev = () => wasm.engine_rev();

let sets: RuleSet[] | null = null;
export function ruleSets(): RuleSet[] {
  sets ??= JSON.parse(wasm.rule_sets()) as RuleSet[];
  return sets;
}

export function ruleSet(id: string): RuleSet {
  return ruleSets().find((r) => r.id === id) ?? ruleSets()[0];
}

export const cardPoints = (card: CardCode, wildRank: number) => wasm.card_points(card, wildRank);

export const bestLayout = (cards: CardCode[], wildRank: number): Layout =>
  JSON.parse(wasm.best_layout(JSON.stringify(cards), wildRank));

export const bestTurn = (cards: CardCode[], wildRank: number): BestTurn | null =>
  JSON.parse(wasm.best_turn(JSON.stringify(cards), wildRank));

export const evaluateGroups = (loose: CardCode[], groups: CardCode[][], wildRank: number): Evaluation =>
  JSON.parse(wasm.evaluate_groups(JSON.stringify(loose), JSON.stringify(groups), wildRank));

export const inspectSave = (text: string): SaveInfo => JSON.parse(wasm.inspect_save(text));

export const reviewGame = (text: string, seat: number): Review => JSON.parse(wasm.review(text, seat));

/** A game on this device, with hidden cards kept inside WASM until asked for. */
export class LocalGame {
  readonly seats: Seat[];

  private constructor(private inner: wasm.LocalGame) {
    this.seats = (JSON.parse(inner.save()) as { seats: Seat[] }).seats;
  }

  static create(rules: string, seats: Seat[], seed = randomSeed()): LocalGame {
    return new LocalGame(new wasm.LocalGame(JSON.stringify({ rules, seats, seed })));
  }

  static load(text: string): LocalGame {
    return new LocalGame(wasm.LocalGame.load(text));
  }

  save(): string {
    return this.inner.save();
  }

  view(viewer: number | null): GameView {
    return JSON.parse(this.inner.view(viewer ?? undefined));
  }

  act(action: PlayerAction): void {
    this.inner.act(JSON.stringify(action));
  }

  /** Play a bot's move if one is due. */
  botAct(): boolean {
    return this.inner.bot_act();
  }
}

export class Replay {
  readonly info: ReplayInfo;
  private inner: wasm.Replay;

  constructor(text: string) {
    this.inner = new wasm.Replay(text);
    this.info = JSON.parse(this.inner.info());
  }

  frame(index: number, viewer: number | null): ReplayFrame {
    return JSON.parse(this.inner.frame(index, viewer ?? undefined));
  }
}

/** Statistics over the shares of a batch, however it was split. */
export const mergedSummary = (tallies: string[]): SimulationSummary => JSON.parse(wasm.merged_summary(tallies));

export class Batch {
  private inner: wasm.SimulationBatch;

  /** Every `step`th game of the batch, from game `first`. */
  constructor(config: SimulationConfig, first = 0, step = 1) {
    this.inner = new wasm.SimulationBatch(JSON.stringify(config), first, step);
  }

  get finished(): boolean {
    return this.inner.finished();
  }

  /** Play the next game. */
  run(): GameRow {
    return JSON.parse(this.inner.run());
  }

  /** Exact sums so far, for `mergedSummary`. */
  tally(): string {
    return this.inner.tally();
  }

  /** One game of the batch as a save. */
  game(index: number): string {
    return this.inner.game(index);
  }

  free(): void {
    this.inner.free();
  }
}

/** Seeds stay below 2^53 so JavaScript can hold them exactly. */
export function randomSeed(): number {
  const [high, low] = crypto.getRandomValues(new Uint32Array(2));
  return (high & 0x1fffff) * 2 ** 32 + low;
}
