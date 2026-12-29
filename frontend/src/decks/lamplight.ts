import {
  G,
  corner,
  smallCorner,
  jokerCorner,
  smallJokerCorner,
  C,
  E,
  R,
  P,
  L,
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
  five,
  W,
  H,
  SUITS,
} from './draw';
import { drawn } from './drawn';
import { glyphs } from './glyphs-flags';
import type { DrawnDeck, Rank } from './draw';
import type { Suit } from '@/types';
import { geometric as S } from './geometric';
// Buildings at dusk. a: lit wall, b: shaded wall, c: roof and dark, w: lamplight.
const T = {
  spades: {
    bg: '#262A42',
    hill: '#32375A',
    a: '#7780AE',
    b: '#525A88',
    c: '#141626',
    ink: '#FFFFFF',
    w: '#FFD466',
    e: '#6B75A8',
  },
  hearts: {
    bg: '#AC2743',
    hill: '#BD3C57',
    a: '#FFD2C0',
    b: '#F29A8E',
    c: '#5C0F2D',
    ink: '#FFFFFF',
    w: '#FFE79E',
    e: '#86203A',
  },
  diamonds: {
    bg: '#6BB4E8',
    hill: '#88C6F0',
    a: '#FFFFFF',
    b: '#C3DCF2',
    c: '#12326F',
    ink: '#0A2050',
    w: '#FFDF70',
    e: '#2F62B5',
  },
  clubs: {
    bg: '#4A9F6D',
    hill: '#5FB07F',
    a: '#E2F6DD',
    b: '#B2DFB9',
    c: '#06271B',
    ink: '#04190F',
    w: '#FFE07C',
    e: '#12653F',
  },
  stars: {
    bg: '#FFD465',
    hill: '#FFE08C',
    a: '#FFF4DA',
    b: '#F5C98A',
    c: '#65270F',
    ink: '#4A1D08',
    w: '#FFFFFF',
    e: '#DF6D26',
  },
};
type Theme = (typeof T)[Suit];
const DARK: Record<Suit, string> = {
  spades: '#141626',
  hearts: '#98152F',
  diamonds: '#123F94',
  clubs: '#0B4A34',
  stars: '#7A3608',
};
const FIVE = ['#7780AE', '#E0465F', '#74BDEC', '#3FB27F', '#FFC94F'];
const text = lettering(glyphs);
const sym = (s: Suit, x: number, y: number, z: number, f: string) => at(x, y, z / 100, P(S[s], f));
const X = 152;

// ---- parts of buildings --------------------------------------------------------------------
const win = (x: number, y: number, w: number, h: number, f: string) =>
  P(`M${x - w / 2} ${y}V${y - h + w / 2}A${w / 2} ${w / 2} 0 0 1 ${x + w / 2} ${y - h + w / 2}V${y}Z`, f);
const lancet = (x: number, y: number, w: number, h: number, f: string) =>
  P(
    `M${x - w / 2} ${y}V${y - h + w * 0.8}Q${x - w / 2} ${y - h + w * 0.3} ${x} ${y - h}Q${x + w / 2} ${y - h + w * 0.3} ${x + w / 2} ${y - h + w * 0.8}V${y}Z`,
    f,
  );
const tri = (x: number, y: number, w: number, h: number, f: string) =>
  P(`M${x - w / 2} ${y}L${x} ${y - h}L${x + w / 2} ${y}Z`, f);
/** A roof, its right side in shade. */
const roof = (x: number, y: number, w: number, h: number, f: string) =>
  tri(x, y, w, h, f) + P(`M${x} ${y - h}L${x + w / 2} ${y}H${x}Z`, '#000', 'opacity=".18"');
const wall = (x: number, y: number, w: number, h: number, t: Theme) =>
  R(x - w / 2, y, w, h, t.a) + R(x, y, w / 2, h, t.b);
const lit = (name: string, delay: number, ...k: string[]) => part(name, 'glow', 0, 0, delay, ...k);
const dome = (x: number, y: number, w: number, f: string) =>
  P(
    `M${x - w / 2} ${y}C${x - w * 0.7} ${y - w * 0.46} ${x - w * 0.18} ${y - w * 0.62} ${x} ${y - w}C${x + w * 0.18} ${y - w * 0.62} ${x + w * 0.7} ${y - w * 0.46} ${x + w / 2} ${y}Z`,
    f,
  );
const ground = (t: Theme, y = 336) => P(`M0 ${y + 4}Q${X} ${y - 12} 250 ${y + 4}V350H0Z`, t.c);

