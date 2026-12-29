import type { Suit } from '@/types';
import { at, C, E, L, P, part, R } from './draw';
import { rowsOf, spots } from './layout';
import { ground, sym, town, type Theme } from './town';

/** One kind of light for each suit, each in a box of 84 by 104 around 0,0. */
const light: Record<Suit, (t: Theme) => string> = {
  spades: (t) =>
    // a street lamp
    C(0, -22, 40, '#3D4470') +
    R(-3.5, -6, 7, 56, t.a) +
    R(-13, 44, 26, 7, t.a) +
    R(-9, -8, 18, 6, t.a) +
    P('M-17-8L-24-40H24L17-8Z', t.w) +
    P('M-29-39L0-58L29-39Z', t.a) +
    sym('spades', 0, -24, 27, t.c),
  hearts: (t) =>
    // a paper lantern
    L('M0-60V-34', t.c, 3.5) +
    E(0, 0, 38, 33, t.w) +
    P('M0-33A38 33 0 0 1 0 33A20 33 0 0 0 0-33Z', '#F7C46C') +
    R(-15, -38, 30, 9, t.c, 3) +
    R(-13, 29, 26, 8, t.c, 3) +
    L('M0 38V52M-7 38V47M7 38V47', t.w, 3.5) +
    sym('hearts', 0, 1, 40, '#B01E3C'),
  diamonds: (t) =>
    // a boat with a lit sail
    P('M0-54L36 16H-36Z', t.w) +
    P('M0-54L36 16H0Z', '#F3B93E') +
    L('M0-54V28', t.c, 4) +
    sym('diamonds', 0, -8, 40, t.c) +
    P('M-42 22H42L28 44H-28Z', t.c) +
    P('M-39 27H39L36 32H-36Z', '#fff'),
  clubs: (t) =>
    // a tent
    L('M0-38V-56', t.c, 4) +
    P('M2-56L22-49L2-42Z', '#fff') +
    P('M-14-38H14L42 42H-42Z', t.w) +
    P('M2-38H14L42 42H20Z', '#F0BF57') +
    P('M-20-42H20L24-32H-24Z', t.c) +
    sym('clubs', 0, 8, 44, t.c) +
    R(-46, 40, 92, 6, t.c, 3),
  stars: (t) =>
    // a balloon
    P('M-13 24L-7 38M13 24L7 38', t.c) +
    L('M-15 20L-7 38M15 20L7 38', t.c, 2.5) +
    P('M0-52A36 36 0 0 1 36-16C36 6 16 20 11 26H-11C-16 20-36 6-36-16A36 36 0 0 1 0-52Z', t.e) +
    P('M0-52A19 36 0 0 1 19-16C19 6 9 20 6 26H-6C-9 20-19 6-19-16A19 36 0 0 1 0-52Z', '#C2501A') +
    sym('stars', 0, -14, 46, '#fff') +
    R(-9, 37, 18, 13, t.c, 3),
};
const MOVE = { spades: 'glow', hearts: 'wag', diamonds: 'nod', clubs: 'pop', stars: 'rise' } as const;

/** Evening lights: street lamps, lanterns, boats, tents and balloons, one for each pip. */
function number(s: Suit, r: number, t: Theme) {
  const rows = rowsOf(s, r);
  const places = spots(rows, { max: 1.2, bottom: s === 'stars' ? 332 : 340, w: 90, h: s === 'hearts' ? 120 : 108 });
  const base = (row: number) => places.find((p) => p.row === row)!;
  const behind = rows
    .map((_, row) => {
      const { y, k } = base(row);
      if (s === 'spades') return R(74, y + 47 * k, 176, 5, t.b);
      if (s === 'hearts') return L(`M66 ${y - 60 * k}Q159 ${y - 52 * k} 252 ${y - 60 * k}`, t.c, 3.5);
      if (s === 'diamonds')
        return P(`M60 ${y + 34 * k}q12-9 24 0t24 0t24 0t24 0t24 0t24 0t24 0t24 0v${22 * k}H60Z`, '#4F97D6');
      if (s === 'clubs') return P(`M58 ${y + 60 * k}Q150 ${y + 12 * k} 262 ${y + 60 * k}Z`, '#378557');
      return '';
    })
    .join('');
  const things = places
    .map(({ x, y, k, i }) =>
      part(`light ${i + 1}`, MOVE[s], x, s === 'hearts' ? y - 60 * k : y, i * 50, at(x, y, k, light[s](t))),
    )
    .join('');
  return (s === 'stars' ? ground(t, 344) : '') + behind + things;
}

export const deck = town({ number, back: ['#1D1840', '#2F2862'] });
