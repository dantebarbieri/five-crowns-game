import {
  corner,
  smallCorner,
  jokerCorner,
  smallJokerCorner,
  C,
  R,
  P,
  O,
  M,
  at,
  rot,
  part,
  lettering,
  starPath,
  polar,
  times,
  edge,
  W,
  H,
  SUITS,
} from './draw';
import { drawn } from './drawn';
import { glyphs } from './glyphs-flags';
import type { DrawnDeck } from './draw';
import type { Suit } from '@/types';
import { geometric as S } from './geometric';
import { narrowRowsOf, spots } from './layout';

const T = {
  spades: { bg: '#15161B', fg: '#FFFFFF', mid: '#6A7290', acc: '#FF6B3D', ink: '#15161B' },
  hearts: { bg: '#D3231F', fg: '#FFFFFF', mid: '#85091A', acc: '#FFB5BE', ink: '#C81D1A' },
  diamonds: { bg: '#16389F', fg: '#FFFFFF', mid: '#4F83FF', acc: '#9AE4FF', ink: '#16389F' },
  clubs: { bg: '#3DBE85', fg: '#06281D', mid: '#0C6B4A', acc: '#FFFFFF', ink: '#0B6A48' },
  stars: { bg: '#FFCB1F', fg: '#1D1606', mid: '#E8720C', acc: '#FFFFFF', ink: '#8A5600' },
};
interface Theme {
  bg: string;
  fg: string;
  mid: string;
  acc: string;
  wild?: 1;
}
const FIVE = SUITS.map((s) => T[s].bg);
const text = lettering(glyphs);
const sym = (s: Suit, x: number, y: number, size: number, f: string) => at(x, y, size / 100, P(S[s], f));
const X = 146; // every crown stands on this line
const arch = (x: number, y: number, w: number, h: number, f: string) =>
  P(
    `M${x - w / 2} ${y}V${y - h * 0.45}Q${x - w / 2} ${y - h * 0.72} ${x} ${y - h}Q${x + w / 2} ${y - h * 0.72} ${x + w / 2} ${y - h * 0.45}V${y}Z`,
    f,
  );
const half = (x: number, y: number, r: number, f: string) => P(`M${x - r} ${y}A${r} ${r} 0 0 1 ${x + r} ${y}Z`, f);
/** A diamond with a lit side and a dark side. */
const facet = (x: number, y: number, w: number, h: number, a: string, b: string) =>
  P(`M${x} ${y - h}L${x - w} ${y}L${x} ${y + h}L${x + w} ${y}Z`, a) +
  P(`M${x} ${y - h}L${x + w} ${y}L${x} ${y + h}Z`, b);