const landmarks: Record<string, (t: Theme) => string> = {
  spadesJ: (t) =>
    // the gatehouse
    M(
      X,
      wall(X - 56, 188, 50, 160, t) +
        R(X - 85, 176, 58, 16, t.c) +
        times(3, (i) => R(X - 85 + i * 22, 164, 14, 14, t.c)) +
        lit('arrow slits', 200, lancet(X - 56, 246, 10, 34, t.w), lancet(X - 56, 306, 10, 34, t.w)),
    ) +
    wall(X, 222, 64, 128, t) +
    times(4, (i) => R(X - 32 + i * 17.6, 210, 11, 14, t.b)) +
    lancet(X, 350, 46, 104, t.c) +
    part(
      'portcullis',
      'drop',
      X,
      260,
      0,
      L(
        `M${X - 14} 268V336M${X} 256V336M${X + 14} 268V336M${X - 20} 284H${X + 20}M${X - 20} 306H${X + 20}M${X - 20} 328H${X + 20}`,
        t.w,
        3.5,
      ),
    ) +
    part(
      'banner',
      'wag',
      X,
      122,
      200,
      L(`M${X} 210V112`, t.a, 4),
      P(`M${X + 2} 112H${X + 46}L${X + 34} 127L${X + 46} 142H${X + 2}Z`, '#E8604A') +
        sym('spades', X + 18, 127, 18, '#fff'),
    ) +
    ground(t),
  spadesQ: (t) =>
    // the observatory-library with its great clock
    wall(X, 176, 84, 174, t) +
    R(X - 50, 166, 100, 12, t.c) +
    roof(X, 166, 92, 96, t.c) +
    L(`M${X} 72V52`, t.w, 4) +
    sym('spades', X, 44, 22, t.w) +
    M(X, wall(X - 66, 244, 48, 106, t), roof(X - 66, 244, 58, 58, t.c)) +
    lit('clock face', 0, C(X, 212, 29, t.w)) +
    O(X, 212, 29, t.c, 5) +
    part('hands', 'spin', X, 212, 100, L(`M${X} 212V193M${X} 212L${X + 12} 219`, t.c, 4.5)) +
    lit(
      'windows',
      300,
      M(X, lancet(X - 66, 300, 13, 36, t.w), lancet(X - 18, 298, 13, 38, t.w)),
      lancet(X, 298, 13, 46, t.w),
    ) +
    lancet(X, 350, 26, 42, t.c) +
    ground(t),
  spadesK: (t) =>
    // the cathedral
    M(X, wall(X - 64, 192, 42, 158, t) + roof(X - 64, 192, 50, 84, t.c) + roof(X - 34, 214, 26, 92, t.c)) +
    wall(X, 156, 62, 194, t) +
    part(
      'spire',
      'rise',
      X,
      156,
      0,
      roof(X, 156, 72, 120, t.c),
      L(`M${X} 40V20`, t.w, 4),
      P(`M${X} 18L${X + 24} 26L${X} 34Z`, t.w),
    ) +
    lit('rose window', 150, C(X, 194, 22, t.w)) +
    times(6, (i) => {
      const [x, y] = polar(X, 194, 12, i * 60);
      return C(x, y, 5.5, t.c);
    }) +
    lit(
      'windows',
      400,
      M(X, lancet(X - 64, 240, 13, 36, t.w), lancet(X - 64, 298, 13, 36, t.w), lancet(X - 17, 264, 11, 36, t.w)),
      lancet(X, 264, 11, 44, t.w),
    ) +
    lancet(X, 350, 40, 78, t.c) +
    lit('door', 550, lancet(X, 350, 24, 60, t.w)) +
    ground(t),
  heartsJ: (t) =>
    // the corner bakery
    wall(X, 188, 156, 162, t) +
    R(X - 84, 176, 168, 14, t.c) +
    part(
      'sign',
      'pop',
      X,
      176,
      0,
      P(`M${X - 48} 176C${X - 48} 120 ${X + 48} 120 ${X + 48} 176Z`, t.e) + sym('hearts', X, 152, 34, t.w),
    ) +
    lit('upstairs', 250, M(X, win(X - 50, 238, 24, 36, t.w)), win(X, 238, 24, 36, t.w)) +
    M(X, L(`M${X - 62} 220h24`, t.b, 3)) +
    L(`M${X - 12} 220h24`, t.b, 3) +
    lit('shop window', 450, R(X - 68, 272, 74, 50, t.w)) +
    L(`M${X - 31} 272v50`, t.c, 4) +
    R(X + 22, 272, 40, 78, t.c, 3) +
    lit('door light', 550, R(X + 29, 280, 26, 30, t.w)) +
    part(
      'awning',
      'flap',
      X,
      250,
      150,
      times(8, (i) => P(`M${X - 80 + i * 20} 248h20v20a10 10 0 0 1-20 0Z`, i % 2 ? '#fff' : t.e)),
    ) +
    ground(t),
  heartsQ: (t) =>
    // the summer palace
    M(X, wall(X - 74, 186, 22, 164, t) + dome(X - 74, 186, 28, t.e) + R(X - 89, 220, 30, 6, t.c)) +
    wall(X, 246, 124, 104, t) +
    part(
      'dome',
      'pop',
      X,
      240,
      0,
      dome(X, 242, 100, t.e),
      P(`M${X} 142C${X + 18} 180 ${X + 70} 196 ${X + 50} 242H${X}Z`, '#000', 'opacity=".16"'),
    ) +
    L(`M${X} 142V126`, t.w, 4) +
    part('finial', 'hop', X, 120, 200, sym('hearts', X, 112, 28, t.w)) +
    R(X - 66, 238, 132, 12, t.c) +
    lit('windows', 300, M(X, win(X - 44, 306, 18, 38, t.w), win(X - 74, 268, 9, 24, t.w))) +
    win(X, 350, 48, 90, t.c) +
    lit('door', 450, win(X, 350, 32, 76, t.w)) +
    ground(t),
  heartsK: (t) =>
    // the grand theater
    wall(X, 170, 164, 180, t) +
    P(`M${X - 90} 170L${X} 104L${X + 90} 170Z`, t.c) +
    sym('hearts', X, 148, 34, t.w) +
    R(X - 90, 166, 180, 12, t.e) +
    lit('windows', 200, M(X, win(X - 58, 236, 22, 44, t.w), win(X - 24, 236, 22, 44, t.w))) +
    M(X, R(X - 80, 184, 8, 60, '#fff'), R(X - 45, 184, 8, 60, '#fff')) +
    R(X - 4, 184, 8, 60, '#fff') +
    part(
      'marquee',
      'drop',
      X,
      250,
      0,
      R(X - 88, 246, 176, 36, t.c, 5),
      lit(
        'bulbs',
        400,
        times(9, (i) => C(X - 76 + i * 19, 255, 4, t.w) + C(X - 76 + i * 19, 274, 4, t.w)),
      ),
    ) +
    M(X, R(X - 66, 290, 36, 60, t.c, 2), lit('doors', 500, R(X - 60, 296, 24, 54, t.w))) +
    R(X - 20, 290, 40, 60, t.c, 2) +
    lit('center door', 500, R(X - 14, 296, 28, 54, t.w)) +
    ground(t, 342),
  diamondsJ: (t) =>
    // the greenhouse
    P(`M${X - 82} 340V240Q${X - 82} 160 ${X} 146Q${X + 82} 160 ${X + 82} 240V340Z`, t.w) +
    part(
      'plants',
      'rise',
      X,
      340,
      200,
      M(
        X,
        L(
          `M${X - 52} 340C${X - 54} 300 ${X - 62} 280 ${X - 66} 262M${X - 52} 320C${X - 46} 290 ${X - 40} 276 ${X - 34} 262`,
          '#2F8F63',
          7,
        ),
        E(X - 66, 256, 8, 15, '#2F8F63', -14),
        E(X - 33, 256, 8, 15, '#2F8F63', 18),
      ),
      L(`M${X} 340V230`, '#2F8F63', 7),
      sym('diamonds', X, 216, 40, '#E0465F'),
    ) +
    L(
      `M${X - 82} 340V240Q${X - 82} 160 ${X} 146Q${X + 82} 160 ${X + 82} 240V340M${X - 82} 244H${X + 82}M${X - 28} 340V244Q${X - 28} 180 ${X} 146Q${X + 28} 180 ${X + 28} 244V340M${X - 82} 296H${X + 82}`,
      t.c,
      5,
    ) +
    part('vane', 'spin', X, 128, 0, sym('diamonds', X, 126, 30, t.c)) +
    R(X - 92, 326, 184, 14, t.c) +
    ground(t),
  diamondsQ: (t) =>
    // the crystal hall
    M(
      X,
      P(`M${X - 88} 350V236L${X - 60} 196L${X - 34} 236V350Z`, t.a),
      P(`M${X - 60} 196L${X - 34} 236V350H${X - 60}Z`, t.b),
    ) +
    part(
      'great hall',
      'rise',
      X,
      340,
      0,
      P(`M${X - 46} 350V196L${X} 110L${X + 46} 196V350Z`, t.e),
      P(`M${X} 110L${X + 46} 196V350H${X}Z`, t.c),
      lit(
        'panes',
        250,
        P(`M${X} 124L${X - 34} 192H${X + 34}Z`, t.w),
        times(3, (r) => times(3, (c) => R(X - 33 + c * 23, 200 + r * 32, 20, 26, t.w))),
      ),
      L(`M${X - 12} 150L${X} 192L${X + 12} 150M${X - 12} 150H${X + 12}`, t.c, 3),
    ) +
    lit(
      'side windows',
      450,
      M(X, sym('diamonds', X - 61, 248, 36, t.c), sym('diamonds', X - 61, 248, 22, t.w), R(X - 70, 282, 18, 34, t.w)),
    ) +
    win(X, 350, 26, 44, t.a) +
    sym('diamonds', X, 92, 26, '#fff') +
    ground(t),
  diamondsK: (t) =>
    // the skyscraper
    M(X, R(X - 78, 222, 50, 128, t.b), P(`M${X - 78} 222L${X - 53} 196L${X - 28} 222Z`, t.e)) +
    wall(X, 164, 80, 190, t) +
    wall(X, 122, 56, 44, t) +
    wall(X, 90, 34, 34, t) +
    part('spire', 'rise', X, 90, 0, tri(X, 90, 34, 46, t.e), L(`M${X} 46V22`, t.e, 5)) +
    R(X - 44, 160, 88, 8, t.e) +
    R(X - 31, 118, 62, 8, t.e) +
    lit(
      'lower floors',
      200,
      times(4, (r) =>
        times(4, (c) => sym('diamonds', X - 28 + c * 18.7, 190 + r * 28, 22, (r * 3 + c * 5) % 4 ? t.c : '#F0A51C')),
      ),
    ) +
    times(3, (c) => R(X - 19 + c * 15, 134, 8, 18, t.c)) +
    lit('top floor', 400, R(X - 6, 98, 12, 14, '#F0A51C')) +
    M(
      X,
      times(3, (r) => R(X - 66, 236 + r * 30, 26, 14, t.c)),
    ) +
    P(`M${X - 18} 350V318L${X} 302L${X + 18} 318V350Z`, t.c) +
    ground(t, 340),
  clubsJ: (t) =>
    // the treehouse
    P(
      `M${X - 16} 350C${X - 8} 310 ${X - 10} 270 ${X - 14} 240H${X + 16}C${X + 12} 280 ${X + 12} 310 ${X + 22} 350Z`,
      '#8E5B36',
    ) +
    part(
      'leaves',
      'wag',
      X,
      260,
      0,
      C(X, 118, 48, t.e),
      C(X - 48, 190, 44, t.e),
      C(X + 48, 190, 44, t.e),
      C(X + 34, 200, 26, '#1F7A50'),
      C(X + 14, 134, 28, '#1F7A50'),
    ) +
    R(X - 62, 250, 124, 10, '#5B3720', 2) +
    L(`M${X - 48} 258L${X - 10} 292M${X + 48} 258L${X + 10} 292`, '#5B3720', 6) +
    wall(X, 190, 78, 60, t) +
    roof(X, 192, 104, 46, t.c) +
    lit('window', 250, C(X - 18, 216, 12, t.w)) +
    L(`M${X - 18} 204v24M${X - 30} 216h24`, t.c, 3) +
    win(X + 18, 250, 22, 42, t.c) +
    part(
      'ladder',
      'drop',
      X + 40,
      260,
      200,
      L(`M${X + 34} 258V340M${X + 54} 258V340` + times(5, (i) => `M${X + 34} ${270 + i * 15}h20`), t.a, 3.5),
    ) +
    ground(t),
  clubsQ: (t) =>
    // the windmill
    P(`M${X - 48} 350L${X - 32} 196H${X + 32}L${X + 48} 350Z`, t.a) +
    P(`M${X} 196H${X + 32}L${X + 48} 350H${X}Z`, t.b) +
    P(`M${X - 38} 198C${X - 34} 150 ${X + 34} 150 ${X + 38} 198Z`, t.c) +
    lit('windows', 300, win(X, 262, 18, 28, t.w)) +
    win(X, 350, 30, 52, t.c) +
    lit('door', 450, win(X, 350, 17, 38, t.w)) +
    R(X - 54, 286, 108, 8, t.c, 2) +
    part(
      'sails',
      'spin',
      X,
      184,
      0,
      times(4, (i) =>
        rot(
          i * 90 + 30,
          X,
          184,
          R(X - 2.5, 88, 5, 96, t.c) +
            P(`M${X + 3} 92H${X + 27}V168H${X + 3}Z`, '#fff') +
            L(
              `M${X + 11} 92V168M${X + 19} 92V168M${X + 3} 111H${X + 27}M${X + 3} 130H${X + 27}M${X + 3} 149H${X + 27}`,
              t.e,
              2.4,
            ),
        ),
      ),
      sym('clubs', X, 184, 30, t.w),
    ) +
    ground(t),
  clubsK: (t) =>
    // the manor under ivy
    wall(X, 206, 156, 144, t) +
    P(`M${X - 88} 206L${X - 62} 158H${X + 62}L${X + 88} 206Z`, t.c) +
    M(X, R(X - 62, 128, 16, 40, t.e), wall(X - 56, 196, 44, 154, t), roof(X - 56, 196, 56, 62, t.c)) +
    part(
      'gable',
      'rise',
      X,
      200,
      0,
      wall(X, 186, 52, 40, t),
      roof(X, 188, 68, 58, t.c),
      lit('attic', 250, sym('clubs', X, 206, 28, t.c)),
    ) +
    lit(
      'windows',
      350,
      M(X, win(X - 56, 246, 20, 34, t.w), win(X - 56, 304, 20, 34, t.w), R(X - 24, 240, 16, 28, t.w)),
    ) +
    M(X, L(`M${X - 56} 212v34M${X - 66} 230h20M${X - 56} 270v34M${X - 66} 288h20`, t.c, 2.6)) +
    win(X, 350, 36, 66, t.c) +
    lit('door', 500, win(X, 350, 22, 50, t.w)) +
    part(
      'ivy',
      'rise',
      X - 78,
      340,
      150,
      times(9, (i) =>
        C(X - 78 + [0, 8, -4, 12, 2, 18, 8, 26, 14][i], 332 - i * 13, 9 - i * 0.3, i % 2 ? '#1F7A50' : t.e),
      ),
    ) +
    ground(t),
  starsJ: (t) =>
    // the lighthouse
    part('beam', 'glow', X, 122, 0, P(`M${X} 122L250 72V170Z`, '#FFFBE4') + P(`M${X} 122L0 158V214Z`, '#FFE9A8')) +
    P(`M${X - 50} 350L${X - 28} 152H${X + 28}L${X + 50} 350Z`, t.a) +
    times(2, (i) =>
      P(
        `M${X - 33 - i * 13.2} ${196 + i * 66}H${X + 33 + i * 13.2}L${X + 37 + i * 13.2} ${232 + i * 66}H${X - 37 - i * 13.2}Z`,
        t.e,
      ),
    ) +
    P(`M${X} 152H${X + 28}L${X + 50} 350H${X}Z`, '#65270F', 'opacity=".14"') +
    R(X - 38, 144, 76, 11, t.c, 3) +
    lit('lamp', 0, R(X - 22, 102, 44, 42, t.w)) +
    L(`M${X - 22} 102V144M${X - 7} 102V144M${X + 7} 102V144M${X + 22} 102V144`, t.c, 4) +
    P(`M${X - 30} 104Q${X} 62 ${X + 30} 104Z`, t.c) +
    sym('stars', X, 66, 28, t.c) +
    lit('window', 350, win(X, 258, 15, 24, t.w)) +
    win(X, 350, 26, 38, t.c) +
    P('M0 340q21-14 42 0t42 0t42 0t42 0t42 0t42 0V350H0Z', t.c),
  starsQ: (t) =>
    // the observatory
    wall(X, 246, 142, 104, t) +
    R(X - 78, 236, 156, 14, t.c) +
    part(
      'dome',
      'wag',
      X,
      236,
      0,
      P(`M${X - 70} 236A70 70 0 0 1 ${X + 70} 236Z`, t.e),
      P(`M${X} 166A70 70 0 0 1 ${X + 70} 236H${X}Z`, '#65270F', 'opacity=".2"'),
      rot(
        32,
        X,
        236,
        R(X - 13, 160, 26, 60, t.c) + R(X - 9, 110, 18, 84, '#7B45B0', 3) + R(X - 12, 104, 24, 14, '#5D3090', 3),
      ),
    ) +
    lit('windows', 300, M(X, win(X - 46, 304, 20, 34, '#fff'))) +
    M(X, L(`M${X - 46} 270v34`, t.c, 2.6)) +
    win(X, 350, 38, 70, t.c) +
    lit('door', 450, sym('stars', X, 306, 24, '#fff')) +
    part(
      'stars',
      'pop',
      X,
      80,
      350,
      sym('stars', 214, 76, 34, '#fff'),
      sym('stars', 118, 60, 20, '#fff'),
      sym('stars', 170, 44, 14, t.e),
    ) +
    ground(t),
  starsK: (t) =>
    // the great pavilion
    wall(X, 286, 132, 64, t) +
    wall(X, 220, 96, 44, t) +
    wall(X, 160, 64, 38, t) +
    [
      [286, 176, 40, 132],
      [220, 136, 36, 96],
      [160, 98, 34, 64],
    ]
      .map(([y, w, h, m], i) =>
        part(
          `roof ${3 - i}`,
          'drop',
          X,
          y,
          300 - i * 120,
          P(
            `M${X - w / 2} ${y - 2}Q${X - m * 0.42} ${y - 6} ${X - m * 0.34} ${y - h}H${X + m * 0.34}Q${X + m * 0.42} ${y - 6} ${X + w / 2} ${y - 2}L${X + w / 2 - 4} ${y + 8}H${X - w / 2 + 4}Z`,
            i % 2 ? t.c : t.e,
          ),
          M(X, L(`M${X - w / 2 + 6} ${y + 8}v7`, t.c, 2.4), C(X - w / 2 + 6, y + 18, 4.5, '#D8322B')),
        ),
      )
      .join('') +
    L(`M${X} 126V92`, t.c, 6) +
    part('finial', 'spin', X, 84, 0, sym('stars', X, 82, 36, t.c)) +
    lit(
      'windows',
      350,
      times(3, (i) => win(X - 20 + i * 20, 198, 11, 22, t.w)),
      times(3, (i) => win(X - 30 + i * 30, 262, 15, 26, t.w)),
      M(X, win(X - 46, 334, 22, 36, t.w)),
    ) +
    win(X, 350, 34, 54, t.c) +
    ground(t, 338),
};

