import { C, E, R, P, L, O, G, M, at, rot, flip, part, text, starPath, polar, times, edge, W, H, SUITS } from '../lib.mjs'
import { chunky as S } from '../suits.mjs'
const T = {
  spades: { bg: '#A9B3C9', lo: '#C2CADB', ink: '#1B2233', a: '#46557A' }, hearts: { bg: '#FFB9AC', lo: '#FFD5CB', ink: '#8E1424', a: '#D8443F' },
  diamonds: { bg: '#CBE7FF', lo: '#E6F4FF', ink: '#123F8F', a: '#2F6FD6' }, clubs: { bg: '#6FBE8C', lo: '#93D1A8', ink: '#06301F', a: '#13704A' }, stars: { bg: '#FFE27A', lo: '#FFF0B3', ink: '#5E3A00', a: '#E0912A' },
}
const sym = (s, x, y, z, f) => at(x, y, z / 100, P(S[s], f, `stroke="${f}" stroke-width="13" stroke-linejoin="round"`))
/** Head seen from the front, lit from the left: the shaded half draws the nose. */
export const head = (x, y, skin, shade, { w = 37, h = 50, lip = shade } = {}) =>
  P(`M${x - w} ${y - 14}C${x - w} ${y - h} ${x + w} ${y - h} ${x + w} ${y - 14}V${y + 8}C${x + w} ${y + 34} ${x + 14} ${y + h} ${x} ${y + h}C${x - 14} ${y + h} ${x - w} ${y + 34} ${x - w} ${y + 8}Z`, skin) +
  P(`M${x + 3} ${y - h + 10}C${x + 22} ${y - h + 8} ${x + w} ${y - 34} ${x + w} ${y - 14}V${y + 8}C${x + w} ${y + 34} ${x + 14} ${y + h} ${x} ${y + h}V${y + 20}L${x - 8} ${y + 13}Q${x} ${y} ${x + 3} ${y - 10}Z`, shade)
