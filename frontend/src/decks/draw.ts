import type { Suit } from '@/types';

/** The order the art was drawn in, which is not the order hands are sorted in. */
export const SUITS: Suit[] = ['spades', 'hearts', 'diamonds', 'clubs', 'stars'];
export type Rank = number | 'J' | 'Q' | 'K';

/** Card faces are SVG text in a box of 250 by 350. */
export const W = 250;
export const H = 350;

export interface CardColors {
  paper: string;
  ink: string;
}

/** A deck whose pictures are written as SVG text. */
export interface DrawnDeck {
  face: (suit: Suit, rank: Rank, wild: boolean) => string;
  /** For cards too small for a picture: a large corner and one large suit. */
  small: (suit: Suit, rank: Rank, wild: boolean) => string;
  joker: () => string;
  smallJoker: () => string;
  back: () => string;
  /** The suit alone, in `currentColor`, in a box of 112 by 112 around 0,0. */
  mark: (suit: Suit) => string;
  colors: Record<Suit, CardColors>;
  /** Wild cards change their paper in some decks. */
  wildColors: (suit: Suit) => CardColors;
}

const n = (v: number) => +v.toFixed(1);
export const C = (x: number, y: number, r: number, f: string) =>
  `<circle cx="${n(x)}" cy="${n(y)}" r="${n(r)}" fill="${f}"/>`;
export const E = (x: number, y: number, rx: number, ry: number, f: string, turn?: number) =>
  `<ellipse cx="${n(x)}" cy="${n(y)}" rx="${n(rx)}" ry="${n(ry)}" fill="${f}"${turn ? ` transform="rotate(${turn} ${n(x)} ${n(y)})"` : ''}/>`;
export const R = (x: number, y: number, w: number, h: number, f: string, rx?: number) =>
  `<rect x="${n(x)}" y="${n(y)}" width="${n(w)}" height="${n(h)}" fill="${f}"${rx ? ` rx="${rx}"` : ''}/>`;
export const P = (d: string, f: string, extra = '') => `<path d="${d}" fill="${f}"${extra && ' ' + extra}/>`;
/** A stroked line with round ends. */
export const L = (d: string, s: string, w: number, extra = '') =>
  `<path d="${d}" fill="none" stroke="${s}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round"${extra && ' ' + extra}/>`;
/** A ring. */
export const O = (x: number, y: number, r: number, s: string, w: number, f = 'none') =>
  `<circle cx="${n(x)}" cy="${n(y)}" r="${n(r)}" fill="${f}" stroke="${s}" stroke-width="${w}"/>`;
export const G = (attrs: string, ...kids: string[]) => `<g ${attrs}>${kids.join('')}</g>`;
export const at = (x: number, y: number, s: number, ...kids: string[]) =>
  G(`transform="translate(${n(x)} ${n(y)})${s === 1 ? '' : ` scale(${s})`}"`, ...kids);
export const rot = (a: number, x: number, y: number, ...kids: string[]) =>
  G(`transform="rotate(${n(a)} ${n(x)} ${n(y)})"`, ...kids);
/** The drawing and its mirror image around x = cx. */
export const M = (cx: number, ...kids: string[]) =>
  kids.join('') + G(`transform="matrix(-1 0 0 1 ${2 * cx} 0)"`, ...kids);
export const times = (count: number, f: (i: number) => string) =>
  Array.from({ length: count }, (_, i) => f(i)).join('');

/** The gestures in index.css. */
export type Move =
  'wag' | 'nod' | 'breathe' | 'rise' | 'drop' | 'pop' | 'blink' | 'spin' | 'flap' | 'hop' | 'glow' | 'slide';

/**
 * A named part that moves once when its card arrives. x and y are the pivot in card units,
 * and `delay` is in thousandths of the time the picture moves for.
 */
export const part = (name: string, move: Move, x: number, y: number, delay: number, ...kids: string[]) =>
  `<g class="mv mv-${name === 'body' && move === 'nod' ? 'breathe' : move}" style="transform-origin:${n(x)}px ${n(y)}px${delay ? `;--d:${delay / 1000}` : ''}">${kids.join('')}</g>`;

export type Glyphs = Record<string, { w: number; d: string }>;
/**
 * Sets a rank or a word in outlines, so that no font has to load. (x, y) is the top left
 * corner, or the middle of the top with `mid`. Letters wider than `max` are narrowed.
 */
export const lettering =
  (glyphs: Glyphs) =>
  (word: string, x: number, y: number, h: number, fill: string, { max, mid }: { max?: number; mid?: 1 } = {}) => {
    const g = glyphs[word];
    const k = h / 100;
    const kx = max && g.w * k > max ? max / g.w : k;
    const left = mid ? x - (g.w * kx) / 2 : x;
    return `<path d="${g.d}" fill="${fill}" transform="matrix(${kx.toFixed(3)} 0 0 ${k.toFixed(3)} ${n(left)} ${n(y + h)})"/>`;
  };