// ---- number cards: a street of houses, one lit window for each pip ---------------------------
// Rows of windows from the top, the roof, and the width of the house.
const houses: Record<number, number[][]> = {
  3: [[1, 2], [3], [1, 1, 1], [2, 1], [1, 2]],
  4: [
    [2, 2],
    [1, 2, 1],
    [2, 2],
    [1, 1, 2],
    [1, 3],
  ],
  5: [
    [2, 1, 2],
    [1, 2, 2],
    [2, 3],
    [2, 2, 1],
    [1, 2, 2],
  ],
  6: [
    [2, 2, 2],
    [1, 2, 3],
    [3, 3],
    [2, 2, 2],
    [1, 2, 3],
  ],
  7: [
    [2, 3, 2],
    [2, 2, 3],
    [1, 2, 2, 2],
    [1, 3, 3],
    [2, 2, 3],
  ],
  8: [
    [2, 2, 2, 2],
    [3, 2, 3],
    [2, 3, 3],
    [1, 2, 2, 3],
    [2, 3, 3],
  ],
  9: [
    [3, 3, 3],
    [1, 2, 3, 3],
    [2, 2, 2, 3],
    [3, 3, 3],
    [1, 2, 3, 3],
  ],
  10: [
    [2, 2, 3, 3],
    [3, 2, 2, 3],
    [2, 2, 2, 2, 2],
    [2, 3, 3, 2],
    [1, 3, 3, 3],
  ],
};
const ROOFS = ['gable', 'hip', 'flat', 'step', 'dome', 'saw', 'barn', 'tower'];
function number(s: Suit, r: number, t: Theme) {
  const si = SUITS.indexOf(s),
    rows = houses[r][si],
    n = rows.length,
    wide = Math.max(...rows);
  const cw = wide === 1 ? 74 : wide === 2 ? 60 : 50,
    ch = n > 4 ? 45 : n > 3 ? 50 : 56,
    w = wide * cw + 12,
    top = 330 - n * ch,
    z = n > 3 || wide > 2 ? 28 : 34;
  const kind = ROOFS[(r * 3 + si * 5) % 8],
    l = X - w / 2,
    e = X + w / 2,
    h = Math.min(62, top - 24);
  const roofs: Record<string, () => string> = {
    gable: () => roof(X, top, w + 22, h, t.c),
    hip: () =>
      P(`M${l - 9} ${top}L${l + 16} ${top - h * 0.6}H${e - 16}L${e + 9} ${top}Z`, t.c) +
      R(e - 34, top - h * 0.6 - 16, 14, 24, t.e),
    flat: () =>
      R(l - 7, top - 10, w + 14, 12, t.c) +
      R(l + 12, top - 34, 22, 26, t.e) +
      tri(l + 23, top - 34, 32, 14, t.c) +
      L(`M${e - 20} ${top - 10}V${top - 36}`, t.c, 3) +
      C(e - 20, top - 39, 5, t.e),
    step: () =>
      R(l - 5, top - 9, w + 10, 11, t.c) +
      R(X - w * 0.34, top - 24, w * 0.68, 16, t.e) +
      R(X - w * 0.18, top - 38, w * 0.36, 15, t.c),
    dome: () =>
      P(`M${X - w * 0.34} ${top}A${w * 0.34} ${Math.min(h, w * 0.34)} 0 0 1 ${X + w * 0.34} ${top}Z`, t.e) +
      R(l - 6, top - 8, w + 12, 10, t.c) +
      L(`M${X} ${top - Math.min(h, w * 0.34)}v-14`, t.c, 4),
    saw: () =>
      times(3, (i) => P(`M${l + (i * w) / 3} ${top}V${top - 34}L${l + ((i + 1) * w) / 3} ${top}Z`, i % 2 ? t.e : t.c)) +
      R(l - 4, top - 4, w + 8, 7, t.c),
    barn: () =>
      P(`M${l - 8} ${top}L${l + 6} ${top - h * 0.5}L${X} ${top - h}L${e - 6} ${top - h * 0.5}L${e + 8} ${top}Z`, t.c) +
      C(X, top - h * 0.42, 8, t.e),
    tower: () => R(l - 6, top - 8, w + 12, 10, t.c) + R(X - 17, top - 34, 34, 28, t.b) + tri(X, top - 32, 50, 26, t.e),
  };
  let i = 0;
  const windows = rows
    .map((c, y) =>
      times(c, (k) => {
        const x = X + (k - (c - 1) / 2) * cw,
          v = top + 8 + ch / 2 + y * ch,
          style = (r + si) % 3;
        i++;
        return (
          (style === 0
            ? R(x - z * 0.68, v - z * 0.76, z * 1.36, z * 1.5, t.c, 3)
            : style === 1
              ? P(
                  `M${x - z * 0.7} ${v + z * 0.76}V${v - z * 0.2}A${z * 0.7} ${z * 0.7} 0 0 1 ${x + z * 0.7} ${v - z * 0.2}V${v + z * 0.76}Z`,
                  t.c,
                )
              : C(x, v, z * 0.8, t.c)) + part(`window ${i}`, 'glow', x, v, i * 60, sym(s, x, v, z, t.w))
        );
      }),
    )
    .join('');
  return roofs[kind]() + wall(X, top, w, 350 - top, t) + windows + ground(t, 340);
}
const skyline = (s: Suit, t: Theme) =>
  P(
    [
      'M14 350V262H54V230H70V262H92V350ZM206 350V196L222 176L238 196V350Z',
      'M10 350V270Q32 236 54 270V350ZM214 350V210H232V350ZM58 350V292H96V350Z',
      'M14 350V236L34 210L54 236V350ZM60 350V280H92V350ZM218 350V170H242V350Z',
      'M0 350V286Q34 230 68 286Q88 260 108 300V350ZM200 350V240Q222 190 250 240V350Z',
      'M8 350V280L34 226L60 280V350ZM206 350V250L226 206L248 250V350Z',
    ][SUITS.indexOf(s)],
    t.hill,
  );
