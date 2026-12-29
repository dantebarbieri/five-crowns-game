import { R, P, C, L, M, text, times, at, rot, part, edge, starPath, W, H, SUITS } from '../lib.mjs'
import { chunky as S } from '../suits.mjs'
const T = { spades: ['#D9D4C7', '#141414', '#FF5A2B'], hearts: ['#FF8F86', '#5A0716', '#FFFFFF'], diamonds: ['#0F4CC9', '#FFFFFF', '#FFD23C'], clubs: ['#0D3F2E', '#A9EFC0', '#FF8A5C'], stars: ['#FFD640', '#3A1D00', '#D2380F'] }
const sym = (s, x, y, z, f) => at(x, y, z / 100, P(S[s], f, `stroke="${f}" stroke-width="13" stroke-linejoin="round"`))
export default {
  id: 'letters', name: 'Type Case', idea: 'Poster lettering: the rank itself is the picture, wearing one small prop.',
  symbol: (s, x, y, z) => sym(s, x, y, z, ['#141414', '#B0202E', '#0F4CC9', '#0D5F40', '#9A5400'][SUITS.indexOf(s)]), ink: (s) => T[s][0],
  face(s, r, { wild } = {}) { const [p, k, a] = T[s], bg = wild ? k : p, ink = wild ? p : k, x = 152
    return R(0, 0, W, H, bg) + part('letter', 'nod', x, 340, 0, text('trades', `${r}`, x, 130, 206, ink, { max: 176, mid: 1 }), typeof r === 'number' ? sym(s, x, 90, 48, a) : r === 'K' ? P(`M${x - 60} 122L${x - 72} 66L${x - 30} 92L${x} 50L${x + 30} 92L${x + 72} 66L${x + 60} 122Z`, a) : r === 'Q' ? M(x, C(x - 20, 100, 22, a), C(x - 56, 116, 14, a)) : P(`M${x - 60} 122C${x - 40} 60 ${x + 50} 60 ${x + 60} 122ZM${x + 20} 90L${x + 76} 40L${x + 60} 100Z`, a)) + (wild ? times(5, (i) => R(0, i * 70, 12, 70, T[SUITS[i]][0])) : edge(s, 10, a)) + text('trades', `${r}`, 40, 18, 54, ink, { max: 48, mid: 1 }) + sym(s, 40, 104, 40, ink) },
  compact(s, r, { wild } = {}) { const [p, k] = T[s]; return R(0, 0, W, H, wild ? k : p) + text('trades', `${r}`, 125, 40, 134, wild ? p : k, { max: 200, mid: 1 }) + sym(s, 125, 262, 116, wild ? p : k) },
  joker: () => R(0, 0, W, H, '#141414') + text('trades', 'JOKER', 0, 0, 1, 'none') + rot(90, 0, 0, text('trades', 'JOKER', 24, -226, 128, '#FFD640', { max: 304 })) + text('trades', 'J', 40, 18, 54, '#fff', { mid: 1 }) + P(starPath(5, 22, 11, 40, 104), '#FF5A2B'),
  back: () => R(0, 0, W, H, '#FF5A2B') + times(6, (i) => text('trades', ['5', '8', 'K', 'Q', '3', 'J'][i], 65 + (i % 2) * 120, 18 + Math.floor(i / 2) * 110, 94, i % 3 ? '#141414' : '#fff', { max: 96, mid: 1 })),
}
