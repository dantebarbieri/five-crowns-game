import { C, E, R, P, L, O, G, M, at, rot, flip, part, text, starPath, polar, times, edge, W, H, SUITS } from '../lib.mjs'
import { engraved as S } from '../suits.mjs'

const T = {
  spades: { bg: '#11131F', lo: '#232842', ink: '#E9ECF8', a: '#AEB7D6', b: '#5D6890', c: '#F2C879' },
  hearts: { bg: '#6E1034', lo: '#8C1C44', ink: '#FFD3CC', a: '#FF9C94', b: '#E2556A', c: '#FFE3B0' },
  diamonds: { bg: '#1B4E9B', lo: '#2C64B8', ink: '#E2F4FF', a: '#9AD4FF', b: '#4B8FE0', c: '#FFD98A' },
  clubs: { bg: '#8FC9A4', lo: '#7BBB93', ink: '#0B3B2B', a: '#0F5A40', b: '#2F8560', c: '#FFF3CF' },
  stars: { bg: '#FFD978', lo: '#FFCB52', ink: '#5A2A06', a: '#B8560C', b: '#E8892B', c: '#FFF8E4' },
}
const sym = (s, x, y, size, f) => at(x, y, size / 104, P(S[s], f, 'fill-rule="evenodd"'))
const eye = (x, y, r, iris, dark) => C(x, y, r, iris) + C(x, y, r * 0.55, dark) + C(x + r * 0.2, y - r * 0.22, r * 0.17, '#fff')

const animals = {
  spadesK: (t) => // owl
    part('body', 'nod', 140, 330, 0,
      P('M66 350C56 270 66 190 140 186C214 190 224 270 214 350Z', t.b) +
      P('M96 350C90 290 100 236 140 232C180 236 190 290 184 350Z', t.a) +
      times(4, (r) => times(4 - (r % 2), (i) => P(`M${104 + i * 20 + (r % 2) * 10} ${258 + r * 22}q8 12 16 0`, 'none', `stroke="${t.b}" stroke-width="4" stroke-linecap="round"`))) +
      M(140, part('wing', 'flap', 66, 240, 100, P('M70 226C40 260 44 320 66 350H92C80 310 84 262 98 226Z', t.lo), L('M62 270q10 8 20 4M60 296q12 8 22 2M66 322q10 6 18 0', t.a, 3)))) +
    part('head', 'wag', 140, 200, 150,
      P('M74 104L102 124Q140 112 178 124L206 104C214 150 206 214 140 224C74 214 66 150 74 104Z', t.a) +
      P('M84 116L104 132Q122 128 140 150Q158 128 176 132L196 116C192 134 176 140 140 178C104 140 88 134 84 116Z', t.b) +
      M(140, C(110, 164, 27, t.ink), part('eye', 'blink', 110, 164, 600, eye(110, 164, 18, t.c, t.bg))) + P('M140 168L151 184L140 202L129 184Z', t.c) + P('M112 84L124 104L140 78L156 104L168 84L164 118Q140 108 116 118Z', t.c)),
  heartsQ: (t) => // flamingo
    L('M150 262V340M168 262V300L150 318', t.b, 5) +
    part('body', 'nod', 160, 270, 0, P('M92 232C96 190 150 180 186 200C216 216 232 246 236 268C200 282 100 286 92 232Z', t.a), part('wing', 'wag', 130, 225, 100, P('M116 228C124 204 170 202 194 220C212 234 220 250 222 260C180 266 124 262 116 228Z', t.b), L('M150 224q26 4 46 24M136 234q26 4 46 18', t.ink, 3))) +
    part('neck', 'wag', 104, 236, 100, L('M104 238C70 200 156 170 146 122C142 98 112 96 104 114', t.a, 18) + C(110, 116, 18, t.a) + P('M94 110C78 116 74 134 84 148C90 138 98 132 106 130Z', t.ink) + P('M79 132C78 140 80 144 84 148C88 141 92 137 96 135Z', t.bg) + C(112, 112, 4, t.bg) + P('M106 92L104 74L114 84L122 70L128 84L138 78L132 98Z', t.c)),
  starsJ: (t) => // hare
    part('body', 'nod', 150, 340, 0, P('M92 350C80 290 104 240 146 236C196 240 214 296 206 350Z', t.b), P('M118 350C112 306 124 276 146 274C168 276 180 306 174 350Z', t.c)) +
    part('left ear', 'wag', 124, 170, 0, P('M130 172C104 150 92 96 104 62C126 84 140 130 142 168Z', t.b), P('M128 158C114 138 106 106 109 82C122 102 132 132 134 158Z', t.c)) +
    part('right ear', 'wag', 160, 170, 120, P('M150 172C152 130 170 88 194 74C200 108 188 154 166 176Z', t.b), P('M158 162C162 132 174 106 188 94C188 120 178 148 166 166Z', t.c)) +
    P('M96 208C96 172 120 154 146 154C174 154 198 172 198 208C198 244 172 260 147 260C120 260 96 244 96 208Z', t.b) + P('M147 200C132 206 118 222 122 240C132 256 162 256 172 240C176 222 162 206 147 200Z', t.c) +
    M(147, part('eye', 'blink', 118, 202, 500, C(118, 202, 9, t.ink), C(121, 199, 2.5, '#fff'))) + P('M139 222h16l-8 9Z', t.ink) + L('M147 231v8M147 239q-7 7-14 2M147 239q7 7 14 2', t.ink, 3),
}
const sky = (t) => times(9, (i) => C([100, 150, 205, 226, 90, 232, 70, 210, 120][i], [40, 26, 44, 92, 84, 160, 190, 128, 64][i], [2, 1.5, 2.5, 1.5, 1.5, 2, 1.5, 1.8, 1.2][i], t.ink))
const figures = {
  7: [[[96, 150], [128, 128], [160, 140], [188, 166], [180, 210], [222, 206], [226, 162]], '0-1-2-3-4-5-6-3'],
  5: [[[150, 90], [204, 160], [150, 250], [98, 160], [176, 316]], '0-1-2-3-0-2-4 1-3'],
}
function number(s, r, t) {
  const [pts, path] = figures[r] || [Array.from({ length: r }, (_, i) => [140 + (i % 2 ? 48 : -44) * (1 - 0.1 * (i % 3)), 92 + i * (226 / (r - 1))]), Array.from({ length: r }, (_, i) => i).join('-')]
  const d = path.split(' ').map((c) => 'M' + c.split('-').map((i) => pts[i].join(' ')).join('L')).join('')
  return P(d, t.lo) + L(d, t.b, 3, 'stroke-dasharray="1 8"') + pts.map(([x, y]) => C(x, y, 22, t.bg) + sym(s, x, y, r > 7 ? 36 : 42, t.ink)).join('')
}
const MOON = '#FFFBEA'
const dark = { spades: '#11131F', hearts: '#8C0F3A', diamonds: '#174387', clubs: '#0B4A34', stars: '#7A3D05' }

