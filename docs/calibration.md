# Bot calibration

How strong each bot is, measured by letting the bots play one another. Every rule set has
its own ratings: `fivecrowns:ffa` for the standard rules and `fivecrowns:janet-ffa` for Aunt
Janet's Rules. Greedy is fixed at 1500 in both, so a rating says how a bot compares with
Greedy **under those rules**. The two lists cannot be compared with each other.

Ratings are approximate. They come from bots only, never from games against people, and
repeating the measurement moves them by about 20 points.

## Results

Engine build `five-crowns-server/0.1.0`, rules version 1. "Ahead of Greedy" is the share of
games in which the bot finishes with a lower total than a Greedy at the same table, with a
tie counted as half. "Seed spread" is how far five separate measurements lie apart.
"Screening wins" is the share of games won at tables of two to seven, Random included.

**Standard**

| Bot | Rating | Ahead of Greedy | Seed spread | Screening wins |
|---|---:|---:|---:|---:|
| Actuary | 1714 | 71% | 16.4 | 36.4% |
| Sprinter | 1687 | 69% | 17.3 | 35.1% |
| Dumper | 1648 | 65% | 11.3 | 28.1% |
| Warden | 1614 | 62% | 16.8 | 27.0% |
| Booker | 1581 | 59% | 12.5 | 25.0% |
| Hoarder | 1523 | 52% | 16.6 | 21.6% |
| Greedy | 1500 | 50% | 0.0 | 16.2% |
| Runner | 1368 | 36% | 14.7 | 10.0% |
| Random | not rated | | | 0.63% |

**Aunt Janet's Rules**

| Bot | Rating | Ahead of Greedy | Seed spread | Screening wins |
|---|---:|---:|---:|---:|
| Actuary | 1658 | 66% | 18.2 | 37.0% |
| Sprinter | 1629 | 63% | 14.9 | 34.6% |
| Warden | 1573 | 58% | 17.7 | 28.0% |
| Dumper | 1553 | 56% | 15.6 | 28.3% |
| Booker | 1511 | 51% | 11.4 | 25.6% |
| Greedy | 1500 | 50% | 0.0 | 22.3% |
| Purist | 1472 | 47% | 18.8 | 22.4% |
| Hoarder | 1325 | 32% | 10.3 | 14.9% |
| Runner | 1207 | 22% | 9.3 | 8.2% |
| Random | not rated | | | 0.45% |

Random wins fewer than 1 game in 100, too few to rate. It keeps its place in the pickers,
marked "not rated".

## Levels

The pickers show a plain word next to each rating. The cutoffs sit in the gaps between groups
of bots, so they describe these ten bots and are not a standard for other games.

| Level | Rating | Finishes ahead of Greedy |
|---|---|---|
| Beginner | under 1400, or not rated | in fewer than 40 of 100 games |
| Easy | 1400 to 1539 | in 40 to 54 |
| Medium | 1540 to 1619 | in 54 to 62 |
| Hard | 1620 to 1649 | in 62 to 65 |
| Expert | 1650 and up | in more than 65 |

The levels are close together at the top because luck is. Even the best bot loses to Greedy
about three times in ten. A few bots sit within the measuring error of a cutoff: Warden and
Dumper under the standard rules, Sprinter and Actuary under Aunt Janet's. The same bot can
have different levels under the two rule sets. Dumper is Hard in the standard game and Medium
when other players can pick from the pile it throws its cards onto.

## Table sizes

One rating has to cover tables of two to seven. The games are split evenly between the six
sizes, because the rated pools accept all of them and there is no record yet of which people
prefer. A larger table compares more pairs of bots per game, so large tables weigh more.
Measured one size at a time:

**Standard**