const eyes = (x, y, f, d = 16) => part('eyes', 'blink', x, y, 500, M(x, C(x - d, y, 3.6, f), L(`M${x - d - 7} ${y - 3}q6-5 13 0`, f, 2.6)))
const people = {
  spadesK: (t) => // head gardener with a pumpkin
    part('body', 'nod', 145, 340, 0, P('M52 350C50 270 84 234 145 232C206 234 240 270 238 350Z', '#2D4A3E') + P('M106 238L145 300L184 238L172 226H118Z', '#F2E6CF') + M(145, P('M88 246L104 238L116 350H92Z', '#B5642D'))) +
    part('head', 'wag', 145, 236, 0, head(145, 164, '#E9B48E', '#CF8F68') +
      P('M106 160C100 220 122 256 145 256C168 256 190 220 184 160C178 182 164 186 145 184C126 186 112 182 106 160Z', '#C6521F') + P('M124 186Q145 172 166 186Q145 196 124 186Z', '#A23F14') + L('M137 193q8 5 16 0', '#F2B9A0', 3) + eyes(145, 158, t.ink) + M(145, L('M119 144q9-6 18-1', '#A23F14', 5)) +
      P('M96 138C92 100 198 100 194 138Q145 122 96 138Z', '#46557A') + P('M92 140C110 122 180 122 198 140C180 146 110 146 92 140Z', t.ink)) +
    part('pumpkin', 'hop', 150, 330, 200, E(110, 318, 34, 36, '#E06F1F'), E(192, 318, 34, 36, '#E06F1F'), E(130, 316, 30, 40, '#F28A2E'), E(172, 316, 30, 40, '#F28A2E'), E(151, 316, 22, 42, '#FFA544'), P('M144 278C144 262 156 256 166 256L164 266C158 268 157 272 158 280Z', '#2F6B3F')) + M(151, E(76, 318, 13, 17, '#E9B48E', 20)),
  heartsQ: (t) => // baker with a cake
    part('body', 'nod', 145, 340, 0, P('M58 350C56 280 84 244 145 240C206 244 234 280 232 350Z', '#fff') + P('M112 244Q145 276 178 244L168 230H122Z', t.a) + M(145, P('M58 350C56 300 70 262 98 250L106 350Z', t.a))) +
    part('head', 'wag', 145, 236, 0, C(145, 92, 26, '#DDE0E6') + C(145, 92, 13, '#C2C7D1') + P('M98 176C88 110 120 100 145 100C170 100 202 110 192 176Q190 200 178 204H112Q100 200 98 176Z', '#DDE0E6') + head(145, 170, '#8A5636', '#6C3F25') + P('M106 158C104 116 134 118 146 118C160 118 188 118 184 158C172 150 160 140 146 124C134 140 118 152 106 158Z', '#EEF0F4') + eyes(145, 166, '#2A120A') + M(145, C(118, 186, 7, '#A0513F')) + L('M133 197q12 9 24 0', '#F2B9A0', 4) + M(145, C(103, 196, 5, '#FFD36B'))) +
    part('cake', 'hop', 145, 340, 200, R(94, 292, 102, 40, '#FFF3E2', 6), P('M90 296C90 280 200 280 200 296V304q-8 12-16 0q-8 14-18 0q-9 12-19 0q-9 14-19 0q-9 12-19 0q-9 10-19 0Z', '#F0718A'), P('M80 332H210L198 344H92Z', '#8E1424'), times(3, (i) => C(118 + i * 27, 280, 8, '#C81E32'))),
  starsJ: (t) => // young astronomer at the telescope, in profile
    part('body', 'nod', 120, 340, 0, P('M40 350C36 290 60 252 104 250C150 252 172 290 174 350Z', '#2B5D8C') + P('M66 350V292L88 350Z', '#234B72')) +
    part('head', 'wag', 104, 250, 0, P('M58 262C42 190 56 122 112 122C146 122 158 142 156 160L128 232C140 262 110 276 58 262Z', '#7A3FA0') + P('M112 142C138 138 156 150 157 170L168 192C170 197 164 199 159 199L158 214C157 224 146 226 136 224L122 238C104 220 98 160 112 142Z', '#D79A6C') + P('M62 256C76 222 96 226 122 238L130 252C112 276 80 274 62 256Z', '#613087') + part('eye', 'blink', 146, 174, 500, L('M140 175q7 5 12 0', t.ink, 3.4)) + L('M148 211q6 1 9-1', '#8A4A2C', 3)) +
    part('telescope', 'wag', 190, 210, 200, rot(-28, 176, 176, R(158, 164, 34, 18, t.ink, 4) + R(188, 158, 44, 30, '#C8452F', 3) + R(228, 151, 26, 44, '#E8604A', 4))) + L('M206 176L186 350M206 176L232 350', t.ink, 6) + part('star', 'pop', 206, 60, 300, sym('stars', 206, 60, 40, t.a)),
}
const objects = {
  diamonds: (t) => P('M-20-14H20L32 2L0 34L-32 2Z', '#2F6FD6') + P('M-20-14H20L32 2H-32Z', '#7DB4FF') + P('M-12 2L0-14L12 2L0 34Z', '#BFE0FF'),
  clubs: (t) => O(0, 0, 25, '#06301F', 18, '#FF7A4D') + C(0, 0, 4, '#06301F') + L('M-22-12A25 25 0 0 1-12-22', '#5b8d76', 3),
  spades: () => P('M-13-12Q0-20 13-12Q12 14 0 36Q-12 14-13-12Z', '#EF7B2C') + L('M-9 0h8M4 8h5M-5 16h6', '#B9521A', 3) + L('M0-16V-34M-3-16L-13-30M3-16L13-30', '#2F7A46', 6),
  hearts: () => O(0, 0, 18, '#D98B3A', 20) + O(0, 0, 18, '#F0718A', 13) + times(6, (i) => { const [x, y] = polar(0, 0, 18, i * 60); return C(x, y, 2.4, '#fff') }),
  stars: () => C(0, 0, 21, '#E8604A') + P('M-20-6Q0 6 20-6', 'none', 'stroke="#FFC0A0" stroke-width="5"') + rot(-20, 0, 0, P('M-19-6C-46 2-36 14 0 8C36 2 46-10 19-10', 'none', 'stroke="#5E3A00" stroke-width="5" stroke-linecap="round"')),
}
const spots = { 3: [[196, 90], [150, 190], [196, 290]], 5: [[196, 70], [130, 130], [196, 190], [130, 250], [196, 305]], 7: [[196, 62], [140, 112], [205, 152], [100, 196], [168, 220], [106, 296], [198, 300]] }
const grid = (r) => spots[r] || Array.from({ length: r }, (_, i) => [i % 2 ? 200 : 128, (r > 8 ? 60 : 80) + i * (250 / (r - 0.6))])
const FIVE = SUITS.map((s) => T[s].a)
const airmail = () => { let d = ['', '', '', '', '']; for (let i = 0; i < 40; i++) { const u = i * 32; const f = i % 5
    if (u < 330) d[f] += `M${u} 0H${u + 26}L${u + 12} 15H${u - 14}Z`
    if (u < 380) d[f] += `M0 ${u}L15 ${u - 14}V${u + 12}L0 ${u + 26}Z` } return d.map((x, i) => P(x, FIVE[i])).join('') }
