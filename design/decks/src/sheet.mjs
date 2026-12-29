// Concept sheets: node src/sheet.mjs OUT.html concept...
import { writeFileSync, readFileSync, existsSync } from 'node:fs'
import { SUITS } from './lib.mjs'
const css = readFileSync(new URL('./motion.css', import.meta.url), 'utf8')
export const svg = (inner, w, cls = '') => `<span class="card ${cls}" style="width:${w}px;height:${w * 1.4}px;border-radius:${w * 0.065}px"><svg viewBox="0 0 250 350" width="${w}" height="${w * 1.4}">${inner}</svg></span>`
export const base = `*{box-sizing:border-box}body{margin:0;font:14px/1.4 system-ui,sans-serif}.card{display:inline-block;overflow:hidden;flex:none;box-shadow:0 0 0 .75px rgba(255,255,255,.55),0 0 0 1.5px rgba(0,0,0,.28),0 1px 3px rgba(0,0,0,.35)}.card svg{display:block}` + css
const row = (d) => [['spades', 'K'], ['hearts', 'Q'], ['stars', 'J'], ['diamonds', 7]].map(([s, r]) => d.face(s, r)).concat(d.face('clubs', 5, { wild: 1 }), d.joker(), d.back())
const hand = (d) => { const a = [[3, 'spades'], [4, 'spades'], [5, 'spades', 1], ['K', 'spades'], [6, 'hearts'], [7, 'hearts'], ['Q', 'hearts']], b = [['O'], [7, 'diamonds'], [8, 'diamonds'], [5, 'clubs', 1], [9, 'clubs'], [10, 'stars'], ['J', 'stars']]
  return [a, b].map((x) => `<div class="hand">${x.map(([r, s, w]) => svg(r === 'O' ? d.joker() : d.face(s, r, { wild: w }), 96)).join('')}</div>`).join('') }
if (process.argv[1].endsWith('/sheet.mjs')) {
  const [, , out, ...ids] = process.argv
  let h = `<style>${base}.c{background:#e9e6df;padding:12px;width:1500px;border-bottom:6px solid #fff}.r{display:flex;gap:10px;margin:8px 0;align-items:flex-end}.t{width:390px;padding:14px 10px;background:#22443a}.t.l{background:#d9d3c4}.hand{display:flex;margin-bottom:-50px}.hand:last-child{margin:0}.hand .card{margin-right:-50px}h2{margin:0}</style>`
  for (const id of ids) {
    const d = (await import(`./concepts/${id}.mjs`)).default
    h += `<div class="c" id="${id}"><h2>${d.name} <small style="font-weight:400">${d.idea}</small></h2><div class="r">${row(d).map((x) => svg(x, 180)).join('')}</div>
    <div class="r"><div class="t">${hand(d)}</div><div class="t l">${hand(d)}</div><div>${`<div class="r">${row(d).slice(0, 6).map((x) => svg(x, 96)).join('')}</div><div class="r">${row(d).slice(0, 6).map((x) => svg(x, 40)).join('')}${svg(d.compact('spades', 'K'), 40)}${svg(d.compact('diamonds', 10), 40)}${svg(d.compact('clubs', 5, { wild: 1 }), 40)}</div>`}<svg width="560" height="100" viewBox="0 0 560 100" style="background:#fff">${SUITS.map((s, i) => d.symbol(s, 60 + i * 110, 50, 80)).join('')}</svg></div></div></div>`
  }
  writeFileSync(out, h)
}