const crowns: Record<string, (t: Theme) => string> = {
  spadesJ: (t) =>
    // a rail of spears
    times(5, (i) => {
      const x = X - 76 + i * 38,
        h = [0, 34, 0, 34, 0][i] + 116;
      return part(
        `spear ${i + 1}`,
        'rise',
        x,
        300,
        i * 80,
        R(x - 4, 296 - h, 8, h, i % 2 ? t.fg : t.mid) +
          sym('spades', x, 296 - h - 12, 46, i % 2 ? t.fg : i === 2 ? t.acc : t.mid),
      );
    }) +
    R(X - 94, 236, 188, 12, t.fg) +
    R(X - 94, 292, 188, 38, t.fg) +
    times(4, (i) => R(X - 80 + i * 43, 300, 31, 22, i % 2 ? t.acc : t.bg)),
  spadesQ: (t) =>
    // nested bows with a drop
    part('outer bow', 'pop', X, 324, 0, half(X, 324, 86, t.mid)) +
    part('middle bow', 'pop', X, 324, 120, half(X, 324, 68, t.fg)) +
    part('inner bow', 'pop', X, 324, 240, half(X, 324, 50, t.acc) + half(X, 324, 33, t.bg)) +
    sym('spades', X, 307, 30, t.fg) +
    times(5, (i) =>
      part(
        `peak ${i + 1}`,
        'rise',
        X,
        230,
        360 + Math.abs(i - 2) * 90,
        rot(
          -54 + i * 27,
          X,
          324,
          sym('spades', X, 324 - (i === 2 ? 136 : 106), i === 2 ? 84 : 34, i % 2 ? t.fg : i === 2 ? t.fg : t.acc),
        ),
      ),
    ) +
    R(X - 98, 320, 196, 12, t.fg),
  spadesK: (t) =>
    // a cathedral
    part('side arches', 'rise', X, 290, 0, M(X, arch(X - 66, 292, 60, 112, t.mid), arch(X - 66, 292, 30, 66, t.bg))) +
    part('tall arches', 'rise', X, 290, 150, M(X, arch(X - 34, 292, 60, 152, t.fg), arch(X - 34, 292, 30, 98, t.bg))) +
    part(
      'center arch',
      'rise',
      X,
      290,
      300,
      arch(X, 292, 64, 194, t.acc),
      arch(X, 292, 34, 134, t.bg),
      sym('spades', X, 232, 32, t.fg),
    ) +
    R(X - 96, 290, 192, 40, t.fg) +
    times(5, (i) => P(`M${X - 76 + i * 38} 298l12 12l-12 12l-12-12Z`, i % 2 ? t.mid : t.bg)),
  heartsJ: (t) =>
    // three hearts on a sash
    part(
      'side hearts',
      'pop',
      X,
      290,
      0,
      rot(-24, X - 52, 236, sym('hearts', X - 48, 230, 88, t.mid)) +
        rot(24, X + 52, 236, sym('hearts', X + 48, 230, 88, t.mid)),
    ) +
    part('heart', 'pop', X, 280, 180, sym('hearts', X, 200, 128, t.fg) + sym('hearts', X, 200, 70, t.bg)) +
    P(`M${X - 94} 262Q${X} 316 ${X + 94} 262V302Q${X} 356 ${X - 94} 302Z`, t.acc) +
    times(5, (i) => C(X - 68 + i * 34, 293 + [0, 12, 16, 12, 0][i], 7, i === 2 ? t.fg : t.bg)),
  heartsQ: (t) =>
    // a fan of hearts on stems
    times(5, (i) => {
      const a = -62 + i * 31,
        l = [92, 108, 138, 108, 92][i],
        z = [50, 56, 92, 56, 50][i],
        f = i === 2 ? t.fg : i % 2 ? t.acc : t.mid;
      return part(
        `heart ${i + 1}`,
        'pop',
        X,
        310,
        Math.abs(i - 2) * 110,
        rot(
          a,
          X,
          306,
          R(X - 5, 306 - l, 10, l, f) +
            sym('hearts', X, 306 - l - z * 0.1, z, f) +
            (i === 2 ? sym('hearts', X, 306 - l - 10, 46, t.bg) : ''),
        ),
      );
    }) +
    half(X, 312, 50, t.fg) +
    sym('hearts', X, 290, 34, t.bg) +
    P(`M${X - 98} 306H${X + 98}L${X + 84} 332H${X - 84}Z`, t.fg),
  heartsK: (t) =>
    // one heart inside another
    part('rings', 'pop', X, 290, 0, sym('hearts', X, 210, 198, t.mid)) +
    part('rings', 'pop', X, 270, 130, sym('hearts', X, 208, 152, t.acc)) +
    part('rings', 'pop', X, 250, 260, sym('hearts', X, 205, 106, t.fg)) +
    part('heart', 'hop', X, 240, 390, sym('hearts', X, 203, 58, t.bg)) +
    R(X - 98, 270, 196, 60, t.fg) +
    times(4, (i) => half(X - 73.5 + i * 49, 270, 24.5, t.fg)) +
    times(4, (i) => C(X - 73.5 + i * 49, 270, 11, t.bg)) +
    R(X - 98, 300, 196, 10, t.bg),
  diamondsJ: (t) =>
    // harlequin band
    times(4, (i) =>
      part(
        `stone ${i + 1}`,
        'drop',
        X,
        240,
        i * 90,
        facet(X - 72 + i * 48, 232, 24, 44, i % 2 ? t.fg : t.acc, i % 2 ? t.acc : t.mid),
      ),
    ) +
    times(3, (i) =>
      part(`tip ${i + 1}`, 'drop', X, 190, 360 + i * 80, facet(X - 48 + i * 48, 188, 13, 24, t.fg, t.acc)),
    ) +
    P(
      `M${X - 96} 232L${X - 72} 276L${X - 48} 232L${X - 24} 276L${X} 232L${X + 24} 276L${X + 48} 232L${X + 72} 276L${X + 96} 232V330H${X - 96}Z`,
      t.mid,
    ) +
    R(X - 96, 298, 192, 32, t.fg) +
    times(6, (i) => P(`M${X - 80 + i * 32} 304l8 10l-8 10l-8-10Z`, t.bg)),
  diamondsQ: (t) =>
    // a cut stone on a diadem
    part(
      'stone',
      'drop',
      X,
      200,
      200,
      P(`M${X - 48} 118H${X + 48}L${X + 78} 164H${X - 78}Z`, t.acc) +
        P(`M${X - 23} 118H${X + 23}L${X + 34} 164H${X - 34}Z`, t.fg) +
        P(`M${X + 48} 118L${X + 78} 164H${X + 34}Z`, t.mid) +
        P(`M${X - 78} 169H${X - 34}L${X} 268Z`, t.mid) +
        P(`M${X - 29} 169H${X + 29}L${X} 268Z`, t.acc) +
        P(`M${X + 78} 169H${X + 34}L${X} 268Z`, '#2B59D0'),
    ) +
    part(
      'diadem',
      'rise',
      X,
      320,
      0,
      P(`M${X - 98} 226L${X} 290L${X + 98} 226V268L${X} 334L${X - 98} 268Z`, t.fg),
      M(
        X,
        times(3, (i) => facet(X - 78 + i * 26, 260 + i * 17, 9, 14, t.bg, t.mid)),
      ),
    ) +
    part('sparkle', 'spin', X + 74, 96, 400, P(starPath(4, 22, 5, X + 74, 96), t.fg)),
  diamondsK: (t) =>
    // five facets
    M(X, part('outer stones', 'rise', X, 290, 0, facet(X - 76, 238, 20, 52, t.mid, '#2B59D0'))) +
    M(X, part('inner stones', 'rise', X, 290, 140, facet(X - 42, 214, 26, 78, t.acc, t.mid))) +
    part('great stone', 'rise', X, 290, 280, facet(X, 192, 34, 104, t.fg, t.acc)) +
    P(`M${X - 98} 266L${X} 300L${X + 98} 266V330H${X - 98}Z`, t.fg) +
    P(`M${X - 98} 288L${X} 322L${X + 98} 288V300L${X} 334L${X - 98} 300Z`, t.bg),
  clubsJ: (t) =>
    // a striped cap
    part(
      'cap',
      'pop',
      X,
      300,
      0,
      half(X, 294, 94, t.mid) +
        P(`M${X - 62} 294A66 94 0 0 1 ${X} 200A66 94 0 0 1 ${X + 62} 294Z`, t.acc) +
        P(`M${X - 30} 294A34 94 0 0 1 ${X} 200A34 94 0 0 1 ${X + 30} 294Z`, t.fg),
    ) +
    part('clover', 'wag', X, 204, 250, sym('clubs', X, 164, 84, t.fg)) +
    R(X - 98, 290, 196, 40, t.fg) +
    times(6, (i) => C(X - 80 + i * 32, 310, 8, i % 2 ? t.acc : t.bg)),
  clubsQ: (t) =>
    // interlaced rings
    part(
      'rings',
      'wag',
      X,
      300,
      0,
      (
        [
          [-52, 238, t.mid],
          [52, 238, t.mid],
          [0, 170, t.fg],
        ] as [number, number, string][]
      )
        .map(([dx, y, f]) => O(X + dx, y, 38, f, 16))
        .join(''),
    ) +
    part(
      'beads',
      'pop',
      X,
      210,
      260,
      C(X - 52, 238, 15, t.acc) + C(X + 52, 238, 15, t.acc) + C(X, 170, 15, t.acc) + C(X, 224, 14, t.fg),
    ) +
    P(
      `M${X - 98} 286H${X + 98}V300A34 30 0 0 1 ${X + 32} 300A34 30 0 0 1 ${X - 32} 300A34 30 0 0 1 ${X - 98} 300Z`,
      t.fg,
    ) +
    M(X, C(X - 65, 300, 9, t.acc)) +
    C(X, 300, 9, t.acc),
  clubsK: (t) =>
    // a grove of columns
    times(5, (i) => {
      const x = X - 70 + i * 35,
        h = [70, 104, 138, 104, 70][i],
        f = i === 2 ? t.acc : i % 2 ? t.fg : t.mid;
      return part(
        `tree ${i + 1}`,
        'rise',
        x,
        300,
        Math.abs(i - 2) * 130,
        R(x - 8, 292 - h, 16, h, f) + C(x, 292 - h - 20, 17, f) + C(x - 13, 292 - h, 15, f) + C(x + 13, 292 - h, 15, f),
      );
    }) +
    R(X - 98, 282, 196, 48, t.fg) +
    times(3, (i) => sym('clubs', X - 56 + i * 56, 306, 32, t.acc)),
  starsJ: (t) =>
    // sunrise
    part(
      'rays',
      'wag',
      X,
      296,
      0,
      times(9, (i) =>
        rot(-80 + i * 20, X, 296, P(`M${X - 11} 208L${X} ${i % 2 ? 166 : 144}L${X + 11} 208Z`, i % 2 ? t.mid : t.fg)),
      ),
    ) +
    half(X, 296, 78, t.acc) +
    half(X, 296, 54, t.mid) +
    part('star', 'spin', X, 268, 200, sym('stars', X, 268, 46, t.fg)) +
    R(X - 98, 294, 196, 36, t.fg) +
    times(7, (i) => R(X - 85 + i * 26, 306, 14, 12, i % 2 ? t.mid : t.bg)),
  starsQ: (t) =>
    // crescent and seven stars
    part(
      'crescent',
      'nod',
      X,
      330,
      0,
      P(`M${X - 98} 232A98 98 0 1 0 ${X + 98} 232A106 74 0 0 1 ${X - 98} 232Z`, t.fg) +
        P(`M${X - 72} 288A98 98 0 0 0 ${X + 72} 288Q${X} 322 ${X - 72} 288Z`, t.mid),
    ) +
    [
      [-76, 206, 26],
      [-54, 168, 34],
      [-28, 214, 42],
      [0, 146, 72],
      [28, 214, 42],
      [54, 168, 34],
      [76, 206, 26],
    ]
      .map(([dx, y, z], i) =>
        part(
          `star ${i + 1}`,
          'pop',
          X + dx,
          y,
          Math.abs(i - 3) * 110,
          sym('stars', X + dx, y, z, i === 3 ? t.acc : i % 2 ? t.fg : t.mid),
        ),
      )
      .join(''),
  starsK: (t) =>
    // five peaks, each with its star
    [0, 4, 1, 3, 2]
      .map((i, k) => {
        const x = X + (i - 2) * 36,
          h = [84, 122, 168, 122, 84][i],
          w = [26, 30, 36, 30, 26][i],
          f = [t.mid, t.acc, t.fg, t.acc, t.mid][i];
        return part(
          `peak ${i + 1}`,
          'rise',
          x,
          300,
          k * 90,
          P(`M${x - w} 294L${x} ${294 - h}L${x + w} 294Z`, f) +
            sym('stars', x, 294 - h, [36, 42, 60, 42, 36][i], i === 2 ? t.acc : t.fg) +
            (i === 2 ? P(`M${x - 18} 294L${x} 210L${x + 18} 294Z`, t.mid) : ''),
        );
      })
      .join('') +
    R(X - 98, 286, 196, 44, t.fg) +
    times(5, (i) => sym('stars', X - 76 + i * 38, 308, 24, i % 2 ? t.mid : t.bg)),
};

