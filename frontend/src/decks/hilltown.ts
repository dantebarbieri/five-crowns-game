import type { Suit } from '@/types';
import { at, C, L, P, part, R, rot, times } from './draw';
import { rowsOf, spots } from './layout';
import { dome, roof, sym, T, town, tri, wall, type Theme } from './town';

/** Houses 72 wide and at most 100 high, standing on y = 0. Each has a dark wall for one sign at `y`. */
const kinds: Record<string, (t: Theme) => [picture: string, y: number]> = {
  gable: (t) => [wall(0, -56, 64, 56, t) + R(14, -88, 12, 26, t.b) + roof(0, -54, 78, 42, t.c), -28],
  spire: (t) => [wall(0, -58, 46, 58, t) + roof(0, -56, 60, 50, t.c) + L('M0-106V-112', t.w, 4), -29],
  castle: (t) => [
    wall(0, -72, 60, 72, t) + R(-36, -76, 72, 9, t.c) + times(4, (i) => R(-36 + i * 20, -88, 12, 13, t.c)),
    -34,
  ],
  chapel: (t) => [
    wall(-10, -52, 48, 52, t) + roof(-10, -50, 58, 26, t.c) + wall(24, -72, 20, 72, t) + tri(24, -71, 28, 34, t.c),
    -26,
  ],
  dome: (t) => [
    wall(0, -54, 62, 54, t) +
      dome(0, -52, 50, t === T.hearts ? '#EE7482' : t.e) +
      R(-36, -58, 72, 9, t.c) +
      C(0, -104, 4, t.w),
    -25,
  ],
  shop: (t) => [
    wall(0, -66, 68, 66, t) +
      R(-39, -74, 78, 11, t.c) +
      times(6, (i) => P(`M${-36 + i * 12}-63h12v9a6 6 0 0 1-12 0Z`, i % 2 ? '#fff' : t.e)),
    -25,
  ],
  hall: (t) => [wall(0, -54, 72, 54, t) + P('M-42-52L-26-82H26L42-52Z', t.c) + R(-22, -94, 11, 16, t.e), -27],
  glass: (t) => [
    P('M-34 0V-46Q-34-84 0-90Q34-84 34-46V0Z', t.w) +
      L('M-34 0V-46Q-34-84 0-90Q34-84 34-46V0M-34-52H34M-12-52Q-12-76 0-90Q12-76 12-52', t.c, 4),
    -26,
  ],
  skyscraper: (t) => [
    wall(0, -62, 58, 62, t) +
      wall(0, -84, 38, 24, t) +
      R(-32, -66, 64, 7, t.e) +
      R(-22, -88, 44, 6, t.e) +
      tri(0, -87, 14, 20, t.e),
    -30,
  ],
  mill: (t) => [
    P('M-30 0L-20-62H20L30 0Z', t.a) +
      P('M0-62H20L30 0H0Z', t.b) +
      P('M-24-60Q0-86 24-60Z', t.c) +
      times(4, (i) => rot(i * 90 + 45, 0, -68, R(-1.5, -104, 3, 36, t.c) + R(1, -103, 11, 28, '#fff'))) +
      C(0, -68, 5, t.w),
    -26,
  ],
  tree: (t) => [
    R(-7, -30, 14, 30, '#8E5B36') +
      C(-22, -52, 24, '#0F5735') +
      C(22, -52, 24, '#0F5735') +
      C(0, -72, 26, '#0F5735') +
      wall(0, -58, 44, 34, t) +
      roof(0, -57, 56, 24, t.c),
    -41,
  ],
  lighthouse: (t) => [
    P('M-28 0L-18-66H18L28 0Z', t.a) +
      P('M-21-50H21L23-36H-23Z', t.e) +
      R(-22, -70, 44, 6, t.c) +
      R(-12, -86, 24, 17, '#fff') +
      P('M-18-85Q0-106 18-85Z', t.c),
    -19,
  ],
  pagoda: (t) => [
    wall(0, -46, 56, 46, t) +
      wall(0, -78, 34, 30, t) +
      P('M-42-42Q-24-46-20-60H20Q24-46 42-42Z', t.c) +
      P('M-30-74Q-14-78-8-94H8Q14-78 30-74Z', t.e),
    -21,
  ],
};
const STREET: Record<Suit, string[]> = {
  spades: ['spire', 'castle', 'chapel', 'gable'],
  hearts: ['dome', 'shop', 'gable', 'chapel'],
  diamonds: ['skyscraper', 'glass', 'spire', 'hall'],
  clubs: ['mill', 'hall', 'tree', 'gable'],
  stars: ['pagoda', 'lighthouse', 'dome', 'hall'],
};
const LAND: Record<Suit, [string, string]> = {
  spades: ['#343A62', '#414977'],
  hearts: ['#8F1F40', '#A02B4C'],
  diamonds: ['#3E86C9', '#5499D8'],
  clubs: ['#2F8259', '#3B9166'],
  stars: ['#E9A53B', '#F2B74B'],
};

/** A hill town: one house for each pip, no two neighbors alike, each with its sign lit. */
function number(s: Suit, r: number, t: Theme) {
  const rows = rowsOf(s, r);
  const places = spots(rows, { top: 24, bottom: 344, left: 72, right: 246, w: 80, h: 116, max: 1.15 });
  return rows
    .map((_, row) => {
      const here = places.filter((p) => p.row === row);
      const { y, k } = here[0];
      const floor = y + 54 * k;
      const hill = P(`M0 ${floor + 6}Q60 ${floor - 10} 125 ${floor - 6}T250 ${floor - 2}V350H0Z`, LAND[s][row % 2]);
      return (
        hill +
        here
          .map(({ x, i, c }) => {
            const [picture, sign] = kinds[STREET[s][(c + row * 2 + r) % 4]](t);
            return part(
              `house ${i + 1}`,
              'rise',
              x,
              floor,
              i * 50,
              at(x, floor, k, picture + R(-16, sign - 17, 32, 34, t.c, 5) + sym(s, 0, sign, 27, t.w)),
            );
          })
          .join('')
      );
    })
    .join('');
}

export const deck = town({ number, back: ['#4A1733', '#6B2A4C'] });
