// Pages for the review images: node src/sheets.mjs OUT_DIR, then photograph each page.
import { writeFileSync, readFileSync } from 'node:fs'
import { SUITS, RANKS } from './lib.mjs'
import decks from './decks/index.mjs'
import { SIMS } from './check.mjs'
import { svg, base } from './sheet.mjs'
const out = process.argv[2]
const page = (name, css, body) => writeFileSync(`${out}/${name}.html`, `<meta charset="utf-8"><style>${base}.r{display:flex;gap:10px;align-items:flex-end}h1{margin:0;font-size:30px}h2{margin:0;font-size:20px}p{margin:2px 0 0;color:#555}${css}</style>${body}`)
const jk = (d, w) => svg(d.joker(), w), f = (d, s, r, w, o) => svg(d.face(s, r, o), w)

for (const d of decks) {
  const w = 176
  const nums = [3, 5, 6, 8, 10], wilds = [['spades', 7], ['hearts', 9], ['diamonds', 'Q'], ['clubs', 'J'], ['stars', 4]]
  page(`overview-${d.id}`, `body{width:1180px;padding:24px;background:#efece5;color:#222}.g{display:grid;grid-template-columns:repeat(6,176px);gap:14px 14px;margin-top:14px}h2{margin-top:26px}`,
    `<h1>${d.name}</h1><p>${d.idea}</p><div class="g">${SUITS.map((s) => ['J', 'Q', 'K'].map((r) => f(d, s, r, w)).join('')).join('')}${jk(d, w)}${svg(d.back(), w)}${f(d, 'hearts', 'K', w, { wild: 1 })}</div>
    <h2>Number cards</h2><div class="r" style="margin-top:12px;gap:8px;flex-wrap:wrap">${SUITS.map((s, i) => [nums[i], nums[(i + 2) % 5]].map((r) => f(d, s, r, 105)).join('')).join('')}</div>
    <h2>Wild</h2><div class="r" style="margin-top:12px;gap:14px">${wilds.map(([s, r]) => f(d, s, r, w, { wild: 1 })).join('')}${jk(d, w)}</div>
    <h2>Real sizes: 96, 64, and the small form at 40 pixels</h2><div class="r" style="margin-top:12px;gap:8px">${[['spades', 'Q'], ['hearts', 7], ['diamonds', 'J'], ['clubs', 10, 1], ['stars', 'K']].map(([s, r, x]) => f(d, s, r, 96, { wild: x })).join('')}${[['spades', 9], ['hearts', 'Q'], ['diamonds', 6], ['stars', 8, 1]].map(([s, r, x]) => f(d, s, r, 64, { wild: x })).join('')}${[['spades', 'K'], ['hearts', 10], ['diamonds', 'Q'], ['clubs', 4], ['stars', 9]].map(([s, r]) => svg(d.compact(s, r), 40)).join('')}${svg(d.compact('hearts', 5, { wild: 1 }), 40)}${svg(d.jokerCompact(), 40)}</div>`)

  const phone = (name, dark, round, wild, rows, top, count) => {
    const show = ([s, r]) => (s === 'joker' ? jk(d, 96) : f(d, s, r, 96, { wild: r === wild }))
    const gap = rows[0].length > 5 ? -((96 * rows[0].length - 370) / (rows[0].length - 1)) : -((96 * 5 - 370) / 4)
    page(name, `body{width:390px;height:844px;overflow:hidden;background:${dark ? '#17382f' : '#e6e0d3'};color:${dark ? '#f3f1ea' : '#222'}}.top{padding:18px 16px 10px;display:flex;justify-content:space-between;font-size:15px}.op{display:flex;justify-content:space-around;padding:14px 8px}.op div{text-align:center;font-size:13px}.op .f{display:flex;justify-content:center;margin-bottom:6px}.op .card{margin-right:-28px}.op .card:last-child{margin:0}.piles{display:flex;gap:26px;justify-content:center;margin:58px 0 0}.piles div{text-align:center;font-size:14px}.piles .card{margin-bottom:8px}.hand{position:absolute;bottom:26px;left:10px;width:370px}.hand div{display:flex}.hand div+div{margin-top:-48px;position:relative}.hand .card{margin-right:${gap.toFixed(2)}px}.hand .card:last-child{margin:0}.you{position:absolute;left:12px;right:12px;bottom:${rows.length > 1 ? 262 : 174}px;display:flex;justify-content:space-between;font-size:15px}`,
      `<div class="top"><b>Round ${round}</b><span>${{ K: 'Kings', 5: '5s' }[wild]} are wild</span></div><div class="op">${['Maya', 'Theo', 'Inez'].map((n) => `<div><span class="f">${Array(4).fill(svg(d.back(), 40)).join('')}</span>${n}, ${count} cards</div>`).join('')}</div><div class="piles"><div>${svg(d.back(), 96)}<br>Deck</div><div>${show(top)}<br>Discards</div></div><div class="you"><b>Your turn</b><span>${rows.flat().length > count ? 'Choose a card to discard' : 'Take a card'}</span></div><div class="hand">${rows.map((r) => `<div>${r.map(show).join('')}</div>`).join('')}</div>`)
  }
  phone(`phone-14-${d.id}`, true, 11, 'K', [[['spades', 8], ['spades', 9], ['spades', 10], ['clubs', 'K'], ['hearts', 5], ['hearts', 'J'], ['hearts', 'Q']], [['joker'], ['diamonds', 6], ['diamonds', 7], ['stars', 'K'], ['clubs', 9], ['stars', 10], ['stars', 'J']]], ['clubs', 'Q'], 13)
  phone(`phone-5-${d.id}`, false, 3, 5, [[['hearts', 'Q'], ['clubs', 'J'], ['diamonds', 5], ['spades', 'K'], ['stars', 8]]], ['diamonds', 9], 5)

  const strips = (o, w = 96) => ['7', 'Q', '10'].map((r) => SUITS.map((s) => `<i>${svg(d.face(s, isNaN(r) ? r : +r, o), w)}</i>`).join('')).join('<b></b>')
  page(`suits-${d.id}`, `body{width:1290px;padding:24px;background:#f4f2ec;color:#222}i{display:inline-block;width:25px;height:134px;overflow:hidden}i .card{border-radius:6px 0 0 6px;box-shadow:none}b{display:inline-block;width:14px}.s{display:grid;grid-template-columns:130px auto auto auto;gap:14px 26px;align-items:center;margin-top:18px}.s span{white-space:nowrap}.fan{display:flex}.fan .card{margin-right:-71px}.fan .card:last-child{margin:0}.big{display:flex;gap:22px;margin-top:16px;align-items:end}.big div{text-align:center;font-size:14px}`,
    `<svg width="0" height="0" style="position:absolute">${Object.entries(SIMS).map(([n, m]) => `<filter id="${n}" color-interpolation-filters="linearRGB"><feColorMatrix values="${[0, 1, 2].map((i) => m.slice(i * 3, i * 3 + 3).join(' ') + ' 0 0').join(' ')} 0 0 0 1 0"/></filter>`).join('')}</svg>
    <h1>${d.name}: telling the suits apart</h1><p>Only the left 25 pixels of a 96 pixel card, at real size, as in a crowded hand.</p>
    <div class="big">${SUITS.map((s) => `<div><i style="width:62px;height:336px">${svg(d.face(s, 8), 240)}</i><br>${s}</div>`).join('')}<div><svg width="560" height="112" viewBox="0 0 560 112" style="background:#fff;border-radius:8px">${SUITS.map((s, i) => d.symbol(s, 60 + i * 110, 56, 88)).join('')}</svg><br>&nbsp;</div></div>
    <div class="s"><span></span><span>7, Q and 10</span><span>The same, wild</span><span>In a hand</span>${Object.keys(SIMS).map((n) => `<span>${n[0].toUpperCase() + n.slice(1)}</span><span style="filter:url(#${n})">${strips({})}</span><span style="filter:url(#${n})">${strips({ wild: 1 })}</span><span class="fan" style="filter:url(#${n})">${[['spades', 4], ['clubs', 4], ['hearts', 9], ['diamonds', 9], ['stars', 9, 1], ['spades', 'J']].map(([s, r, x]) => f(d, s, r, 96, { wild: x })).join('')}</span>`).join('')}</div>`)
}
const same = (d, w) => [f(d, 'spades', 'K', w), f(d, 'hearts', 'Q', w), f(d, 'stars', 'J', w), f(d, 'clubs', 'Q', w), f(d, 'diamonds', 7, w), f(d, 'hearts', 5, w, { wild: 1 }), f(d, 'diamonds', 'K', w, { wild: 1 }), jk(d, w), svg(d.back(), w)].join('')
page('compare', `body{width:1640px;padding:24px;background:#efece5;color:#222}section{margin-bottom:26px}.r{margin-top:10px}`, decks.map((d) => `<section><h1>${d.name}</h1><p>${d.idea}</p><div class="r">${same(d, 168)}</div></section>`).join(''))