/** A setting for each number, in a box of 100 by 100 around 0,0. */
const settings: Record<number, (s: Suit, t: Theme) => string> = {
  // three stones, one inside another
  3: (s, t) => sym(s, 0, 0, 104, t.mid) + sym(s, 0, 0, 74, t.fg) + sym(s, 0, 0, 40, t.acc === '#FFFFFF' ? t.acc : t.bg),
  // a square on its point
  4: (s, t) => P('M0-54L54 0L0 54L-54 0Z', t.mid) + P('M0-42L42 0L0 42L-42 0Z', t.fg) + sym(s, 0, 0, 44, t.bg),
  // a seal with a scalloped rim
  5: (s, t) =>
    times(12, (i) => {
      const [x, y] = polar(0, 0, 40, i * 30);
      return C(x, y, 11, t.mid);
    }) +
    C(0, 0, 40, t.mid) +
    C(0, 0, 36, t.fg) +
    sym(s, 0, 0, 46, t.bg),
  // a ring
  6: (s, t) => O(0, 0, 43, t.mid, 12) + sym(s, 0, 0, 58, t.fg),
  // a shield
  7: (s, t) =>
    P('M-42-48H42V4Q42 38 0 54Q-42 38-42 4Z', t.fg) +
    P('M0-48H42V4Q42 38 0 54Z', t.mid) +
    sym(s, 0, -2, 54, t.acc === '#FFFFFF' ? t.acc : t.bg),
  // a burst
  8: (s, t) => P(starPath(8, 54, 36, 0, 0), t.mid) + C(0, 0, 33, t.fg) + sym(s, 0, 0, 44, t.bg),
  // a drop
  9: (s, t) =>
    C(0, -46, 7, t.mid) +
    P('M0-46C12-26 40-8 40 14A40 40 0 0 1-40 14C-40-8-12-26 0-46Z', t.mid) +
    C(0, 14, 31, t.fg) +
    sym(s, 0, 14, 42, t.bg),
  // a cut stone
  10: (s, t) =>
    P('M-28-44H28L46-22V22L28 44H-28L-46 22V-22Z', t.mid) +
    P('M-22-34H22L35-17V17L22 34H-22L-35 17V-17Z', t.fg) +
    sym(s, 0, 0, 44, t.bg),
};

