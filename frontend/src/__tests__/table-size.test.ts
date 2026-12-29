import { describe, expect, it } from 'vitest';
import { tableSize } from '@/lib/table-size';
import type { GameView } from '@/types';

function view(players: number, options: Partial<GameView> = {}): GameView {
  return {
    viewer: 0,
    player_names: Array.from({ length: players }, (_, i) => `P${i}`),
    pile_owners: [null],
    hand_sizes: Array(players).fill(8),
    laid: [],
    ...options,
  } as GameView;
}

describe('tableSize', () => {
  it('grows with the window on a desktop', () => {
    const small = tableSize(view(4), 960, 600);
    const large = tableSize(view(4), 1400, 850);
    for (const part of ['pile', 'seat', 'hand', 'meld'] as const) expect(large[part]).toBeGreaterThan(small[part]);
  });

  it('gives the space of the missing hand to the table when watching', () => {
    expect(tableSize(view(4, { viewer: null }), 1400, 850).pile).toBeGreaterThan(tableSize(view(4), 1400, 850).pile);
  });

  it('keeps every seat in one row', () => {
    for (const players of [2, 3, 4, 5, 6, 7]) {
      for (const width of [320, 390, 768, 1024, 1440]) {
        const size = tableSize(
          view(players, { pile_owners: Array.from({ length: players }, (_, i) => i) }),
          width,
          800,
        );
        const needed = (players - 1) * size.seat + (players - 2) * (size.packed ? 4 : 14);
        // Seats never get smaller than can be read; past that the row scrolls.
        if (size.seat > 34) expect(needed).toBeLessThanOrEqual(width);
      }
    }
  });

  it('shrinks to make room for hands that are laid down', () => {
    const laid = [{}, {}, {}] as GameView['laid'];
    expect(tableSize(view(4, { laid }), 1400, 850).pile).toBeLessThan(tableSize(view(4), 1400, 850).pile);
  });
});
