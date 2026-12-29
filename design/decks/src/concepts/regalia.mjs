import { C, E, R, P, L, O, G, M, at, rot, part, text, starPath, polar, times, edge, W, H, SUITS } from '../lib.mjs'
import { geometric as S } from '../suits.mjs'

const T = {
  spades: { bg: '#15161B', fg: '#FFFFFF', mid: '#596077', acc: '#FF6B3D', ink: '#15161B' },
  hearts: { bg: '#D3231F', fg: '#FFFFFF', mid: '#8A0D1A', acc: '#FFB5BE', ink: '#C81D1A' },
  diamonds: { bg: '#16389F', fg: '#FFFFFF', mid: '#4F83FF', acc: '#8FE0FF', ink: '#16389F' },
  clubs: { bg: '#3DBE85', fg: '#06281D', mid: '#0C6B4A', acc: '#FFFFFF', ink: '#0B6A48' },
  stars: { bg: '#FFCB1F', fg: '#1D1606', mid: '#EE7F0E', acc: '#FFFFFF', ink: '#8A5600' },
}
const sym = (s, x, y, size, f) => at(x, y, size / 100, P(S[s], f))

const crowns = {
  spadesK: (t) => {
    const arch = (x, y, w, h, f) => P(`M${x - w / 2} ${y}V${y - h * 0.45}Q${x - w / 2} ${y - h * 0.72} ${x} ${y - h}Q${x + w / 2} ${y - h * 0.72} ${x + w / 2} ${y - h * 0.45}V${y}Z`, f)
    return part('side arches', 'rise', 140, 280, 0, M(140, arch(75, 286, 60, 105, t.mid), arch(75, 286, 30, 62, t.bg))) +
      part('tall arches', 'rise', 140, 280, 150, M(140, arch(107, 286, 60, 140, t.fg), arch(107, 286, 30, 88, t.bg))) +
      part('center arch', 'rise', 140, 280, 300, arch(140, 286, 64, 176, t.acc), arch(140, 286, 34, 118, t.bg), sym('spades', 140, 232, 34, t.fg)) +
      R(45, 286, 190, 34, t.fg) + times(5, (i) => P(`M${64 + i * 38} 292l11 11l-11 11l-11-11Z`, i % 2 ? t.mid : t.bg))
  },
  heartsQ: (t) =>
    part('outer lobes', 'pop', 140, 300, 0, M(140, C(74, 236, 36, t.mid), C(74, 236, 16, t.acc))) +
    part('inner lobes', 'pop', 140, 300, 150, M(140, C(106, 200, 36, t.acc), C(106, 200, 16, t.bg))) +
    part('heart', 'pop', 140, 250, 300, sym('hearts', 140, 168, 88, t.fg)) +
    P('M38 262A102 60 0 0 0 242 262L226 316A88 40 0 0 1 54 316Z', t.fg) + times(7, (i) => C(65 + i * 25, 296 + 15 * Math.sin((Math.PI * i) / 6), 6, t.bg)),
  starsJ: (t) =>
    part('rays', 'wag', 140, 290, 0, times(9, (i) => rot(-80 + i * 20, 140, 290, P('M128 200L140 134L152 200Z', i % 2 ? t.mid : t.fg)))) +
    P('M62 290A78 78 0 0 1 218 290Z', t.acc) + P('M90 290A50 50 0 0 1 190 290Z', t.mid) + part('star', 'spin', 140, 262, 200, sym('stars', 140, 264, 48, t.fg)) +
    R(45, 290, 190, 26, t.fg),
}

