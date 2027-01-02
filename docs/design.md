# Design

How the game is built and why. Bot ratings have their own page:
[calibration.md](calibration.md).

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
and online rooms.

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
- **Known cards are certain, copy by copy.** Taking a card face up adds one known copy, and
  discarding or laying down that face removes one, because nobody can tell which copy left.
  So the list never claims too much. It leaves out what can only be worked out by counting
  the rest of the deck, such as the last hidden hand once the deck is empty. It is worked
  out from the moves and is not part of saves or of the server's state hashes.
- **Determinism.** A seed is a number below 2^53, or a random 256-bit key for online
  games, so nobody can search for the shuffle that dealt their hand. It drives only shuffles. Each bot decision gets its own
  generator from the seed, action number and seat, so a resumed game continues
  identically. `GameHistory::verify` replays a history and compares every card.
- **"What if I had drawn from the deck?"** (`what_if.rs`) is answered for everyone whose
  last draw of a round came from a discard pile. It gives the card that was on the deck
  then and the best hand they could have made with it. It says nothing about the turns
  after that, which could have gone differently. If the deck was empty it says so, since
  the discards would have been shuffled first. Views hold it only once the round is over,
  when every hand is on the table, and the next round is dealt from a full new deck.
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

### Attempts to beat Actuary

Actuary looks one turn ahead. Deeper versions were tried and dropped, because none won
clearly. Each row plays one changed bot at a table of four, against the same deals with an
ordinary Actuary in that seat, so luck mostly cancels. Negative points are better; intervals
are 95%.

| Change | Standard: points a game | Wins in 100 | Aunt Janet: points | Wins |
|---|---|---|---|---|
| Two turns ahead for the five best discards | -0.25 ± 0.45 | +0.2 ± 0.8 | +0.01 ± 0.44 | +0.2 ± 0.9 |
| 100 play-outs to choose the discard | +0.38 ± 0.66 | -0.3 ± 1.1 | +0.07 ± 0.73 | -0.8 ± 1.3 |
| 100 play-outs to choose the draw | -0.19 ± 0.51 | +0.3 ± 0.9 | not finished | |
| No caution about feeding others | -0.02 ± 0.13 | +0.1 ± 0.3 | -0.10 ± 0.21 | +0.2 ± 0.5 |
| Twice the caution | +0.05 ± 0.10 | +0.1 ± 0.3 | +0.25 ± 0.19 | -0.2 ± 0.4 |

Someone goes out after fewer than two laps, so there is seldom a second turn to plan for,
and which cards come up decides more than a finer choice can.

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

**How fast a round feels.** Laps of the table before someone goes out, by wild rank,
with every seat an Actuary and 3,000 games per row:

| | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10 | J | Q | K | Average |
|---|---|---|---|---|---|---|---|---|---|---|---|---|
| Standard, 4 players | 0.77 | 1.63 | 3.00 | 1.29 | 1.91 | 2.64 | 1.43 | 1.76 | 2.19 | 1.37 | 1.46 | 1.77 |
| Aunt Janet, 4 | 0.79 | 1.49 | 2.58 | 1.24 | 1.71 | 2.29 | 1.38 | 1.65 | 1.99 | 1.33 | 1.43 | 1.63 |
| Standard, 7 | 0.42 | 1.02 | 2.06 | 0.78 | 1.23 | 1.89 | 0.95 | 1.23 | 1.56 | 0.90 | 0.97 | 1.18 |
| Aunt Janet, 7 | 0.44 | 0.88 | 1.56 | 0.73 | 1.07 | 1.51 | 0.88 | 1.11 | 1.37 | 0.87 | 0.92 | 1.03 |

Average points per player per round, counting the player who went out as zero:

| Every seat | Standard, 4 players | Aunt Janet, 4 | Standard, 7 | Aunt Janet, 7 |
|---|---|---|---|---|
| Actuary | 10.42 ± 0.07 | 9.13 ± 0.06 | 13.20 ± 0.06 | 10.88 ± 0.06 |
| Greedy | 12.58 ± 0.07 | 11.44 ± 0.07 | 15.68 ± 0.06 | 13.46 ± 0.06 |
| Booker | 11.72 ± 0.08 | 10.55 ± 0.07 | 14.83 ± 0.06 | 12.96 ± 0.06 |

The gain is largest in the slow rounds. With seven players, the round with 5s wild
reaches its end 24% sooner, and the round with 3s wild no sooner at all.

