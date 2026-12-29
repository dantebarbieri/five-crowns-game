import { SUITS, RANKS } from './lib.mjs'
import decks from './decks/index.mjs'
const $ = (q, el = document) => el.querySelector(q)
const main = $('main')
let id = 0
const card = (inner, w, label, cls = '') => `<button class="card ${cls}" style="--w:${w}px" aria-label="${label}" title="${label}"><svg viewBox="0 0 250 350" aria-hidden="true">${inner}</svg></button>`
const NAMES = { J: 'Jack', Q: 'Queen', K: 'King' }
const face = (d, s, r, w, o = {}) => card(d.face(s, r, o), w, `${NAMES[r] || r} of ${s}${o.wild ? ', wild' : ''}`)
const small = (d, s, r, w, o = {}) => card(d.compact(s, r, o), w, `${NAMES[r] || r} of ${s}${o.wild ? ', wild' : ''}`)
const HAND = [[['spades', 8], ['spades', 9], ['spades', 10], ['clubs', 'K'], ['hearts', 5], ['hearts', 'J'], ['hearts', 'Q']], [['joker'], ['diamonds', 6], ['diamonds', 7], ['stars', 'K'], ['clubs', 9], ['stars', 10], ['stars', 'J']]]
const parts = (html) => [...new Set([...html.matchAll(/data-part="([^"]+)"/g)].map((m) => m[1].replace(/ \d+$/, '')))].join(', ')
const wildRanks = Object.fromEntries(decks.map((d) => [d.id, false]))

function numbers(d) { const o = { wild: wildRanks[d.id] }; return SUITS.map((s) => `<div class="row">${RANKS.map((r) => face(d, s, r, 98, o)).join('')}</div>`).join('') }
main.innerHTML = decks.map((d) => `<section id="${d.id}">
  <header><h2>${d.name}</h2><p>${d.idea}</p><button class="ui" data-act="play">Play every picture</button></header>
  <div class="courts">${SUITS.map((s) => ['J', 'Q', 'K'].map((r) => face(d, s, r, 176)).join('')).join('')}${card(d.joker(), 176, 'Joker')}${card(d.back(), 176, 'Card back')}${face(d, 'hearts', 'K', 176, { wild: 1 })}</div>
  <h3>Every card <button class="ui" data-act="wild" aria-pressed="false">Show them all as wild</button></h3><div class="scroll numbers">${numbers(d)}</div>
  <div class="two"><div><h3>A hand of 14, Kings wild</h3><div class="hand">${HAND.map((row) => `<div>${row.map(([s, r]) => (s === 'joker' ? card(d.joker(), 96, 'Joker') : face(d, s, r, 96, { wild: r === 'K' }))).join('')}</div>`).join('')}</div></div>
  <div><h3>Small cards, 40 pixels wide</h3><div class="row wrap">${SUITS.map((s, i) => small(d, s, [10, 'Q', 7, 'K', 'J'][i], 40) + small(d, s, 5, 40, { wild: 1 })).join('')}${card(d.jokerCompact(), 40, 'Joker')}</div>
  <h3>Suits</h3><svg class="suits" viewBox="0 0 500 100" role="img" aria-label="Spade, heart, diamond, club, star">${SUITS.map((s, i) => d.symbol(s, 50 + i * 100, 50, 76)).join('')}</svg></div></div>
  <details><summary>Parts that move</summary><table>${SUITS.flatMap((s) => ['J', 'Q', 'K'].map((r) => `<tr><th>${NAMES[r]} of ${s}</th><td>${parts(d.face(s, r))}</td></tr>`)).join('')}<tr><th>Joker</th><td>${parts(d.joker())}</td></tr></table></details></section>`).join('')

function play(el, wait = 0) { setTimeout(() => { el.classList.remove('play'); void el.offsetWidth; el.classList.add('play') }, wait) }
main.addEventListener('click', (e) => {
  const c = e.target.closest('.card'), b = e.target.closest('[data-act]')
  if (c) play(c)
  if (!b) return
  const sec = b.closest('section'), d = decks.find((x) => x.id === sec.id)
  if (b.dataset.act === 'play') sec.querySelectorAll('.courts .card').forEach((x, i) => play(x, i * 170))
  if (b.dataset.act === 'wild') { wildRanks[d.id] = !wildRanks[d.id]; b.setAttribute('aria-pressed', wildRanks[d.id]); b.textContent = wildRanks[d.id] ? 'Show them as ordinary cards' : 'Show them all as wild'; $('.numbers', sec).innerHTML = numbers(d) }
})
main.addEventListener('mouseover', (e) => { const c = e.target.closest('.courts .card'); if (c && !c.contains(e.relatedTarget)) play(c) })
$('#table').addEventListener('click', (e) => { const dark = document.documentElement.dataset.table !== 'dark'; document.documentElement.dataset.table = dark ? 'dark' : 'light'; e.target.textContent = dark ? 'Light table' : 'Dark table' })
$('nav').insertAdjacentHTML('afterbegin', decks.map((d) => `<a href="#${d.id}">${d.name}</a>`).join(''))
