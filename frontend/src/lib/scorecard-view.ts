import type { HistoryDetail } from '@danteb/accounts-client';
import type { GameView } from '@/types';

/** A finished table game as Accounts keeps it. */
export type SavedSheet = NonNullable<HistoryDetail['manual']>;

/** What the score sheet of a game shows, from a sheet filled in by hand. */
export function sheetView({ players, rounds }: SavedSheet): Pick<
  GameView,
  'player_names' | 'totals' | 'round_points' | 'round_went_out'
> {
  const round_points = rounds.map((round) => {
    const scores = (round.scores ?? {}) as Record<string, number | null>;
    return players.map((p) => scores[p.seatId] ?? 0);
  });
  return {
    player_names: players.map((p) => p.name),
    round_points,
    totals: players.map((_, i) => round_points.reduce((sum, points) => sum + points[i], 0)),
    round_went_out: rounds.map((round) => {
      const seat = Array.isArray(round.wentOut) ? round.wentOut[0] : undefined;
      const at = players.findIndex((p) => p.seatId === seat);
      return at < 0 ? null : at;
    }),
  };
}

/** The rule set it was played with, or null if the sheet does not say. */
export function sheetRules(details: SavedSheet['details']): string | null {
  return typeof details?.rules === 'string' ? details.rules : null;
}