export default {
  id: 'trades', name: 'Five Trades', idea: 'People at work: gardeners, bakers, jewelers, musicians, astronomers. Number cards count their wares.',
  symbol: (s, x, y, z) => sym(s, x, y, z, T[s].ink), ink: (s) => T[s].bg,
  face(s, r, { wild } = {}) {
    const t = T[s]
    return R(0, 0, W, H, wild ? '#fff' : t.bg) + (wild ? airmail() : C(148, 190, 100, t.lo) + edge(s, 9, t.a)) + (typeof r === 'number' ? grid(r).map(([x, y], i) => at(x, y, r > 7 ? 0.82 : 1.05, rot([-8, 6, 10, -5, 4][i % 5], 0, 0, objects[s](t)))).join('') : (people[s + r] || (() => sym(s, 146, 210, 130, t.a)))(t)) +
      (wild ? R(15, 15, 56, 124, t.ink, 8) : '') + text('trades', `${r}`, 42, 22, 54, wild ? '#fff' : t.ink, { max: 48, mid: 1 }) + sym(s, 42, 108, 42, wild ? '#fff' : t.ink)
  },
  compact(s, r, { wild } = {}) { const t = T[s]; return R(0, 0, W, H, wild ? t.ink : t.bg) + (wild ? times(5, (i) => R(i * 50, 0, 50, 34, T[SUITS[i]].bg)) : '') + text('trades', `${r}`, 125, 50, 130, wild ? '#fff' : t.ink, { max: 200, mid: 1 }) + sym(s, 125, 262, 116, wild ? '#fff' : t.ink) },
  joker: () => R(0, 0, W, H, '#fff') + airmail() + text('trades', 'J', 42, 24, 54, '#3B1D5E', { mid: 1 }) + part('spark', 'spin', 42, 108, 0, P(starPath(5, 24, 11, 42, 108), '#D8443F')) +
    part('body', 'nod', 145, 340, 0, P('M66 350C64 290 90 256 145 254C200 256 226 290 224 350Z', '#3B1D5E'), times(4, (i) => P(`M145 254L${145 + [-34, -12, 12, 34][i]} 292L${145 + [-12, 12, 34, 56][i] - 11} 254Z`, FIVE[i + 1]))) +
    part('head', 'wag', 145, 250, 0, head(145, 196, '#C98A5E', '#A96B42') + eyes(145, 192, '#2A120A') + L('M130 222q15 12 30 0', '#8E1424', 5) + P('M104 180C70 170 66 130 84 112C110 116 122 140 122 158Z', FIVE[1]) + P('M186 180C220 170 224 130 206 112C180 116 168 140 168 158Z', FIVE[2]) + P('M104 182C110 130 128 110 145 90C162 110 180 130 186 182Q145 160 104 182Z', FIVE[4]) + C(84, 110, 9, FIVE[3]) + C(206, 110, 9, FIVE[3]) + C(145, 88, 9, FIVE[3])),
  back: () => R(0, 0, W, H, '#3B1D5E') + times(5, (c) => times(7, (r) => { const s = SUITS[(c + r * 2) % 5]; return at(25 + c * 50, 25 + r * 50, 0.62, objects[s](T[s])) })),
}