// ---- the nine first concepts ----------------------------------------------------------------
const CONCEPTS = [
  ['nocturne', 'Kept', 'Most beautiful of the nine, a new animal on every court, and the full moon makes a clear wild.', [9, 9, 10, 9, 9, 10]],
  ['trades', 'Kept', 'The warmest, and the only one where all 55 cards show a different thing. The suits needed stronger grounds.', [9, 8, 10, 7, 9, 9]],
  ['cities', 'Kept', 'As strong as the others, so a fourth was added. Lit windows suit it well. Became Lamplight.', [9, 9, 9, 8, 9, 9]],
  ['regalia', 'Kept', 'The bold, minimal one, and the easiest to read across a table. Pictures are less personal.', [8, 7, 8, 10, 10, 8]],
  ['ripple', 'Dropped', 'Striking alone, but fourteen of them shimmer, and courts differ only by outline.', [8, 8, 4, 8, 7, 6]],
  ['herbarium', 'Dropped', 'A lovely idea: the suits are leaves. Plants look too alike to give fifteen courts a character.', [7, 8, 6, 8, 7, 7]],
  ['clockwork', 'Dropped', 'Would animate very well, but reads as a children’s game. Gears repeat on every number card.', [6, 6, 8, 7, 8, 10]],
  ['letters', 'Dropped', 'Very legible, but it repeats the corner in large type and has no pictures to love.', [6, 5, 3, 8, 10, 5]],
  ['sampler', 'Dropped', 'Charming up close. Stitches blur below 96 pixels, and faces come out as recolors.', [6, 6, 4, 7, 4, 3]],
]
const HEAD = ['Beauty', 'Originality', 'Distinct', 'Suits', 'Small', 'Motion']
let body = '<h1>Nine first concepts</h1><p>Quick samples, before any polish. Scores are out of 10, for beauty, originality, distinct pictures, suit recognition, small sizes and motion.</p>'
for (const [id, verdict, why, score] of CONCEPTS) {
  const d = (await import(`./concepts/${id}.mjs`)).default, w = 130
  body += `<section><div class="t"><h2>${d.name}</h2><strong class="${verdict}">${verdict}</strong><p>${d.idea}</p><p class="why">${why}</p><table><tr>${HEAD.map((h) => `<td>${h}</td>`).join('')}</tr><tr>${score.map((x) => `<th>${x}</th>`).join('')}</tr></table></div><div><div class="r">${[d.face('spades', 'K'), d.face('hearts', 'Q'), d.face('stars', 'J'), d.face('diamonds', 7), d.face('clubs', 5, { wild: 1 }), d.joker(), d.back()].map((x) => svg(x, w)).join('')}</div><div class="r" style="margin-top:12px;gap:8px">${[['spades', 3], ['spades', 'K'], ['hearts', 7], ['hearts', 'Q'], ['diamonds', 8], ['clubs', 5, 1], ['clubs', 9], ['stars', 'J']].map(([s, r, x]) => `<i>${svg(d.face(s, r, { wild: x }), 96)}</i>`).join('')}${svg(d.face('spades', 'K'), 40)}${svg(d.face('diamonds', 7), 40)}${svg(d.compact('clubs', 9), 40)}<svg width="360" height="70" viewBox="0 0 500 97" style="background:#fff;border-radius:6px;margin-left:12px">${SUITS.map((s, i) => d.symbol(s, 50 + i * 100, 48, 74)).join('')}</svg></div></div></section>`
}
page('concepts', `body{width:1420px;padding:24px;background:#efece5;color:#222}section{display:grid;grid-template-columns:370px 1fr;gap:28px;padding:20px 0;border-top:1px solid #0003;margin-top:12px}.t p{margin:8px 0}.t .why{color:#222}strong{font-size:14px}.Kept{color:#0b6a45}.Dropped{color:#9a2a1c}table{border-collapse:collapse;font-size:13px;margin-top:12px}td,th{padding:2px 9px 2px 0;text-align:left}i{display:inline-block;width:27px;height:134px;overflow:hidden;margin-right:-8px}i .card{box-shadow:inset 0 0 0 1px #0003}`, body)
