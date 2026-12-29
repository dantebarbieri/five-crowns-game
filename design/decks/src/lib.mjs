import glyphs from './glyphs.mjs'

export const SUITS = ['spades', 'hearts', 'diamonds', 'clubs', 'stars']
export const RANKS = [3, 4, 5, 6, 7, 8, 9, 10, 'J', 'Q', 'K']
export const W = 250
export const H = 350

const n = (v) => +(+v).toFixed(1)
export const C = (x, y, r, f) => `<circle cx="${n(x)}" cy="${n(y)}" r="${n(r)}" fill="${f}"/>`
export const E = (x, y, rx, ry, f, rot) =>
  `<ellipse cx="${n(x)}" cy="${n(y)}" rx="${n(rx)}" ry="${n(ry)}" fill="${f}"${rot ? ` transform="rotate(${rot} ${n(x)} ${n(y)})"` : ''}/>`
export const R = (x, y, w, h, f, rx) =>
  `<rect x="${n(x)}" y="${n(y)}" width="${n(w)}" height="${n(h)}" fill="${f}"${rx ? ` rx="${rx}"` : ''}/>`
export const P = (d, f, extra = '') => `<path d="${d}" fill="${f}"${extra && ' ' + extra}/>`
/** A stroked line with round ends. */
export const L = (d, s, w, extra = '') =>
  `<path d="${d}" fill="none" stroke="${s}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round"${extra && ' ' + extra}/>`
/** A ring. */
export const O = (x, y, r, s, w, f = 'none') =>
  `<circle cx="${n(x)}" cy="${n(y)}" r="${n(r)}" fill="${f}" stroke="${s}" stroke-width="${w}"/>`
export const G = (attrs, ...kids) => `<g ${attrs}>${kids.join('')}</g>`
export const at = (x, y, s, ...kids) => G(`transform="translate(${n(x)} ${n(y)})${s === 1 ? '' : ` scale(${s})`}"`, ...kids)
export const rot = (a, x, y, ...kids) => G(`transform="rotate(${n(a)} ${n(x)} ${n(y)})"`, ...kids)
export const flip = (cx, ...kids) => G(`transform="matrix(-1 0 0 1 ${2 * cx} 0)"`, ...kids)
/** The drawing and its mirror image around x = cx. */
export const M = (cx, ...kids) => kids.join('') + flip(cx, ...kids)
export const times = (count, f) => Array.from({ length: count }, (_, i) => f(i)).join('')

/**
 * A named part that can move. `move` is one of the keyframes in motion.css; x and y are the
 * pivot in card units.
 */
export const part = (name, move, x, y, delay, ...kids) =>
  `<g data-part="${name}" class="mv ${move}" style="transform-origin:${n(x)}px ${n(y)}px${delay ? `;--d:${delay}ms` : ''}">${kids.join('')}</g>`

/** A rank or word as outlines. (x, y) is the top left corner, or the top center with `mid`. */
export function text(font, word, x, y, h, fill, { max, mid, extra = '' } = {}) {
  const g = glyphs[font][word]
  const k = h / 100
  const kx = max && g.w * k > max ? max / g.w : k
  const left = mid ? x - (g.w * kx) / 2 : x
  return `<path d="${g.d}" fill="${fill}" transform="matrix(${kx.toFixed(3)} 0 0 ${k.toFixed(3)} ${n(left)} ${n(y + h)})"${extra && ' ' + extra}/>`
}

export function starPath(points, outer, inner, x = 0, y = 0, turn = -90) {
  let d = ''
  for (let i = 0; i < points * 2; i++) {
    const a = ((turn + (i * 180) / points) * Math.PI) / 180
    const r = i % 2 ? inner : outer
    d += `${i ? 'L' : 'M'}${n(x + r * Math.cos(a))} ${n(y + r * Math.sin(a))}`
  }
  return d + 'Z'
}

export const polar = (x, y, r, deg) => {
  const a = (deg * Math.PI) / 180
  return [n(x + r * Math.cos(a)), n(y + r * Math.sin(a))]
}

/** Repeats down the left edge so that a sliver of the card already tells its suit. */
export function edge(suit, w, f, { step = 25, h = H } = {}) {
  const k = Math.round(h / step)
  let d = ''
  for (let i = 0; i < k; i++) {
    const y = i * step
    if (suit === 'spades') d += `M0 ${y}H${w * 0.6}V${y + step}H0Z`
    if (suit === 'hearts') d += `M0 ${y}A${w} ${step / 2} 0 0 1 0 ${y + step}Z`
    if (suit === 'diamonds') d += `M0 ${y}L${w} ${y + step / 2}L0 ${y + step}Z`
    if (suit === 'clubs') d += `M${w * 0.15} ${y + step / 2}a${w * 0.42} ${w * 0.42} 0 1 0 ${w * 0.84} 0a${w * 0.42} ${w * 0.42} 0 1 0 ${-w * 0.84} 0Z`
    if (suit === 'stars') d += `M0 ${y + step * 0.25}H${w}V${y + step * 0.75}H0Z`
  }
  return P(d, f)
}

/** The joker's own mark: five dots in a ring, so that nobody reads it as a Jack or a star. */
export const five = (x, y, r, colors) =>
  part('mark', 'spin', x, y, 0, times(5, (i) => { const [u, v] = polar(x, y, r * 0.66, -90 + i * 72); return C(u, v, r * 0.34, colors[i]) }))
