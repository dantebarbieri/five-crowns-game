// Measures contrast, suit separation under color-vision simulations, and size. node src/check.mjs
import { gzipSync, brotliCompressSync } from 'node:zlib'
import { SUITS, RANKS } from './lib.mjs'
import decks from './decks/index.mjs'

const lin = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4))
const lum = ([r, g, b]) => 0.2126 * r + 0.7152 * g + 0.0722 * b
const contrast = (a, b) => { const [x, y] = [lum(lin(a)), lum(lin(b))].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05) }
// Machado, Oliveira and Fernandes (2009), severity 1, in linear RGB.
export const SIMS = {
  normal: [1, 0, 0, 0, 1, 0, 0, 0, 1],
  deuteranopia: [0.367322, 0.860646, -0.227968, 0.280085, 0.672501, 0.047413, -0.01182, 0.04294, 0.968881],
  protanopia: [0.152286, 1.052583, -0.204868, 0.114503, 0.786281, 0.099216, -0.003882, -0.048116, 1.051998],
  tritanopia: [1.255528, -0.076749, -0.178779, -0.078411, 0.930809, 0.147602, 0.004733, 0.691367, 0.3039],
  grayscale: [0.2126, 0.7152, 0.0722, 0.2126, 0.7152, 0.0722, 0.2126, 0.7152, 0.0722],
}
const lab = (hex, m) => {
  const v = lin(hex), [r, g, b] = [0, 3, 6].map((i) => Math.min(1, Math.max(0, m[i] * v[0] + m[i + 1] * v[1] + m[i + 2] * v[2])))
  const f = (t) => (t > 0.008856 ? Math.cbrt(t) : 7.787 * t + 16 / 116)
  const x = f((0.4124 * r + 0.3576 * g + 0.1805 * b) / 0.9505), y = f(0.2126 * r + 0.7152 * g + 0.0722 * b), z = f((0.0193 * r + 0.1192 * g + 0.9505 * b) / 1.089)
  return [116 * y - 16, 500 * (x - y), 200 * (y - z)]
}
if (process.argv[1].endsWith('check.mjs')) {
  let failed = false
  for (const d of decks) {
    const low = SUITS.flatMap((s) => [d.grounds[s], d.wildInk(s)].map((p) => contrast(...p)))
    console.log(`\n${d.name}\n  rank and suit contrast: lowest ${Math.min(...low).toFixed(1)}:1`)
    if (Math.min(...low) < 4.5) failed = true
    console.log('  card lightness L*:', SUITS.map((s) => `${s} ${lab(d.grounds[s][0], SIMS.normal)[0].toFixed(0)}`).join(', '))
    for (const [name, m] of Object.entries(SIMS)) {
      let best = [1e9]
      SUITS.forEach((a, i) => SUITS.slice(i + 1).forEach((b) => { const [p, q] = [lab(d.grounds[a][0], m), lab(d.grounds[b][0], m)]; const e = Math.hypot(...p.map((v, k) => v - q[k])); if (e < best[0]) best = [e, a, b] }))
      console.log(`  ${name.padEnd(13)} closest card colors: ${best[1]}/${best[2]}, difference ${best[0].toFixed(0)}`)
    }
    const plain = SUITS.flatMap((s) => RANKS.map((r) => d.face(s, r))).concat(d.joker(), d.back()).join('\n')
    const all = plain + SUITS.flatMap((s) => RANKS.flatMap((r) => [d.face(s, r, { wild: 1 }), d.compact(s, r), d.compact(s, r, { wild: 1 })])).join('\n')
    const kb = (b) => (b.length / 1000).toFixed(1)
    console.log(`  57 pictures: ${kb(plain)} kB, gzip ${kb(gzipSync(plain, { level: 9 }))}, brotli ${kb(brotliCompressSync(plain))}; with every wild and small form: gzip ${kb(gzipSync(all, { level: 9 }))}, brotli ${kb(brotliCompressSync(all))}`)
    if (/NaN|undefined/.test(all)) { failed = true; console.log('  BROKEN SVG') }
  }
  process.exit(failed ? 1 : 0)
}
