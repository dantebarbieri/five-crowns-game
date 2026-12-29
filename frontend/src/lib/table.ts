import { cardName } from '@/lib/cards';
import type { CardCode, DrawSource, GameView } from '@/types';

/** The other players in turn order, starting after the viewer. */
export function seatOrder(view: GameView): number[] {
  const players = view.player_names.length;
  if (view.viewer === null) return Array.from({ length: players }, (_, i) => i);
  const me = view.viewer;
  return Array.from({ length: players - 1 }, (_, i) => (me + i + 1) % players);
}

export function isShared(view: GameView): boolean {
  return view.pile_owners[0] === null;
}

export function isPlaying(view: GameView): boolean {
  return view.phase === 'draw' || view.phase === 'discard';
}

export function possessive(name: string): string {
  return name.endsWith('s') ? `${name}'` : `${name}'s`;
}

/** The pile a player drew from, in words: "Leo's pile", "your pile". */
export function pileName(view: GameView, pile: number, player: number): string {
  const owner = view.pile_owners[pile];
  if (owner === null) return 'the discard pile';
  if (owner === view.viewer) return owner === player ? 'your own pile' : 'your pile';
  if (owner === player) return 'their own pile';
  return `${possessive(view.player_names[owner])} pile`;
}

export function playerName(view: GameView, player: number): string {
  return player === view.viewer ? 'You' : view.player_names[player];
}

export interface TableEvent {
  key: string;
  player: number;
  source: DrawSource;
  /** Null when it came from the deck and only its new owner saw it. */
  drawn: CardCode | null;
  /** Null while the player is still choosing. */
  discard: CardCode | null;
}

/** Every turn of the round so far, oldest first, including one in progress. */
export function roundEvents(view: GameView): TableEvent[] {
  const events: TableEvent[] = view.turns.map((turn, i) => ({ key: `${view.round}-${i}`, ...turn }));
  if (view.phase === 'discard' && view.drawn) {
    events.push({
      key: `${view.round}-${events.length}`,
      player: view.current_player,
      source: view.drawn.source,
      drawn: view.drawn.source.from === 'pile' ? view.drawn.card : null,
      discard: null,
    });
  }
  return events;
}

/** Turns by the other players since the viewer last played, newest first. */
export function eventsSinceMyTurn(view: GameView): TableEvent[] {
  const events = roundEvents(view);
  const mine = events.findLastIndex((e) => e.player === view.viewer);
  // While the viewer is playing, what matters is what came before this turn.
  const playing = mine >= 0 && events[mine].discard === null;
  const start = playing ? events.slice(0, mine).findLastIndex((e) => e.player === view.viewer) : mine;
  return events.slice(start + 1, playing ? mine : undefined).reverse();
}

export function describeEvent(view: GameView, event: TableEvent): string {
  const name = playerName(view, event.player);
  const draw =
    event.source.from === 'deck'
      ? `${name} drew from the deck`
      : `${name} took the ${cardName(event.drawn!, view.wild_rank)} from ${pileName(view, event.source.pile, event.player)}`;
  return event.discard === null ? draw : `${draw} and discarded the ${cardName(event.discard, view.wild_rank)}`;
}
