# Deck designs

How Five Trades, Nocturne, Lamplight and Regalia were designed. The game has its own copy in
`frontend/src/decks`, and changes belong there. Since then the number cards of Lamplight and
Regalia were replaced there, and Hill Town was added. Open `index.html` to see every card and
its motion as first designed.

| Deck | Idea |
|---|---|
| Nocturne | Night animals under five skies, with constellations for number cards |
| Five Trades | Fifteen people at work, and number cards that count what they make |
| Lamplight | A town at dusk, with one lit window for each pip |
| Regalia | Fifteen crowns and forty quilt blocks in five flat colors |

`src/concepts/` keeps the nine first sketches, including the five that were dropped.

```bash
node src/build.mjs                  # writes index.html (fetches esbuild)
node src/check.mjs                  # contrast, color vision and size
node src/sheets.mjs OUT_DIR         # the pages behind the review images
node src/full.mjs nocturne OUT.html # one deck, for close work
```

Each deck in `src/decks/` returns SVG markup for a 250 by 350 card:
`face(suit, rank, { wild })`, `compact(suit, rank, { wild })`, `joker()`,
`jokerCompact()`, `back()` and `symbol(suit, x, y, size)`. Parts that can move carry
`data-part` and a class from `src/motion.css`; they move once when the card gets the
class `play`, and never with reduced motion.

In every deck a suit has its own shape, color, lightness and edge pattern: a plain
rail for spades, scallops for hearts, teeth for diamonds, dots for clubs and
dashes for stars.

The lettering is covered in [fonts/README.md](fonts/README.md).
