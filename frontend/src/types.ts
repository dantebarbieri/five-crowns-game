/** Card text from the engine: rank and suit letter ("7H", "10*"), or "Joker". */
export type CardCode = string;

export type Suit = 'stars' | 'hearts' | 'clubs' | 'spades' | 'diamonds';

export interface Face {
  rank: number;
  suit: Suit;
}

export type MeldKind =
  | { type: 'book'; rank: number }
  | { type: 'run'; suit: Suit; start: number };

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

/** One player's view of a game, as `GameView` in the engine. */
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
  results: PlayerResult[] | null;
  closed_by_lap_limit: boolean;
  winners: number[];
}