**Empty decks.** Across 60,000 mixed-table games, one was reshuffled. Same-bot tables
of seven: Hoarder in 34 of 2,000 standard games and 3 of 2,000 Aunt Janet games,
Runner in 6 and 0. The other bots never needed it. Four Randoms did in 99% of standard
games and 71% of Aunt Janet games.

Repeat them with the `arena` and `solver_bench` examples in `five-crowns-core`.

## Browser app

`five-crowns-wasm` passes JSON strings and holds no rules. `lib/engine.ts` is the only
file that calls it, and every meld, score and legal move the page shows comes from it.

- **Hidden cards.** A local game lives inside WASM. The page asks for one player's view
  at a time. In a hot-seat game it asks for a spectator's view until the next person
  taps "Show my cards", so other hands are not in the page at all.
- **Saves** are a seed, the seats and an action log. They fix every shuffle, so they
  reveal all hidden cards; the file and the app both say so. **A live online game must
  never send one.** Opening a save from another `ENGINE_REV` asks first, and a save
  whose moves are illegal here is refused.
- **Hints** suggest melds, offer to go out, and warn before a last turn that leaves more
  points than it must. One setting turns them all off. The game never goes out for a
  person. Rated online games must keep them off.
- **Replays** rebuild the game from its log. For each hand they show the solver's best
  arrangement and, on a discard, its best discard next to the one chosen. "Best" means
  fewest points left right now, which is not always the best long-term play.
- **Simulations** are split over several workers in 40 ms slices, so pausing is immediate.
  Workers return exact sums, so the split does not change the result. Seating is shuffled
  for each game, so nobody always plays after the same bot. Each game is one observation, because its seats and rounds are not independent. Comparing rule sets
  treats the two batches as independent.
- **Rules lessons** are saves found by the `lesson_fixture` example. A test fails if the
  engine no longer accepts them; run the example again after raising `ENGINE_REV`.

Turns in WASM, four of the same bot under Aunt Janet's Rules, on an M5 Max:

| Bot | Chromium, microseconds per turn | WebKit |
|---|---|---|
| Actuary, Purist | 406, 388 | 426, 399 |
| Sprinter | 85 | 87 |
| The rest | 1 to 8 | 1 to 8 |

### Game review

A finished game with a current action log can be reviewed seat by seat. Online, the server
includes only the receiver's review in the finished `RoomState`, even when they have no
account or access to the replay. Spectators get none. Local games and replays (including
public copies) use the same engine in WASM. Manual score sheets have no moves to review.

For each choice, `review.rs` takes the actor's `StrategyView` before the move. Draws compare
the best immediate score from each available pile against the average over unseen copies
(buried discards for an empty deck). Discards compare every distinct face after one more
random draw and optimal discard, except when going out is possible or this is the last turn.
Then the immediate score matters, including any points paid for missed melds. Declining to
go out with zero points is flagged but has no invented point cost. Deck luck sums expected
minus actual best immediate scores on deck draws, including forced draws. It excludes deals,
opponents' choices and the player's subsequent mistakes. These local comparisons ignore
defense and do not add up to a prediction of the final score.

Review icons group these comparisons without changing Elo. A gap through 0.05 points is
Close, except a declined zero-point exit is flagged separately. Saving at least five
points earns Great. Brilliant requires a discard that leaves more unmatched points now
but beats every alternative by at least three points on the next-draw forecast. Other
improvements earn Best. Shortfalls are Inaccuracy, Mistake from three points, or Blunder
from ten. Replay arrows visit the selected seat's matching positions before the move.

`cargo run --release -p five-crowns-core --example review_calibration` runs 120 games for
each rated bot under each supported rule set, against mixed tables of two to seven. Refit
when the bots, ratings or analysis change. Fit the bot's display rating to the log of one
plus mean excess points per decision (each capped at 15). Skip fewer than 32 decisions and
mean losses above 2.5 for Standard or 3.5 for Aunt Janet, where samples are sparse.
The first 90 deals train the model and the last 30 measure error:

| Rules | Training games | Test games | Mean absolute error | 90th percentile |
|---|---:|---:|---:|---:|
| Standard | 714 | 239 | 48 | 106 |
| Aunt Janet | 805 | 269 | 68 | 146 |