const tiles = {
  3: [84, [[1, 0], [0, 1], [1, 1]]], 4: [84, [[0, 0], [1, 0], [0, 1], [1, 1]]],
  5: [84, [[1, 0], [0, 1], [1, 1], [0, 2], [1, 2]]], 6: [84, [[0, 0], [1, 0], [0, 1], [1, 1], [0, 2], [1, 2]]],
  7: [56, [[2, 0], [1, 1], [2, 1], [1, 2], [2, 2], [0, 3], [1, 3], [2, 3]].slice(0, 0).concat([[2, 0], [2, 1], [1, 2], [2, 2], [0, 3], [1, 3], [2, 3]])],
  8: [56, [[1, 0], [2, 0], [1, 1], [2, 1], [1, 2], [2, 2], [1, 3], [2, 3]].slice(0, 0).concat([[1, 0], [2, 0], [2, 1], [1, 2], [2, 2], [0, 3], [1, 3], [2, 3]])],
  9: [56, times(9, (i) => `${i % 3},${1 + Math.floor(i / 3)};`).split(';').slice(0, 9).map((p) => p.split(',').map(Number))],
  10: [56, [[2, 0]].concat(times(9, (i) => `${i % 3},${1 + Math.floor(i / 3)};`).split(';').slice(0, 9).map((p) => p.split(',').map(Number)))],
}
function number(s, r, t) {
  const [k, cells] = tiles[r]
  const rows = Math.max(...cells.map((c) => c[1])) + 1
  return cells.map(([cx, cy], i) => {
    const x = 74 + cx * k, y = 340 - (rows - cy) * k, odd = (cx + cy) % 2
    return R(x, y, k, k, odd ? t.fg : t.mid) + sym(s, x + k / 2, y + k / 2, k * 0.72, odd ? (t.fg === '#FFFFFF' ? t.bg : t.acc) : t.fg === '#FFFFFF' ? t.fg : t.acc)
  }).join('')
}
const FIVE = SUITS.map((s) => T[s].bg)
const wildTheme = (s) => ({ ...T[s], bg: '#FFFFFF', fg: T[s].ink, mid: T[s].bg === '#15161B' ? '#8D94A8' : T[s].bg, acc: '#FFFFFF' })
const bands = () => FIVE.map((f, i) => R(0, i * 70, 14, 70, f)).join('')

export default {
  id: 'regalia', name: 'Regalia', idea: 'Fifteen crowns built with ruler and compass, printed edge to edge in five flat colors.',
  ink: (s) => T[s].bg, symbol: (s, x, y, z) => sym(s, x, y, z, T[s].ink),
  face(s, r, { wild } = {}) {
    const t = wild ? wildTheme(s) : T[s]
    return R(0, 0, W, H, t.bg) + (wild ? bands() : edge(s, 9, t.mid)) + text('flags', `${r}`, 41, 16, 62, t.fg, { max: 48, mid: 1 }) + sym(s, 41, 108, 46, t.fg) +
      (typeof r === 'number' ? number(s, r, t) : (crowns[s + r] || (() => sym(s, 140, 220, 150, t.fg)))(t)) + (wild ? text('flags', 'WILD', 150, 18, 34, t.fg) : '')
  },
  compact(s, r, { wild } = {}) {
    const t = wild ? wildTheme(s) : T[s]
    return R(0, 0, W, H, t.bg) + (wild ? times(5, (i) => R(i * 50, 0, 50, 40, FIVE[i])) : '') + text('flags', `${r}`, 125, 54, 130, t.fg, { max: 190, mid: 1 }) + sym(s, 125, 262, 124, t.fg)
  },
  joker: () => R(0, 0, W, H, '#FFFFFF') + bands() + text('flags', 'J', 41, 16, 62, '#15161B', { max: 48, mid: 1 }) + part('star', 'spin', 41, 110, 0, FIVE.map((f, i) => rot(i * 72, 41, 110, P('M41 110L30 94L41 84L52 94Z', f))).join('')) +
    FIVE.map((f, i) => { const a = -72 + i * 36; return part(`point ${i + 1}`, 'wag', 140, 290, i * 90, rot(a, 140, 290, P('M140 290L112 190L140 120L168 190Z', f), C(140, 112, 13, f))) }).join('') + P('M52 290H228L214 326H66Z', '#15161B') + times(4, (i) => C(80 + 40 * i, 308, 7, '#fff')),
  back: () => R(0, 0, W, H, '#15161B') + times(35, (i) => { const c = i % 5, w = Math.floor(i / 5), x = c * 50, y = w * 50, f = FIVE[(c + w * 2) % 5] === '#15161B' ? '#FFFFFF' : FIVE[(c + w * 2) % 5], q = (c * 3 + w) % 4; return rot(q * 90, x + 25, y + 25, P(`M${x} ${y}H${x + 50}A50 50 0 0 1 ${x} ${y + 50}Z`, f)) }),
}
