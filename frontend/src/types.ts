/** Card text from the engine: rank and suit letter ("7H", "10*"), or "Joker". */
export type CardCode = string;

export type Suit = 'stars' | 'hearts' | 'clubs' | 'spades' | 'diamonds';

export interface Face {
  rank: number;
  suit: Suit;
}

export type MeldKind = { type: 'book'; rank: number } | { type: 'run'; suit: Suit; start: number };

export interface Meld {
  kind: MeldKind;
  cards: CardCode[];
}

export interface Layout {
  melds: Meld[];
  leftover: CardCode[];
  points: number;
}

export type DrawSource = { from: 'deck' } | { from: 'pile'; pile: number };

export interface PublicTurn {
  player: number;
  source: DrawSource;
  drawn: CardCode | null;
  discard: CardCode;
  discard_pile: number;
}

export interface LaidHand {
  player: number;
  melds: Meld[];
  leftover_count: number;
}

export interface PlayerResult {
  melds: Meld[];
  leftover: CardCode[];
  points: number;
}

/** How a player has sorted and grouped their hand. */
export interface Arrangement {
  groups: CardCode[][];
  loose: CardCode[];
}

/** One player's view of a game, as `GameView` in the engine. */
/** A last turn that drew from a discard pile, had it drawn from the deck. */
export interface WhatIf {
  player: number;
  took: CardCode;
  points: number;
  /** The best hand with the deck's card. Null if the deck was empty. */
  instead: (PlayerResult & { card: CardCode; discard: CardCode }) | null;
}

export interface GameView {
  rules: string;
  viewer: number | null;
  player_names: string[];
  phase: 'draw' | 'discard' | 'round_over' | 'game_over';
  current_player: number;
  round: number;
  num_rounds: number;
  wild_rank: number;
  dealer: number;
  hand: CardCode[] | null;
  hand_sizes: number[];
  deck_remaining: number;
  piles: CardCode[][];
  pile_owners: (number | null)[];
  drawable_piles: number[];
  can_draw_from_deck: boolean;
  drawn: { source: DrawSource; card: CardCode | null } | null;
  can_go_out: boolean | null;
  known_cards: CardCode[][];
  laid: LaidHand[];
  turns: PublicTurn[];
  went_out: number | null;
  final_turn: boolean;
  totals: number[];
  round_points: number[][];
  /** Who went out in each finished round. Missing from a server older than this page. */
  round_went_out?: (number | null)[];
  results: PlayerResult[] | null;
  /** Left out when there are none, and by a server older than this page. */
  what_ifs?: WhatIf[];
  closed_by_lap_limit: boolean;
  winners: number[];
}

/** A number, or 64 hex characters for online games. */
export type GameSeed = number | string;

export interface Seat {
  name: string;
  /** The bot playing this seat, or null for a person. */
  strategy: string | null;
}

export type PlayerAction =
  | { type: 'draw_from_deck' }
  | { type: 'draw_from_pile'; pile: number }
  | { type: 'discard'; card: CardCode }
  | { type: 'go_out'; discard: CardCode; melds: CardCode[][] }
  | { type: 'lay_down'; discard: CardCode; melds: CardCode[][] }
  | { type: 'continue_to_next_round' };

export interface StrategyInfo {
  name: string;
  summary: string;
  complexity: 'trivial' | 'low' | 'medium' | 'high';
  drawing: string;
  discarding: string;
  strengths: string[];
  weaknesses: string[];
  /** Under this rule set. Null for a bot that wins too rarely to rate. */
  rating: number | null;
}

export interface RuleSet {
  id: string;
  name: string;
  min_players: number;
  max_players: number;
  /** The bots that play these rules. */
  strategies: StrategyInfo[];
}

export interface Evaluation {
  melds: (Meld | null)[];
  leftover: CardCode[];
  points: number;
}

export interface BestTurn {
  discard: CardCode;
  layout: Layout;
}

export interface SaveInfo {
  rules: string;
  seats: Seat[];
  engine_rev: number;
  current: boolean;
  actions: number;
  problem: string | null;
  round: number;
  finished: boolean;
  totals: number[];
}

export interface ReplayInfo {
  finished: boolean;
  rules: string;
  seats: Seat[];
  actions: number;
  rounds: number[];
}

export interface Review {
  draws: number;
  luck: number;
  estimate: { rating: number; lower: number; upper: number } | null;
  moves: {
    grade: 'Brilliant' | 'Great' | 'Best' | 'Close' | 'Inaccuracy' | 'Mistake' | 'Blunder' | 'Missed exit';
    index: number;
    round: number;
    kind: 'draw' | 'next' | 'finish' | 'score' | 'pass' | 'now';
    played: string;
    alternative: string;
    cost: number;
    other_cost: number;
  }[];
}

export interface HandAnalysis {
  player: number;
  hand: CardCode[];
  discard: CardCode | null;
  layout: Layout;
  chosen: { discard: CardCode; points: number } | null;
}

export interface ReplayFrame {
  view: GameView;
  analysis: HandAnalysis[];
}

export interface SimulationConfig {
  rules: string;
  strategies: string[];
  num_games: number;
  base_seed: number;
}

/** A mean and its 95% margin of error. */
export interface Estimate {
  mean: number;
  margin: number;
}

export interface SimulationSummary {
  num_games: number;
  seats: {
    win_rate: Estimate;
    score: Estimate;
    min_score: number;
    max_score: number;
    went_out: Estimate;
    pile_draw_share: number;
    other_pile_draw_share: number;
  }[];
  turns_per_game: Estimate;
  laps_until_out: Estimate;
  points_per_round: Estimate;
  reshuffles: number;
  rounds_closed_by_lap_limit: number;
}

export interface GameRow {
  index: number;
  scores: number[];
  winners: number[];
  turns: number;
}
