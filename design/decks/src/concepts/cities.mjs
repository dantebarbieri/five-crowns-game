import { C, E, R, P, L, O, G, M, at, rot, part, text, starPath, polar, times, edge, W, H, SUITS } from '../lib.mjs'
import { geometric as S } from '../suits.mjs'
// Buildings at dusk, all windows lit.
const T = {
  spades: { bg: '#2A2D45', far: '#363A57', a: '#6F76A3', b: '#4A5078', c: '#1A1C2E', ink: '#fff', w: '#FFD36B' }, hearts: { bg: '#B8304A', far: '#C8465C', a: '#FFC7B8', b: '#F08A86', c: '#5E1030', ink: '#fff', w: '#FFE9A8' },
  diamonds: { bg: '#7CC4F2', far: '#97D1F5', a: '#FFFFFF', b: '#2F62B5', c: '#0E2A5E', ink: '#0B2352', w: '#FFE27A' }, clubs: { bg: '#1E7A57', far: '#2C8C68', a: '#BFE8C6', b: '#7CC39A', c: '#0A3B2B', ink: '#fff', w: '#FFDF7A' }, stars: { bg: '#FFC445', far: '#FFD26E', a: '#FFF3D6', b: '#E2742B', c: '#6B2A12', ink: '#4A1D08', w: '#FFFFFF' },
}
const sym = (s, x, y, z, f) => at(x, y, z / 100, P(S[s], f))
const win = (x, y, w, h, f) => P(`M${x - w / 2} ${y}V${y - h + w / 2}A${w / 2} ${w / 2} 0 0 1 ${x + w / 2} ${y - h + w / 2}V${y}Z`, f)
const spire = (x, y, w, h, f) => P(`M${x - w / 2} ${y}L${x} ${y - h}L${x + w / 2} ${y}Z`, f)
const B = {
  spadesK: (t) => M(146, spire(80, 190, 40, 70, t.c), R(62, 190, 36, 160, t.b), win(80, 236, 12, 30, t.w), win(80, 290, 12, 30, t.w), spire(112, 210, 22, 90, t.a)) + spire(146, 150, 62, 118, t.c) + R(117, 150, 58, 200, t.a) + L('M146 32V18', t.w, 4) + part('rose window', 'spin', 146, 188, 0, C(146, 188, 20, t.w), times(6, (i) => { const [x, y] = polar(146, 188, 11, i * 60); return C(x, y, 5.5, t.c) })) + win(146, 350, 34, 76, t.c) + win(146, 350, 20, 60, t.w) + M(146, win(131, 254, 11, 28, t.w)) + win(146, 254, 11, 34, t.w),
  heartsQ: (t) => { const dome = (x, y, w, f) => P(`M${x - w / 2} ${y}C${x - w * .72} ${y - w * .5} ${x - w * .2} ${y - w * .7} ${x} ${y - w * 1.05}C${x + w * .2} ${y - w * .7} ${x + w * .72} ${y - w * .5} ${x + w / 2} ${y}Z`, f); return M(146, R(56, 170, 22, 180, t.a), dome(67, 170, 24, t.b), R(52, 204, 30, 6, t.b), R(52, 256, 30, 6, t.b)) + R(84, 240, 124, 110, t.a) + dome(146, 232, 96, t.b) + L('M146 132V112', t.w, 4) + sym('hearts', 146, 104, 24, t.w) + R(80, 230, 132, 12, t.c) + M(146, win(104, 296, 20, 34, t.c), win(104, 296, 12, 28, t.w)) + win(146, 350, 44, 90, t.c) + win(146, 350, 30, 76, t.w) },
  starsJ: (t) => P('M96 350L116 170H168L188 350Z', t.a) + P('M112 206H172L176 242H108ZM104 278H180L184 314H100Z', t.b) + R(106, 158, 72, 12, t.c, 3) + R(120, 116, 44, 42, t.w) + L('M131 116V158M153 116V158', t.c, 4) + P('M112 118Q142 78 172 118Z', t.c) + part('beam', 'glow', 142, 136, 0, P('M168 128L250 92V172L168 146Z', '#FFFBE0')) + C(142, 90, 6, t.c) + P('M40 350Q142 316 250 350Z', t.c),
}
export default {
  id: 'cities', name: 'Lamplight', idea: 'Every card is a building at dusk; number cards are tenements with that many lit windows.',
  symbol: (s, x, y, z) => sym(s, x, y, z, { spades: '#1A1C2E', hearts: '#B8304A', diamonds: '#2F62B5', clubs: '#1E7A57', stars: '#B0560F' }[s]), ink: (s) => T[s].bg,
  face(s, r, { wild } = {}) {
    const t = T[s], i = typeof r === 'number' && r
    const cols = i > 8 ? 3 : 2, rows = Math.ceil((i || 1) / cols), top = 342 - rows * (i > 6 ? 56 : 66), bw = 150
    return R(0, 0, W, H, wild ? '#120C2C' : t.bg) + (wild ? times(5, (k) => P(`M0 ${40 + k * 26}Q125 ${-40 + k * 26} 250 ${40 + k * 26}V${66 + k * 26}Q125 ${-14 + k * 26} 0 ${66 + k * 26}Z`, ['#D7DBF5', '#F2647C', '#7CC4F2', '#5FD39A', '#FFC445'][k])) : P('M20 350V250H60V210H90V270H130V350ZM190 350V180H230V350Z', t.far)) +
      (i ? R(146 - bw / 2, top - 10, bw, 360 - top, t.a) + P(`M${146 - bw / 2 - 8} ${top - 10}L${146 - bw / 2 + 14} ${top - 44}H${146 + bw / 2 - 14}L${146 + bw / 2 + 8} ${top - 10}Z`, t.c) + times(i, (k) => { const row = Math.floor(k / cols), last = row === rows - 1 && i % cols ? i % cols : cols, x = 146 + ((k % cols) - (last - 1) / 2) * (bw / (cols + 0.1)), y = top + 27 + row * (i > 6 ? 56 : 66); return R(x - 19, y - 23, 38, 46, t.c, 3) + sym(s, x, y, 30, t.w) }) : (B[s + r] || (() => ''))(t)) +
      (wild ? R(10, 10, 60, 124, '#fff', 8) : edge(s, 9, t.b)) + text('flags', `${r}`, 40, 18, 58, wild ? t.c : t.ink, { max: 48, mid: 1 }) + sym(s, 40, 106, 44, wild ? t.c : t.ink)
  },
  compact(s, r, { wild } = {}) { const t = T[s]; return R(0, 0, W, H, wild ? '#fff' : t.bg) + text('flags', `${r}`, 125, 40, 134, wild ? t.c : t.ink, { max: 190, mid: 1 }) + sym(s, 125, 262, 120, wild ? t.c : t.ink) },
  joker: () => R(0, 0, W, H, '#120C2C') + text('flags', 'J', 40, 18, 58, '#fff', { max: 48, mid: 1 }) + P(starPath(5, 22, 10, 40, 104), '#FFC445') + part('wheel', 'spin', 146, 196, 0, O(146, 196, 88, '#F2647C', 6) + O(146, 196, 60, '#7CC4F2', 4) + times(10, (i) => { const [x, y] = polar(146, 196, 88, i * 36); return L(`M146 196L${x} ${y}`, '#8a86b8', 3) + C(x, y, 12, ['#fff', '#F2647C', '#7CC4F2', '#5FD39A', '#FFC445'][i % 5]) })) + L('M146 196L96 350M146 196L196 350', '#fff', 7) + C(146, 196, 12, '#fff'),
  back: () => R(0, 0, W, H, '#2A2D45') + times(7, (r) => times(5, (c) => R(8 + c * 48 + 7, 8 + r * 48 + 5, 28, 36, (c * 7 + r * 3) % 4 ? '#3B3F5E' : '#FFD36B', 2))),
}