const rainbow = () =>
  FIVE.map(
    (f, i) => `<circle cx="152" cy="236" r="${186 - i * 15}" fill="none" stroke="${f}" stroke-width="15.4"/>`,
  ).join('');

const DOTS = ['#fff', ...FIVE.slice(1)];
/** A rainbow across the far corner. */
const arcs = () =>
  FIVE.map((f, i) => `<circle cx="250" cy="0" r="${66 - i * 9}" fill="none" stroke="${f}" stroke-width="9.4"/>`).join(
    '',
  );
const set = { text, sym, size: 46 };
const art: DrawnDeck = {
  colors: Object.fromEntries(SUITS.map((s) => [s, { paper: T[s].bg, ink: T[s].ink }])) as DrawnDeck['colors'],
  wildColors: (s) => ({ paper: '#FFFFFF', ink: DARK[s] }),
  mark: (s) => sym(s, 0, 0, 104, 'currentColor'),
  face(s, r, wild) {
    const t = T[s];
    const ink = wild ? DARK[s] : t.ink;
    return (
      R(0, 0, W, H, wild ? '#43378A' : t.bg) +
      (wild ? rainbow() : C(206, 62, 20, t.hill) + skyline(s, t)) +
      (typeof r === 'number' ? number(s, r, t) : landmarks[s + r](t)) +
      (wild
        ? P('M0 0H70V186L35 170L0 186Z', '#fff') +
          edge(s, 9, t.bg, { h: 175 }) +
          text('WILD', 41, 141, 18, ink, { mid: 1 })
        : edge(s, 9, t.e)) +
      corner(set, s, r, wild, ink, 41)
    );
  },
  small(s, r, wild) {
    const t = T[s];
    return (
      R(0, 0, W, H, wild ? '#fff' : t.bg) +
      (wild ? edge(s, 14, t.bg, { step: 35 }) + arcs() : edge(s, 14, t.e, { step: 35 })) +
      smallCorner(set, s, r, wild, wild ? DARK[s] : t.ink)
    );
  },
  smallJoker: () => R(0, 0, W, H, '#0E0A24') + smallJokerCorner(text, 68, '#fff', DOTS),
  joker() {
    // the fairground wheel
    const cx = 158,
      cy = 186,
      r = 78;
    return (
      R(0, 0, W, H, '#0E0A24') +
      [
        [96, 40],
        [140, 26],
        [226, 44],
        [236, 96],
        [84, 82],
        [92, 300],
      ]
        .map(([x, y], i) => C(x, y, 1.6 + (i % 3) * 0.5, '#8F88C8'))
        .join('') +
      jokerCorner(text, 37, 36, '#fff', DOTS) +
      L(`M${cx} ${cy}L${cx - 48} 338M${cx} ${cy}L${cx + 48} 338`, '#6B63A8', 9) +
      part(
        'wheel',
        'spin',
        cx,
        cy,
        0,
        O(cx, cy, r, '#FFE79E', 5) +
          O(cx, cy, r * 0.62, '#6B63A8', 4) +
          times(10, (i) => {
            const [x, y] = polar(cx, cy, r, i * 36 - 90);
            return L(`M${cx} ${cy}L${x} ${y}`, '#6B63A8', 3);
          }) +
          times(10, (i) => {
            const [x, y] = polar(cx, cy, r, i * 36 - 90),
              f = ['#fff', ...FIVE.slice(1)][i % 5];
            return C(x, y, 13, f) + P(`M${x - 13} ${y}A13 13 0 0 0 ${x + 13} ${y}Z`, '#000', 'opacity=".22"');
          }),
      ) +
      part('hub', 'glow', cx, cy, 300, C(cx, cy, 17, '#FFE79E')) +
      P('M100 350V312L158 288L216 312V350Z', '#E0465F') +
      P('M129 350V300L158 288L187 300V350Z', '#fff') +
      P('M146 350V322Q158 300 170 322V350Z', '#0E0A24') +
      P('M0 342H250V350H0Z', '#241C52')
    );
  },
  back() {
    // Mirrored both ways, so the lit windows never join into a figure.
    const on = (c: number, r: number) => ['.x.x.', '..x..', 'x...x', '.x.x.', 'x...x', '..x..', '.x.x.'][r][c] === 'x',
      k = 45;
    return (
      R(0, 0, W, H, '#1D1840') +
      times(35, (i) => {
        const c = i % 5,
          r = Math.floor(i / 5),
          x = 12.5 + c * k + 5,
          y = 17.5 + r * k + 3,
          l = on(c, r);
        return (
          R(x, y, 35, 39, l ? '#FFD466' : '#2F2862', 3) +
          L(`M${x + 17.5} ${y + 2}v35M${x + 2} ${y + 19.5}h31`, '#1D1840', 3) +
          (l && i % 4 === 1 ? P(`M${x + 6} ${y + 39}q0-16 11-16t11 16Z`, '#B8641C') : '')
        );
      })
    );
  },
};

export const deck = drawn(art, { paper: '#0E0A24', ink: '#FFFFFF' }, ['#EFE9D6', '#D9D2BD']);