This is a single-game Elo approximation on the bots' scale. The range uses bot errors,
with no guarantee for humans. A seat includes timeouts and stand-ins. For private history,
the full account's own estimate, bounds, seat, decision count and analyzer version (`fc-1`)
may be sent to `/v1/me/reviews/fivecrowns/{local_ref}` on completion or private replay.
Failures are ignored. Shared links send nothing. No rating update uses these values.

### Score sheets

`/scorecard` keeps score for a game played with real cards. People enter scores or unmatched
ranks, valued by the engine. The game has no replay. Sheets stay in `five-crowns.scorecards` on the
device, as `{version: 1, kind: "manual"}` JSON ready to be sent to an account later. The page never
asks for an account or a token, so it works signed out and offline.

The sheet also notes which rules were played, in `details.rules`. Scoring is the same, and sheets
from before this was asked have none, so nothing may be assumed from its absence.

A finished sheet saved to an account opens from the account's history at `/scorecard/history/:id`,
and from a public link at `/scorecard/shared#<token>`. Both show the score sheet every other game
has. The public page starts no account, and its token comes after the `#` so that it reaches no
server's log.

## Online play

`five-crowns-server` (axum) holds up to 100 rooms in memory and writes every action to
SQLite before anyone sees its result, so games resume after a crash or a deploy.

The accounts client keeps its outbox in the same database file and writes to it in
transactions that need the runtime to finish. A save that waited for one of those on a
runtime worker could stop the only thread able to finish it, until SQLite gave up after
five seconds. So every use of the database goes through `Store::db`, which hands the
worker's other tasks to another thread first (`blocking.rs`). Bots think there too. The room
stays locked meanwhile, so its moves keep their order, and a move that cannot be saved is
undone. `tests/one_worker.rs` checks all this with a single worker thread.

### Names of bots

Every bot gets a short name of its own, so three of a kind can be told apart. A name goes to
nobody twice, whatever the case, and people come first: a bot takes another name if someone
with its own sits down, or if a matched player's real name arrives. That happens only before
the deal. During a game names stay as they are, also through a restart and in the replay, and
a seat that a bot takes over keeps the person's name. Ratings and history know bots by their
strategy and bot account, never by these names.

At the name is a badge (`bot-badge.tsx`), also in a seat that a bot plays for a person. Its bubble
says which bot it is and how it plays, so the type is written nowhere else unless someone is
choosing it. While a person is away, `stand_in` in `RoomState` names the bot. Score sheets have no
room in their columns, so their bots are listed below. At the table the space to tap is the top
of the seat, 44 px high, and ends where the pile begins. A small seat shows an icon in place of
the word. A shared replay says no more than its public copy does: "Playing for Player 2, who left."

### Secrecy

- **No message describes a move.** A socket wakes when its room changes and is sent only
  its own `RoomState` and its own `GameView`. There is no broadcast to filter wrongly.
- A person's sorted hand is saved for them alone and returned once per connection.
- Replays exist only after a game ends. If anyone played with an account, only those
  accounts may open it, and everyone else gets the same 404 as for an unknown game. The table
  offers it only to them.
- Seeds and hands are never logged and never sent to accounts.
- The session token is sent in the first WebSocket message, never in a URL.
- `tests/secrecy.rs` reshuffles all hidden cards under a running server and requires every
  client to receive exactly the same bytes. It was checked against three leaks put in on
  purpose, and caught each.

### Party links

`/party/<id>` takes a group to one table. The ID is a random UUID made elsewhere, and
whoever knows it may join, as with a table code. The first person to open the link gets a
new casual table with the standard rules and all seven seats, so nobody is turned away. The
host removes the open seats before dealing. Everyone after that joins the same table, and
can watch once it is full or has started.

The link belongs to its table: it is saved with a running game, and once the table closes
the same link opens a new one. The page sends along the session it holds for that table,
so a refresh returns to the same seat. It waits at most two seconds for the account.

Someone who comes back to the lobby after their seat was freed goes through the link again
by themselves, once, under the same name. Someone the host removed while they were there
does not.

The service worker never answers `/party/`, `/shared/` or `/api/`, so these links always open the
newest version.

### Shared replays