export default {
  id: 'nocturne', name: 'Nocturne', idea: 'Night animals under five skies, from midnight to dawn; number cards are constellations.',
  symbol: (s, x, y, z) => sym(s, x, y, z, dark[s]), ink: (s) => T[s].bg,
  face(s, r, { wild } = {}) {
    const t = T[s]
    return R(0, 0, W, H, t.bg) + sky(t) + (wild ? C(146, 176, 98, MOON) : C(146, 176, 98, t.lo)) +
      (typeof r === 'number' ? number(s, r, wild ? { ...t, ink: dark[s], bg: MOON, lo: '#F3E4B4' } : t) : (animals[s + r] || (() => sym(s, 146, 200, 140, t.a)))(t)) +
      (wild ? R(0, 0, 68, H, MOON) + R(68, 0, 4, H, '#E9B949') : edge(s, 9, t.b)) +
      text('night', `${r}`, 40, 18, 56, wild ? dark[s] : t.ink, { max: 50, mid: 1 }) + sym(s, 40, 108, 48, wild ? dark[s] : t.ink) + (wild ? rot(90, 36, 240, text('night', 'WILD', -20, 226, 26, dark[s])) : '')
  },
  compact(s, r, { wild } = {}) {
    const t = wild ? { bg: MOON, ink: dark[s] } : T[s]
    return R(0, 0, W, H, t.bg) + (wild ? `<rect x="9" y="9" width="232" height="332" rx="12" fill="none" stroke="#E9B949" stroke-width="18"/>` : '') + text('night', `${r}`, 125, 36, 130, t.ink, { max: 196, mid: 1 }) + sym(s, 125, 254, 130, t.ink)
  },
  joker() { // octopus juggling the five suits
    const pal = ['#E9ECF8', '#FF8F8A', '#8CCBFF', '#8FD9AC', '#FFD15C'], v = '#B79BFF', vd = '#7A5BD0'
    return R(0, 0, W, H, '#1E1440') + sky({ ink: '#CBBEFF' }) + text('night', 'J', 40, 18, 56, '#F1ECFF', { mid: 1 }) + part('eye spot', 'spin', 40, 110, 0, P(starPath(8, 24, 10, 40, 110), '#F1ECFF')) +
      part('arms', 'wag', 145, 260, 0, M(145, L('M120 262C90 290 60 270 66 236', vd, 16), L('M128 274C100 330 50 330 40 296', v, 16), L('M138 280C136 320 110 344 84 340', vd, 16))) +
      part('head', 'hop', 145, 250, 0, P('M88 214C84 150 112 118 145 118C178 118 206 150 202 214C200 250 178 284 145 284C112 284 90 250 88 214Z', v), M(145, part('eye', 'blink', 122, 226, 500, eye(122, 226, 15, '#FFF6D8', '#1E1440'))), L('M134 252q11 9 22 0', '#1E1440', 4), M(145, C(112, 160, 8, vd), C(128, 142, 5, vd), C(108, 184, 5, vd))) +
      SUITS.map((s, i) => { const [x, y] = polar(145, 206, 118, -150 + i * 30); return part(`${s} ball`, 'hop', x, y, i * 100, sym(s, x + (i === 0 ? 8 : 0), y, 38, pal[i])) }).join('')
  },
  back: () => R(0, 0, W, H, '#151a35') + `<rect x="12" y="12" width="226" height="326" rx="8" fill="none" stroke="#C9A95A" stroke-width="3"/>` + times(8, (i) => O(125, 175, 20 + i * 24, i % 2 ? '#2C3566' : '#46528F', 3).replace('/>', ' stroke-dasharray="2 9" stroke-linecap="round"/>')) + C(125, 175, 60, '#F4E4B0') + C(146, 164, 54, '#151a35') + P(starPath(8, 20, 9, 150, 172), '#F4E4B0'),
}
