import type { Suit } from '@/types';
import { SUITS } from './draw';

/** How many in each row from the top, one way for each suit in the order of SUITS. */
const ROWS: Record<number, string[]> = {
  3: ['12', '21', '12', '111', '21'],
  4: ['22', '22', '121', '22', '121'],
  5: ['122', '212', '221', '122', '212'],
  6: ['222', '222', '222', '222', '222'],
  7: ['223', '232', '322', '232', '313'],
  8: ['233', '323', '2222', '332', '323'],
  9: ['333', '333', '333', '333', '333'],
  10: ['3223', '2323', '3232', '2332', '2323'],
};
/** Never more than two across, for things as wide as they are high. */
const NARROW: Record<number, string[]> = {
  ...ROWS,
  7: ['2122', '2212', '1222', '2221', '2122'],
  8: ['2222', '2222', '2222', '2222', '2222'],
  9: ['22122', '22221', '12222', '22122', '21222'],
  10: ['22222', '22222', '22222', '22222', '22222'],
};
export const narrowRowsOf = (s: Suit, r: number) => [...NARROW[r][SUITS.indexOf(s)]].map(Number);
export const rowsOf = (s: Suit, r: number) => [...ROWS[r][SUITS.indexOf(s)]].map(Number);

export interface Spot {
  x: number;
  y: number;
  /** Size, where 1 fits a box of 84 by 104. */
  k: number;
  i: number;
  row: number;
  /** Place in its row. */
  c: number;
}
/** Places to put things, in the part of the card that the corner leaves free. */
export function spots(
  rows: number[],
  { left = 74, right = 244, top = 16, bottom = 340, w = 84, h = 104, max = 1.2 } = {},
) {
  const cw = (right - left) / Math.max(...rows);
  const ch = (bottom - top) / rows.length;
  const k = Math.min(cw / w, ch / h, max);
  let i = 0;
  return rows.flatMap((n, row) =>
    Array.from({ length: n }, (_, c): Spot => ({
      x: (left + right) / 2 + (c - (n - 1) / 2) * cw,
      y: top + ch * (row + 0.5),
      k,
      i: i++,
      row,
      c,
    })),
  );
}