/** Jewels: large, countable stones, and every number has a setting of its own. */
function number(s: Suit, r: number, t: Theme) {
  return spots(narrowRowsOf(s, r), {
    left: 72,
    right: 246,
    top: t.wild ? 50 : 14,
    bottom: 342,
    w: r === 3 ? 98 : 116,
    h: 112,
    max: 1.2,
  })
    .map(({ x, y, k, i }) => part(`jewel ${i + 1}`, 'pop', x, y, i * 50, at(x, y, k, settings[r](s, t))))
    .join('');
}

const wildTheme = (s: Suit): Theme => ({
  bg: '#FFFFFF',
  fg: { spades: '#15161B', hearts: '#85091A', diamonds: '#16389F', clubs: '#064E35', stars: '#5E3500' }[s],
  mid: { spades: '#727A94', hearts: '#D3231F', diamonds: '#4F83FF', clubs: '#22A06B', stars: '#E8720C' }[s],
  acc: { spades: '#FF6B3D', hearts: '#FF98A6', diamonds: '#8FD8F7', clubs: '#7ADBAE', stars: '#FFCB1F' }[s],
  wild: 1,
});
const ladder = (w: number, step = 35) => times(Math.ceil(H / step), (i) => R(0, i * step, w, step, FIVE[i % 5]));