export function starPath(points: number, outer: number, inner: number, x = 0, y = 0, turn = -90) {
  let d = '';
  for (let i = 0; i < points * 2; i++) {
    const a = ((turn + (i * 180) / points) * Math.PI) / 180;
    const r = i % 2 ? inner : outer;
    d += `${i ? 'L' : 'M'}${n(x + r * Math.cos(a))} ${n(y + r * Math.sin(a))}`;
  }
  return d + 'Z';
}

export const polar = (x: number, y: number, r: number, deg: number): [number, number] => {
  const a = (deg * Math.PI) / 180;
  return [n(x + r * Math.cos(a)), n(y + r * Math.sin(a))];
};

/** Repeats down the left edge, so that a sliver of the card already tells its suit. */
export function edge(suit: Suit, w: number, f: string, { step = 25, h = H } = {}) {
  const k = Math.round(h / step);
  let d = '';
  for (let i = 0; i < k; i++) {
    const y = i * step;
    if (suit === 'spades') d += `M0 ${y}H${w * 0.6}V${y + step}H0Z`;
    if (suit === 'hearts') d += `M0 ${y}A${w} ${step / 2} 0 0 1 0 ${y + step}Z`;
    if (suit === 'diamonds') d += `M0 ${y}L${w} ${y + step / 2}L0 ${y + step}Z`;
    if (suit === 'clubs')
      d += `M${w * 0.15} ${y + step / 2}a${w * 0.42} ${w * 0.42} 0 1 0 ${w * 0.84} 0a${w * 0.42} ${w * 0.42} 0 1 0 ${-w * 0.84} 0Z`;
    if (suit === 'stars') d += `M0 ${y + step * 0.25}H${w}V${y + step * 0.75}H0Z`;
  }
  return P(d, f);
}

/** The joker's own mark: five dots in a ring, so that nobody reads it as a jack or a star. */
export const five = (x: number, y: number, r: number, colors: string[]) =>
  part(
    'mark',
    'spin',
    x,
    y,
    0,
    times(5, (i) => {
      const [u, v] = polar(x, y, r * 0.66, -90 + i * 72);
      return C(u, v, r * 0.34, colors[i]);
    }),
  );

/** Every wild card wears a crown, so that wild never depends on color. `w` is its width. */
export const wildCrown = (x: number, y: number, w: number, f: string) =>
  `<g class="mv-wild" style="transform-origin:${x}px ${y}px">${at(x, y, w / 44, P('M-18 14L-22-9L-10-1L0-15L10-1L22-9L18 14Z', f))}</g>`;

interface CornerSet {
  text: ReturnType<typeof lettering>;
  sym: (suit: Suit, x: number, y: number, size: number, fill: string) => string;
  /** Size of the suit under an ordinary rank. */
  size: number;
}

/**
 * Rank and suit, and a crown on wilds. In a full hand a card shows as little as 73 units
 * across and 147 down, and all of this fits there.
 */
export const corner = (
  { text, sym, size }: CornerSet,
  suit: Suit,
  rank: Rank,
  wild: boolean,
  ink: string,
  x: number,
  top = 16,
) =>
  // The tail of the Q hangs below the line.
  G(
    'class="corner"',
    wild
      ? text(`${rank}`, x, top, rank === 'Q' ? 40 : 44, ink, { max: 47, mid: 1 }) +
          sym(suit, x, top + 67, size * 0.8, ink) +
          wildCrown(x, top + 105, 38, ink)
      : text(`${rank}`, x, top, rank === 'Q' ? 51 : 57, ink, { max: 47, mid: 1 }) + sym(suit, x, top + 88, size, ink),
  );

/**
 * The same for small cards, which show 130 units across in a meld, or 147 down in a hand.
 * The large suit below only decorates.
 */
export const smallCorner = (
  { text, sym, size }: CornerSet,
  suit: Suit,
  rank: Rank,
  wild: boolean,
  ink: string,
  top = 14,
) =>
  G(
    'class="corner"',
    text(`${rank}`, 70, top, rank === 'Q' ? 64 : 71, ink, { max: 96, mid: 1 }),
    sym(suit, 70, top + 103, size * 1.22, ink),
  ) +
  (wild
    ? wildCrown(150, top + 34, 52, ink) + wildCrown(76, 236, 96, ink) + sym(suit, 184, 276, size * 1.9, ink)
    : sym(suit, 166, 246, size * 2.9, ink));

/** "JOKER" up the side below its mark, all of it in the part of a covered card that shows. */
export const jokerCorner = (text: CornerSet['text'], x: number, h: number, ink: string, dots: string[]) =>
  five(x, 27, 19, dots) + rot(-90, x, 99, text('JOKER', x, 99 - h / 2, h, ink, { mid: 1 }));

export const smallJokerCorner = (text: CornerSet['text'], h: number, ink: string, dots: string[]) =>
  five(74, 72, 56, dots) +
  rot(-90, 72, 236, text('JOKER', 72, 236 - h / 2, h, ink, { mid: 1 })) +
  five(180, 236, 62, dots);
