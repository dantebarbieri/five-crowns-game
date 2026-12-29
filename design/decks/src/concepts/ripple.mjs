import { R, P, C, L, text, times, at, part, starPath, W, H, SUITS } from '../lib.mjs'
import { geometric as S } from '../suits.mjs'
// Op art: one outline, echoed until it leaves the card.
const T = { spades: ['#FFFFFF', '#111111'], hearts: ['#FF4B3E', '#FFFFFF', '#5B0008'], diamonds: ['#0A2A8C', '#79C6FF', '#FFFFFF'], clubs: ['#0B5B3C', '#7CE0A6', '#FFFFFF'], stars: ['#FFD21F', '#E24A00', '#2B1400'] }
const crown = { K: 'M-62 60L-74-36L-38 2L0-66L38 2L74-36L62 60Z', Q: 'M-60 50A60 60 0 1 1 60 50ZM-40-40L0-74L40-40Z', J: 'M-60 50C-70-10-40-40 0-40C40-40 70-10 60 50ZM0-40L34-78L20-36Z' }
const sym = (s, x, y, z, f) => at(x, y, z / 100, P(S[s], f))
const echo = (d, x, y, z, a, b, m) => at(x, y, z, times(m, (i) => P(d, i === m - 1 ? a : 'none', `stroke="${i % 2 ? a : b}" stroke-width="${(m - i) * 22 - 11}" stroke-linejoin="round"`)))
export default {
  id: 'ripple', name: 'Ripple', idea: 'Op art: each symbol sends out rings until they leave the card.',
  symbol: (s, x, y, z) => sym(s, x, y, z, ['#111', '#D3231F', '#0A2A8C', '#0B5B3C', '#B24400'][SUITS.indexOf(s)]), ink: (s) => T[s][0],
  face(s, r, { wild } = {}) { const [a, b, c] = T[s], ink = c || b
    return R(0, 0, W, H, a) + (typeof r === 'number' ? times(r, (i) => { const x = i % 2 ? 200 : 128, y = 50 + i * (260 / (r - 1)); return echo(S[s], x, y, 0.36, a, b, 4) + sym(s, x, y, 34, ink) }) : echo(crown[r], 146, 210, 0.8, a, b, 13) + at(146, 210, 0.8, P(crown[r], ink))) + R(0, 0, 70, 142, wild ? '#fff' : a) + (wild ? times(5, (i) => R(0, 142 + i * 42, 70, 42, T[SUITS[i]][i ? 0 : 1])) : '') + text('flags', `${r}`, 38, 16, 62, wild && s !== 'spades' ? '#111' : ink, { max: 50, mid: 1 }) + sym(s, 38, 108, 46, wild ? '#111' : ink) },
  compact(s, r) { const [a, b, c] = T[s]; return R(0, 0, W, H, a) + text('flags', `${r}`, 125, 40, 134, c || b, { max: 190, mid: 1 }) + sym(s, 125, 262, 120, c || b) },
  joker: () => R(0, 0, W, H, '#fff') + times(10, (i) => P(starPath(5, 250 - i * 25, 125 - i * 12.5, 146, 200), ['#111', '#FF4B3E', '#0A2A8C', '#7CE0A6', '#FFD21F'][i % 5])) + R(0, 0, 70, 142, '#fff') + text('flags', 'J', 38, 16, 62, '#111', { mid: 1 }) + P(starPath(5, 24, 11, 38, 110), '#111'),
  back: () => R(0, 0, W, H, '#fff') + times(12, (i) => C(125, 175, 220 - i * 18, i % 2 ? '#fff' : '#111')),
}
