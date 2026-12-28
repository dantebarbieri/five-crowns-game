# Design

Status: Milestone 1 (engine, bots, simulator, card visuals). No WASM, app,
server or ratings yet.

## Rules and sources

Standard rules follow the publisher's own rulebooks:

- [PlayMonster, 2019](https://www.playmonster.com/wp-content/uploads/2019/09/5Crowns_RULES.pdf)
- [SET Enterprises, 1996](http://setgame.com/sites/default/files/instructions/FIVE%20CROWNS%20-%20ENGLISH_2.pdf)

They agree on the deck, deal, wilds, books, runs, going out, scoring and
turn order. Choices where they are silent or offer options:

| Point | Rulebook | Here |
|---|---|---|
| Tie for lowest | 2019: several winners, or a 6-card round for the tied players. 1996: silent | Several winners |
| Players | 1996: 1 to 7, where 1 is a separate solitaire game | 2 to 7 |
| First dealer | Silent | Random, from the seed. Then passes left |
| Empty deck | Shuffle the discard pile | The top discard stays put, the rest is shuffled |
| Melds of only wilds | "As many wild cards as you wish" | Allowed |
| Discarding the card just taken | Silent | Allowed |
| Going out | Described as something you may do | Optional. Bots always do it |
| Melding on the last turn | "Any books and/or runs you can" | The player chooses the melds, and pays for any they miss |

### Aunt Janet's Rules

The same game with one change: each player discards onto their own face-up pile.
On your turn you may take the top card of any pile, your own included. No card
is flipped after the deal, so the first player draws from the deck.

Her rules have nothing for an empty deck because it does not happen in real
play. **Our fallback, not her rule:** every pile keeps its top card and the rest
are shuffled into a new deck.

## Engine

`five-crowns-core` has one state machine, `Game`, for play, simulation, replay
and later online rooms.

- **`Rules`** describes a rule set: piles, who may draw from them, where
  discards go. The engine never asks which rule set it has. A discard draw always
  names its pile, even when there is only one.
- **`Strategy`** gets a borrowed `StrategyView` and keeps no state. Each strategy
  declares which rule sets it supports; `strategies_for(rules)` is the list every
  picker must use, and the engine refuses a mismatch.
- **Cards are faces, not objects.** The two copies of a card are identical on a
  real table, so nothing in a view can reveal which copy moved.
- **Secrecy.** Views hold a player's own hand, public piles, and cards others are
  known to hold because they took them face up. A test reshuffles every hidden
  card and requires each view and each bot decision to stay the same.
- **Determinism.** The seed drives only shuffles. Each bot decision gets its own
  generator from the seed, action number and seat, so a resumed game continues
  identically. `GameHistory::verify` replays a history and compares every card.
- **`ENGINE_REV`** must be raised when an old action log would replay differently.

### Meld solver

`solver.rs` finds the arrangement with the fewest leftover points, exactly. It
searches from the lowest remaining plain card and tries each run it can start,
each book it can join, and leaving it over. Four facts, explained in the module
comment, keep the search small. Tests compare it with a brute force that shares
no code, on random hands of up to 14 cards and on awkward handpicked ones.

### Finite rounds

A round cannot run forever:

1. Every bot except Random goes to the deck when nobody has drawn from it for
   three laps, unless a pile lets it go out. Without this, two bots can trade the
   same face-up cards endlessly.
2. After 100 laps without anyone going out, everyone gets one last turn and the
   round is scored.

In 20,000 mixed-table games per player count (2, 4 and 7, both rule sets), no round
reached the limit; the longest took 34 laps. Those tables could include Random. At
tables of one bot other than Random, the longest was 25.5. Tables of four Randoms do reach the
limit, in about 11% to 13% of rounds.

## Bots

| Bot | Idea |
|---|---|
| Random | Random draws and discards |
| Dumper | Throws the most expensive loose card |
| Hoarder | Digs for wilds and never gives one up |
| Booker | Collects ranks, blind to runs |
| Runner | Collects suits, blind to books |
| Greedy | Lowest score right now |
| Warden | Refuses to feed the players who can take its discard |
| Sprinter | Fewest loose cards, whatever they cost |
| Actuary | Counts cards, minimizes the expected score |
| Purist | Aunt Janet's Rules only: Actuary that ignores every pile but the previous player's |

Purist changes only which piles it will draw from. It still remembers every
discard, so it measures the value of the extra draw choices and nothing else.

## Measurements

Apple M5 Max, engine revision 1. Intervals are 95%. A tied win is split.

**Solver**, one thread, 20,000 random hands of 14 cards: 1.8 microseconds on average to
score a hand, 4.8 at the 99th percentile, 12.5 to score every possible discard.

**Mixed tables**, 10,000 games each with seats and lineups drawn at random. Win
percentage, then average score:

| Bot | Standard, 4 players | Aunt Janet, 4 | Standard, 7 | Aunt Janet, 7 |
|---|---|---|---|---|
| Actuary | 43.5, 99 | 46.6, 88 | 28.0, 133 | 29.4, 111 |
| Sprinter | 40.4, 104 | 40.2, 93 | 23.7, 138 | 25.0, 115 |
| Dumper | 32.8, 111 | 29.7, 105 | 20.7, 143 | 18.5, 126 |
| Warden | 30.4, 115 | 31.6, 103 | 16.3, 150 | 20.5, 123 |
| Booker | 28.1, 119 | 28.9, 110 | 15.1, 157 | 14.8, 135 |
| Purist | not offered | 27.8, 108 | not offered | 11.3, 145 |
| Hoarder | 22.8, 131 | 16.5, 136 | 11.1, 168 | 5.4, 172 |
| Greedy | 18.3, 135 | 22.7, 115 | 8.6, 171 | 14.8, 133 |
| Runner | 8.7, 164 | 6.3, 167 | 5.0, 195 | 2.9, 190 |
| Random | 0.0, 390 | 0.0, 399 | 0.0, 390 | 0.0, 398 |

**What the extra piles are worth.** One Purist against Actuaries, 10,000 games each:

| Players | Purist's extra points per game | Purist's wins | An even share |
|---|---|---|---|
| 2 | -1.1 ± 1.1 | 50.6% ± 1.0 | 50% |
| 3 | +15.1 ± 1.0 | 24.1% ± 0.8 | 33.3% |
| 4 | +24.4 ± 1.0 | 12.7% ± 0.6 | 25% |
| 7 | +38.2 ± 1.0 | 4.0% ± 0.4 | 14.3% |

With two players the only extra pile is your own, so no difference is expected.

**Length of a game.** Every seat the same bot, 2,000 to 4,000 games per cell. Turns per
game, standard then Aunt Janet; divide by 11 for turns per round:

| Bot | 2 players | 4 players | 7 players |
|---|---|---|---|
| Actuary | 75.0, 78.7 (+5%) | 111.1, 104.6 (-6%) | 157.1, 145.3 (-8%) |
| Greedy | 87.1, 87.9 (+1%) | 122.6, 113.0 (-8%) | 168.3, 154.7 (-8%) |
| Warden | 83.8, 85.6 (+2%) | 118.8, 109.7 (-8%) | 164.4, 150.1 (-9%) |
| Booker | 79.1, 82.7 (+5%) | 119.5, 111.7 (-7%) | 167.2, 154.5 (-8%) |
| Dumper | 80.4, 84.2 (+5%) | 116.2, 108.5 (-7%) | 162.4, 150.2 (-8%) |
| Hoarder | 84.5, 88.9 (+5%) | 120.0, 114.0 (-5%) | 163.9, 150.9 (-8%) |
| Runner | 105.6, 109.3 (+4%) | 144.8, 135.7 (-6%) | 190.2, 173.4 (-9%) |

Aunt Janet's Rules shorten games for four or more players, but modestly, and
lengthen them slightly for two. Scores fall more than turns do: an Actuary table of
seven averages 120 points a player instead of 145.

**Empty decks.** Across 60,000 mixed-table games, one was reshuffled. Same-bot tables
of seven: Hoarder in 34 of 2,000 standard games and 3 of 2,000 Aunt Janet games,
Runner in 6 and 0. The other bots never needed it. Four Randoms did in 99% of standard
games and 71% of Aunt Janet games.

Repeat them with the `arena` and `solver_bench` examples in `five-crowns-core`.

## Cards and layout

All art is original SVG in `frontend/src/components/cards`. Nothing is copied from
the publisher.

- **Suits** differ in shape as well as color.
- **Wilds** turn to gold paper with a five-color edge, a WILD ribbon, and a crown
  under the suit. The crown sits in the strip that stays visible in a fan.
- **Corners** hold rank, suit and crown in the left quarter of the card, so an
  overlapped card is still readable. Below 50 px wide, a card drops its pips for one
  large suit.
- **Hands** use one fanned row while each card shows at least 40 px, and two rows
  otherwise. At 390 px, 14 cards have strips about 40 to 49 px wide. Rows break at
  a meld boundary when one is near the middle.
- **Input**: tap or Space selects, dragging moves, arrow keys move focus, Alt with
  arrow keys moves the card. Moves are announced to screen readers.
- **State** never depends on color alone: selected cards rise and get a tick,
  available ones get a dashed outline, and wilds say so.

- **Pictures move once** when a card is drawn, discarded or turns wild, then rest.
  Art is built from `part-*` groups that CSS animates by `data-play`. Nothing waits for
  the motion, `playMs` shortens or skips it, reduced motion turns it off, and a
  face-down card never gets it, so a hidden draw gives nothing away.

The gallery's hands and tables are engine output, from the `gallery_fixture`
example. It does not check groups the player makes; that needs the WASM bridge.
