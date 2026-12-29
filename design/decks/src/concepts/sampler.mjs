import { R, P, G, text, times, W, H, SUITS } from '../lib.mjs'
// Everything sits on a 25 by 35 grid of stitches.
const T = { spades: ['#F1F1F4', '#20243A', '#7F88AD', '#C9A14A'], hearts: ['#C0243C', '#FFF1E6', '#FF9FA5', '#6E0C22'], diamonds: ['#2B5DB0', '#FFFFFF', '#8EC5FF', '#14295C'], clubs: ['#A8D5A0', '#12402C', '#3F8F5F', '#FFFFFF'], stars: ['#F7C945', '#4B2508', '#D9731F', '#FFFFFF'] }
const stitch = (rows, x, y, k, c) => { const d = {}; rows.forEach((row, j) => { for (let i = 0; i < row.length; i++) { const ch = row[i]; if (ch in c) d[ch] = (d[ch] || '') + `M${x + i * k + .6} ${y + j * k + .6}h${k - 1.2}v${k - 1.2}h${1.2 - k}z` } }); return Object.entries(d).map(([ch, p]) => P(p, c[ch])).join('') }
const mir = (rows) => rows.map((r) => r + [...r.slice(0, -1)].reverse().join(''))
const SY = { spades: mir(['...#', '..##', '.###', '####', '####', '#.##', '...#', '..##']), hearts: mir(['.##.', '####', '####', '####', '.###', '..##', '...#']), diamonds: mir(['...#', '..##', '.###', '####', '.###', '..##', '...#']), clubs: mir(['..##', '..##', '..##', '##.#', '####', '##.#', '...#', '..##']), stars: mir(['...#', '...#', '####', '.###', '..##', '.###', '.#..']) }
const sym = (s, x, y, z, f) => { const k = z / 8; return stitch(SY[s], x - 3.5 * k, y - (SY[s].length / 2) * k, k, { '#': f }) }
const king = mir(['..........', '...y....y.', '...yy..yyy', '...yyyyyyy', '...yryyryy', '...yyyyyyy', '...hhhhhhh', '...hsssss.', '...hssssss', '...hsksss.', '...hsssss.', '...hhssss.', '...hhhhhhh', '...hhhhrrr', '....hhhhhh', '.....hhhhh', '..aaaahhhh', '.aaabbaahh', 'aaabaabaaa', 'aababbabaa', 'aabaaabaaa', 'aaabaabaaa', 'aaaabbaaaa', 'aaaaaaaaaa'].map((r) => r.slice(0, 9) + 's'.slice(0, 0) + r[9]))
export default {
  id: 'sampler', name: 'Sampler', idea: 'A cross-stitch sampler: every picture is made from square stitches on one grid.',
  symbol: (s, x, y, z) => sym(s, x, y, z, ['#20243A', '#C0243C', '#2B5DB0', '#12402C', '#B5690F'][SUITS.indexOf(s)]), ink: (s) => T[s][0],
  face(s, r, { wild } = {}) { const [p, k, a, b] = T[s]; const bg = wild ? '#fff' : p, ink = wild ? (['#20243A', '#C0243C', '#2B5DB0', '#12402C', '#8A5200'][SUITS.indexOf(s)]) : k
    const border = (j) => stitch([times(25, (i) => ((i + j) % 4 < 2 ? 'a' : 'b'))], 0, j * 10, 10, { a, b })
    return R(0, 0, W, H, bg) + (wild ? times(35, (j) => R(0.6, j * 10 + .6, 8.8, 8.8, ['#20243A', '#C0243C', '#2B5DB0', '#3F8F5F', '#F7C945'][Math.floor(j / 7)])) : '') + border(33) + border(34) + text('flags', `${r}`, 41, 18, 58, ink, { max: 48, mid: 1 }) + sym(s, 41, 106, 44, ink) +
      (typeof r === 'number' ? times(r, (i) => sym(s, r > 6 ? 100 + (i % 3) * 52 : 116 + (i % 2) * 72, (r > 6 ? 70 : 84) + Math.floor(i / (r > 6 ? 3 : 2)) * (r > 9 ? 70 : 88), 44, i % 2 && !wild ? a : ink)) : stitch(king, 55, 86, 10, { y: s === 'stars' ? b : '#E8B93C', r: s === 'hearts' ? b : '#C0243C', h: r === 'K' ? a : r === 'Q' ? '#5A2E1A' : '#2A2230', s: r === 'Q' ? '#A5694A' : '#EDC09A', k: '#20243A', a: k, b: a })) },
  compact(s, r, { wild } = {}) { const [p, k] = T[s]; return R(0, 0, W, H, wild ? '#fff' : p) + text('flags', `${r}`, 125, 40, 134, wild && k[1] === 'F' ? p : k, { max: 190, mid: 1 }) + sym(s, 125, 260, 120, wild && k[1] === 'F' ? p : k) },
  joker() { return this.face('hearts', 'J', { wild: 1 }) },
  back: () => R(0, 0, W, H, '#2B5DB0') + times(12, (i) => sym(['hearts', 'stars'][i % 2], 45 + (i % 3) * 80, 45 + Math.floor(i / 3) * 87, 60, i % 2 ? '#F7C945' : '#FFF1E6')),
}