Anyone who played a finished game with an account can make a link to it, `/fivecrowns/shared/<token>`.
Links from before the move to that address still open, because the old host redirects.
The rules, the endpoints and how a deleted account ends its links are in
[`replay-links.md`](https://github.com/dantebarbieri/game-accounts/blob/main/docs/replay-links.md)
of game-accounts. The links are in the `replay_shares` table of `game.db`, which older
versions ignore.

`shared.rs` builds the public copy. It takes every stored struct apart field by field, so a
new field does not compile until someone decides whether to publish it. Names are replaced
in all three places a bundle has them: its seats, its save and its history. A person who
forfeited to a bot stays hidden. In a game from someone's device, a bot can have any name that
was typed. One that is not a name of our bots or strategies becomes "Computer 2" and so on. The page asks for no account and does not load that code.

The history page of the accounts site has the same button. It asks `GET /api/shares` once for
all of the player's links here, and then uses the same endpoints, so it gives the same link.

Games that are only in the browser cannot be shared. One that was sent to the player's
history can be, from its replay page.

### Moves

Each action carries the `seq` of the state it answers. Any other `seq` is refused, so a
double tap or a resend can never play twice. The browser sends a move again if the server
was paused for a deploy, or if the connection dropped before an answer came.

### Time

| Situation | What happens |
|---|---|
| Turn timer | Off, or 10 to 600 seconds for each draw or discard; 60 at first. Discards get 5 more seconds for each card above nine |
| Time runs out | Draw from the deck and discard that card. On a last turn, the best melds are laid down |
| Casual player away | After one timed-out turn, or 120 seconds with the timer off, Greedy plays until they return |
| Rated player away | 120 seconds on their own turn, then Greedy has the seat for good. Paused while accounts is down |
| Between rounds | 60 seconds, or until every connected person is ready |
| Host away | Another connected person becomes host after 10 seconds |
| Away in the lobby | The seat is freed after 60 seconds, or 10 minutes at a party's table. The host can remove it sooner |

### Hints

On at first in casual rooms, and the host can turn them off. Off and locked in rated games.
The server then leaves `can_go_out` out of the view. A person can still work out their own
hand with other software; no server can prevent that. Going out with a fully grouped hand
is always offered, because it is a move and not a suggestion.

### Limits

4 KB for each message or request (1 MB for a finished browser game), 100 messages in 10
seconds for each socket, 30 new rooms, 120 joins, 120 changes to replay links and 300 views of shared replays in 10
minutes for each address, 30 spectators, 20 characters in a name. IPv6 addresses count by /64. The address is the last
public one in `X-Forwarded-For`, so the server must sit behind a proxy that sets it.

### Close codes

| Code | Meaning | The browser |
|---|---|---|
| 1008 | Bad first message, wrong account or too many messages | Tries three times with a new token, then explains |
| 1012 | Server restarting | Reconnects after a second |
| 1013 | The account cannot be checked right now | Keeps the seat and tries again |
| 4401 | Account signed out everywhere | Keeps the seat and asks for a sign-in |
| 4404 | Room or seat gone | Stops |
| 4409 | Seat opened elsewhere | Stops, and offers to take it back |

After 20 seconds the browser sends a ping, and it reconnects if nothing answers for 8.

### Accounts

Accounts are optional and switched on when the server starts, through `ACCOUNTS_*`
variables. The browser learns of them from `/api/meta` and only then loads their code.
The game ID is `fivecrowns`. Pools always match the room's rule set:

| | Rated | Casual |
|---|---|---|
| Standard | `fivecrowns:ffa` | `fivecrowns:casual` |
| Aunt Janet's Rules | `fivecrowns:janet-ffa` | `fivecrowns:janet-casual` |

A finished game against bots in the browser is sent to the player's history if they have a
full account. The server replays it and refuses it if any move was illegal. Until it is
taken it waits in the browser, for the account that was connected here last. If there is
none, somebody else may have played it, so the next full account is asked. Every new connection sends what waits, and the end
of the game says so when it has to wait.

Accounts live at `/accounts` on the same host, and the page asks there who is signed in. Someone
who is not plays casual games by name, and only becomes a guest by choosing to. Matchmaking,
history and the list of one's tables need an account. A seat taken with one can only be opened by
it; the browser remembers whose it is and asks for that sign-in. A bad token is refused with 401
and never counts as a name. While the server cannot check tokens it answers 503 with
`accounts_unreachable`, and the page waits and tries again. It never falls back to a name for
someone it knows.

### Deployment

The page lives at `/fivecrowns/` on a host it shares with other games and with accounts. The proxy
in front removes `/fivecrowns` from every request, so nginx and the server see paths from the root.
nginx also takes them with the prefix, for `docker compose` without that proxy. Its log leaves out
whatever may be private in an address: queries, referrers and the tokens of shared replays.
`scripts/check-frontend.sh` checks a running nginx.

Names in the browser's storage start with `five-crowns.` and caches with `fivecrowns-`, because
all games share both. Only `theme` is common to all of them.

`docker/` builds two images. nginx serves the site and passes `/api/` to `backend:8080`.
The server runs as 65534:65534 and keeps `game.db` in `/data`.

| Variable | Default in the image | |
|---|---|---|
| `FIVE_CROWNS_PORT` | `8080` | |
| `FIVE_CROWNS_CORS_ORIGIN` | empty | Another origin allowed to call the API |
| `STATE_DIR` | `/data` | Without it, games are lost on a restart |
| `ADMIN_ADDR` | `127.0.0.1:9090` | Used by `game-admin`. Empty turns it off |
| `RUST_LOG` | `five_crowns_server=info,tower_http=info` | |
| `ACCOUNTS_INTERNAL_URL`, `ACCOUNTS_PUBLIC_URL`, `ACCOUNTS_GAME_ID`, `ACCOUNTS_CREDENTIAL_FILE` | unset | All are needed for accounts. The public one is the bare address of the host, without a path |

`game-admin` in the backend image offers `quiesce [--ttl S]`, `release`, `status`,
`drain on|off`, `check-compat [--state-dir DIR] [--json]` and
`export-replays <dir> [--state-dir DIR]`. It exits with 0 for success, 1 for failure
and 2 for wrong usage or when nothing listens at `ADMIN_ADDR`, which `deploy-games.sh`
accepts on a first deploy.

## Cards and layout

All art is original SVG in `frontend/src/decks`. Nothing is copied from
the publisher.

- **Six decks** to choose from, in the game's options and in the gallery: Five Trades, which
  everyone starts with, Nocturne, Lamplight, Hill Town, Regalia and Original.
  `five-crowns.deck` in local storage holds the choice, so it belongs to the device, and at an
  online table everyone sees their own. A name it does not know counts as Five Trades.
- **A deck is one lazy chunk** that exports a `Deck` (`decks/deck.ts`). The page waits for the
  saved one before it draws a card, so the wrong deck never shows. The picker loads the rest
  for its previews, and the service worker keeps all of them for use offline. Everything that
  shows a suit or the color of a card asks `useDeck()`.
- **Five decks are SVG text** in a box of 250 by 350, made with `decks/draw.ts` and turned into
  components by `decks/drawn.tsx`. Their ranks are outlines, so no font loads for them; the
  fonts and the sketches behind the decks are in `design/decks`. Lamplight and Hill Town are one
  town (`decks/town.ts`) with the same face cards. They differ in their number cards and in the
  color of their backs.
- **Suits** differ in shape as well as color, in every deck.
- **Wilds** get other paper, a crown under the suit and the word WILD in every deck. In
  Original that is gold paper with a five-color edge and a WILD ribbon down the edge. All of it stays clear of the pips, so they can be counted,
  and inside the strip that stays visible in a fan.
- **Corners** hold rank, suit and crown in the left quarter of the card, so an
  overlapped card is still readable. Below 50 px wide, a card drops its pips for one
  large suit.
- **Hands** use one fanned row while each card shows at least 40 px, and two rows
  otherwise. At 390 px, 14 cards have strips about 40 to 49 px wide. Rows break at
  a meld boundary when one is near the middle. When that is higher than the space the
  table leaves, `layoutHand` picks smaller cards and closer rows instead, never under a strip
  of 32 px, and keeps every corner in view.
- **Input**: tap or Space selects, dragging moves, arrow keys move focus, Alt with
  arrow keys moves the card. Moves are announced to screen readers.
- **State** never depends on color alone: selected cards rise and get a tick,
  available ones get a dashed outline, and wilds say so.

- **Table.** Opponents sit left to right in turn order, starting with the player after
  you. "After you" and "Before you" mark the two who matter most, and the current player
  is outlined and labeled. Seven players and 14 cards fit 390 by 660 without scrolling.
- **Phones on their side** (less than 440 px high) put the piles and buttons to the left of
  the hand. Melds on the table open in a sheet there, as on every phone. Everything a turn
  needs is on screen from 568 by 320 up, unless a match is found during a game at that size.
- **Pick-ups** are listed since your last turn, with the card and whose pile it left, and
  the card travels to the player who took it.
- **Pictures move once** when a card is drawn, discarded or turns wild, then rest.
  In Original each of the 15 court cards and the joker has its own gesture; in the others
  number cards move too. Art is built from `part-*` or `mv-*` groups that CSS animates by
  `data-play`. Nothing waits for
  the motion, `playMs` shortens or skips it, reduced motion turns it off, and a
  face-down card never gets it, so a hidden draw gives nothing away.

### Phones

- **Targets** are at least 44 px for a finger (`touch:`, `pointer: coarse`) and stay compact
  for a mouse. Fields keep 16 px text on touch screens, or iOS zooms in.
- **Safe areas** go through `--inset-top` and its siblings in `index.css`, so that tests can
  pretend to have a notch.
- **Messages that follow the player**, such as a found match, come after the page and stick to
  the bottom of the window. `--bars` is their height, and a game makes itself that much shorter,
  so nothing is ever underneath them.
- **Dialogs** never exceed the window. Their content scrolls and the way out stays put.
- **Where the page scrolls**, as with text at 200%, a finger moving up or down on a card
  scrolls, and one moving sideways picks the card up.

### Focus

A browser takes the focus off a button that is disabled or removed and leaves it nowhere, so
the keyboard starts over at the top of the page. `frontend/src/lib/keep-focus.ts` handles both
for the whole app, before the next frame is drawn. A button disabled while focused stays
focusable but does nothing until the focus moves on (`aria-disabled`). When a focused control
is removed, the focus goes to the nearest `data-focus-home`: the hand, the results heading or
the simulator's main button, and otherwise the page. A test plays a whole game by keyboard and
checks the focus in every frame.

### Performance

- **Nothing runs at rest.** A test checks that a table waiting for a move has no animations
  and changes nothing on the page.
- **Card effects are cheap to paint.** Dark mode dims cards with a flat overlay, not a CSS
  filter, and card shadows are not blurred. On the CI runner, which has no GPU, WebKit needed
  635 ms to repaint a full table with blurred shadows and 189 ms without them. Card art and
  a filter on every card made almost no difference there.
- With the processor slowed to a sixth in Chromium, a draw with seven players and 14 cards
  blocks the page for 17 ms, and nothing takes longer than 50.

## Tests

`pnpm lint`, `pnpm test` and `pnpm build` need the WASM package, from `pnpm wasm`.
`pnpm test:e2e` plays the built app in WebKit and Chromium at phone size and in
Chromium on a desktop, and starts its own server on port 3101. Two browsers play a whole
online game under each rule set, and one drops out and returns. Another test sends every
state three times and cuts the connection while cards are moving and being dragged.
A whole game is played by keyboard alone, and every page is checked for contrast in both
themes and for fit with text at 200%. A stand-in for the accounts
service covers matchmaking and history; the server's own tests use the accounts
crate's test double. So does `examples/share-server.rs`, a second server on port 3201 behind
its own copy of the site on 5283, where the tests of shared replays make real links.
`site.spec.ts` opens the built app behind a proxy like the real one, beside another game. Set
`FRONTEND` to take it from a running nginx.
`node scripts/shots.mjs` retakes the review screenshots.

`e2e/audit.ts` measures a page for things that overlap, stick out, are cut off, too small to
tap or covered. `layout.spec.ts` runs it on the main states at four sizes of phone, and
`node scripts/sweep.mjs <out> <webkit|chromium> [filter] [large]` on every state at ten,
with `DECK` for a deck other than the first. It does not judge the cards themselves:
`node scripts/decks.mjs <out>` photographs a full hand in every deck to look at. `WEB_PORT`
and `API_PORT`, and `SHARE_WEB_PORT` and `SHARE_API_PORT`, move all of these to other ports, next to a copy that is already running.

Whole games run with reduced motion, and a shorter test covers normal motion. Long games
log each round with its time per turn, so a slow run can be told from a stuck one. CI gives
WebKit a runner of its own and keeps traces when a test fails.

The browser tests build the server with the `fixed-deal` feature, so every online game is the
same deal and the length of a test does not depend on luck. The feature is off by default and
does not compile in a release build, which is what the image uses. WebKit has no GPU on the CI
runner and took 3 to 4 seconds a turn there while card shadows were still blurred, so its
two-person games get ten minutes.