const set = { text, sym, size: 48 };
const art: DrawnDeck = {
  colors: Object.fromEntries(SUITS.map((s) => [s, { paper: T[s].bg, ink: T[s].fg }])) as DrawnDeck['colors'],
  wildColors: (s) => ({ paper: '#FFFFFF', ink: wildTheme(s).fg }),
  mark: (s) => sym(s, 0, 0, 104, 'currentColor'),
  face(s, r, wild) {
    const t = wild ? wildTheme(s) : T[s];
    return (
      R(0, 0, W, H, t.bg) +
      (wild ? at(8, 0, 1, edge(s, 9, t.mid)) + ladder(8) : edge(s, 9, t.mid)) +
      corner(set, s, r, wild, t.fg, wild ? 44 : 41) +
      (typeof r === 'number' ? number(s, r, t) : crowns[s + r](t)) +
      (wild ? text('WILD', 200, 16, 30, t.fg, { mid: 1 }) : '')
    );
  },
  small(s, r, wild) {
    const t = wild ? wildTheme(s) : T[s];
    return (
      R(0, 0, W, H, t.bg) +
      (wild ? ladder(14, 25) + R(14, 0, 3, H, '#15161B') : edge(s, 14, t.mid, { step: 35 })) +
      smallCorner(set, s, r, wild, t.fg)
    );
  },
  smallJoker: () =>
    R(0, 0, W, H, '#FFFFFF') + ladder(14, 25) + R(14, 0, 3, H, '#15161B') + smallJokerCorner(text, 66, '#15161B', FIVE),
  joker: () =>
    R(0, 0, W, H, '#FFFFFF') +
    ladder(12) +
    jokerCorner(text, 41, 36, '#15161B', FIVE) +
    [0, 4, 1, 3, 2]
      .map((i) => {
        const f = FIVE[i],
          a = -52 + i * 26,
          l = [104, 146, 188, 146, 104][i],
          w = 25;
        return part(
          `horn ${i + 1}`,
          'wag',
          154,
          304,
          i * 90,
          rot(
            a,
            154,
            304,
            P(`M154 304L${154 - w} ${304 - l * 0.5}L154 ${304 - l}L${154 + w} ${304 - l * 0.5}Z`, f) +
              P(`M154 304V${304 - l}L${154 + w} ${304 - l * 0.5}Z`, '#000', 'opacity=".18"') +
              C(154, 304 - l, 11, i ? '#15161B' : '#FF6B3D'),
          ),
        );
      })
      .join('') +
    P('M76 290H232L220 332H88Z', '#15161B') +
    times(5, (i) => C(102 + i * 26, 311, 7, i ? FIVE[i] : '#fff')),
  back() {
    const pal = ['#FFFFFF', '#D3231F', '#4F83FF', '#3DBE85', '#FFCB1F'];
    const tile = (c: number, w: number) => {
      const x = c * 50,
        y = w * 50,
        f = pal[(c + w * 2) % 5];
      return rot(
        [0, 90, 270, 180][(c % 2) + (w % 2) * 2],
        x + 25,
        y + 25,
        P(`M${x} ${y + 50}A50 50 0 0 1 ${x + 50} ${y}V${y + 50}Z`, f, `stroke="${f}" stroke-width=".8"`),
      );
    };
    return (
      R(0, 0, W, H, '#15161B') +
      times(35, (i) => tile(i % 5, Math.floor(i / 5))) +
      times(12, (i) => C(50 + (i % 3) * 100, 50 + Math.floor(i / 3) * 100, 25, '#15161B'))
    );
  },
};

export const deck = drawn(art, { paper: '#FFFFFF', ink: '#15161B' }, ['#FFFFFF', '#D9DAE0']);
