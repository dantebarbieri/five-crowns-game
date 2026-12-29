// Working sheet: node src/full.mjs DECK OUT.html [w]
import { writeFileSync } from 'node:fs'
import { SUITS, RANKS } from './lib.mjs'
import { svg, base } from './sheet.mjs'
const [, , id, out, w = 170, only = ''] = process.argv
const d = (await import(`./decks/${id}.mjs`)).default
const rows = (rs, o) => SUITS.map((s) => `<div class="r">${rs.map((r) => svg(d.face(s, r, o), +w)).join('')}</div>`).join('')
let h = `<style>${base}body{background:#cfc9bc;padding:8px;width:max-content}.r{display:flex;gap:6px;margin-bottom:6px}</style>`
if (!only || only === 'c') h += `<div style="display:grid;grid-template-columns:repeat(6,auto);gap:6px">${SUITS.map((s) => ['J', 'Q', 'K'].map((r) => svg(d.face(s, r), +w)).join('')).join('')}${svg(d.joker(), +w)}${svg(d.back(), +w)}${svg(d.face('hearts', 'K', { wild: 1 }), +w)}</div>`
if (!only || only === 'n') h += rows(RANKS.slice(0, 8))
if (only === "z") h += `<div class="r">${svg(d.joker(),+w)}${svg(d.jokerCompact(),+w)}${svg(d.face("spades","K",{wild:1}),+w)}${svg(d.face("diamonds",7,{wild:1}),+w)}${svg(d.face("clubs","Q"),+w)}${svg(d.compact("clubs",10),+w)}${svg(d.compact("clubs",10,{wild:1}),+w)}</div>`
if (only === 'w') h += rows(RANKS, { wild: 1 })
writeFileSync(out, h)