| Bot | 2 | 3 | 4 | 5 | 6 | 7 |
|---|---:|---:|---:|---:|---:|---:|
| Actuary | 1796 | 1746 | 1729 | 1727 | 1703 | 1704 |
| Sprinter | 1760 | 1725 | 1707 | 1695 | 1683 | 1673 |
| Dumper | 1667 | 1664 | 1648 | 1650 | 1642 | 1649 |
| Warden | 1644 | 1613 | 1616 | 1623 | 1611 | 1610 |
| Booker | 1651 | 1610 | 1590 | 1588 | 1576 | 1573 |
| Hoarder | 1588 | 1555 | 1533 | 1527 | 1517 | 1515 |
| Greedy | 1500 | 1500 | 1500 | 1500 | 1500 | 1500 |
| Runner | 1317 | 1329 | 1336 | 1361 | 1368 | 1386 |

**Aunt Janet's Rules**

| Bot | 2 | 3 | 4 | 5 | 6 | 7 |
|---|---:|---:|---:|---:|---:|---:|
| Actuary | 1750 | 1715 | 1675 | 1668 | 1657 | 1637 |
| Sprinter | 1740 | 1678 | 1655 | 1647 | 1619 | 1609 |
| Warden | 1626 | 1606 | 1593 | 1576 | 1571 | 1562 |
| Dumper | 1620 | 1580 | 1567 | 1563 | 1548 | 1542 |
| Booker | 1617 | 1567 | 1544 | 1525 | 1504 | 1486 |
| Greedy | 1500 | 1500 | 1500 | 1500 | 1500 | 1500 |
| Purist | 1768 | 1620 | 1537 | 1495 | 1447 | 1424 |
| Hoarder | 1564 | 1451 | 1374 | 1341 | 1305 | 1288 |
| Runner | 1264 | 1223 | 1212 | 1211 | 1201 | 1201 |

The order of the strongest bots hardly changes. Under the standard rules every bot stays
within about 70 points from three players up; under Aunt Janet's the ratings drift down
relative to Greedy as tables grow, by about 80 points for most and more for Hoarder. The
strong bots gain at tables of two. **Purist is the exception:** with two players it gives up
nothing and is as strong as Actuary, and with seven it is well below Greedy. Its single
rating is about right only for five or six players.

## Method

`five-crowns-calibrate` uses the shared `game_ratings::calibrate` code.

1. **Screening:** 6,000 games between all bots. One that wins under 1% is left out of the fit.
2. **Five separate fits**, seeds 1 to 5, 16,000 games each. The number doubles until no bot
   differs by more than 25 points between seeds. 16,000 was enough for both rule sets.
3. **One fit over all 80,000 games**, from every pair of different bots at each table.
4. **Checks**, all required by the accounts service before it accepts a file:

| Check | Standard | Aunt Janet |
|---|---|---|
| Largest gap between predicted and actual score in 4,000 new games (limit 0.03) | 0.019 | 0.025 |
| Log-loss in those games, against 0.693 for a coin toss | 0.645 | 0.619 |
| Actuary's rating after 400 games as a new player, against its fitted rating | 1659 ± 31, 1714 | 1614 ± 32, 1658 |
| Fitting made-up results recovers the ratings they were made from | yes | yes |
| 500 games give the same fingerprint twice | yes | yes |

The new-player check ends about 50 points low in both pools, within two of its own error
margins. A strong player should expect to need several hundred games to reach a true rating.

## Repeating it

The same seeds give the same file for any number of threads. Each pool takes about four
minutes on an Apple M5 Max with six.

```bash
cargo run --release -p five-crowns-server --bin five-crowns-calibrate -- \
  --pool fivecrowns:ffa --out calibration/standard.json
cargo run --release -p five-crowns-server --bin five-crowns-calibrate -- \
  --pool fivecrowns:janet-ffa --out calibration/aunt_janet.json
cargo run --release -p five-crowns-server --bin five-crowns-calibrate -- --write-bots
```

Do this after changing a bot, `ENGINE_REV` or the server's version, then update the tables
here. `five-crowns-server/tests/calibration.rs` fails while a committed file belongs to
another build or rules version, or disagrees with `bots.json`. It cannot notice a bot that
plays differently under the same version, so that part is up to you.

## Importing

In the accounts service, `accounts-admin bots sync --manifest bots.json`, then
`accounts-admin calibration import` for each file in `calibration/`. The service must be told
to expect engine build `five-crowns-server/0.1.0` and rules version `1` for this game.
