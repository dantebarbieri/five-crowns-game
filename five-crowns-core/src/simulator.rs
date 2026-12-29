//! Batches of bot games and the statistics drawn from them.

use chacha20::ChaCha12Rng;
use rand::SeedableRng;
use rand::prelude::SliceRandom;
use serde::{Deserialize, Serialize};

use crate::error::{GameError, Result};
use crate::game::Game;
use crate::history::{DrawRecord, GameHistory};
use crate::rules::rules_by_id;
use crate::seed::{GameSeed, mix};
use crate::strategies::strategy_by_name;
use crate::strategy::Strategy;

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct SimulatorConfig {
    pub rules: String,
    /// The bots at the table. Every game seats them in a new random order.
    pub strategies: Vec<String>,
    pub num_games: usize,
    pub base_seed: u64,
}

/// What one seat did over one game.
#[derive(Debug, Clone, Copy, Default, PartialEq, Eq, Serialize, Deserialize)]
pub struct SeatStats {
    pub score: u32,
    pub turns: u32,
    pub deck_draws: u32,
    /// Draws from a pile the previous player discards to. Under standard rules
    /// that is the only pile.
    pub previous_pile_draws: u32,
    pub other_pile_draws: u32,
    pub own_pile_draws: u32,
    pub went_out: u32,
    /// Times this seat's draw emptied the deck and forced a reshuffle.
    pub reshuffles: u32,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct GameStats {
    pub seed: GameSeed,
    pub winners: Vec<usize>,
    pub seats: Vec<SeatStats>,
    /// Turns in each round, all players together.
    pub round_turns: Vec<u32>,
    /// The turn on which someone went out in each round, counting from 1.
    pub round_out_turns: Vec<Option<u32>>,
    /// Points scored in each round, per player.
    pub round_points: Vec<Vec<u32>>,
    pub rounds_closed_by_lap_limit: u32,
}

impl GameStats {
    pub fn from_history(history: &GameHistory) -> GameStats {
        let players = history.player_names.len();
        let mut seats = vec![SeatStats::default(); players];
        for (seat, &score) in seats.iter_mut().zip(&history.totals) {
            seat.score = score;
        }
        // Only a shared pile receives an opening discard.
        for round in &history.rounds {
            let shared = round.opening_discard.is_some();
            for turn in &round.turns {
                let seat = &mut seats[turn.player];
                seat.turns += 1;
                seat.went_out += u32::from(turn.went_out);
                match &turn.draw {
                    DrawRecord::Deck { reshuffled, .. } => {
                        seat.deck_draws += 1;
                        seat.reshuffles += u32::from(reshuffled.is_some());
                    }
                    DrawRecord::Pile { pile, .. } => {
                        let previous = (turn.player + players - 1) % players;
                        if shared || *pile == previous {
                            seat.previous_pile_draws += 1;
                        } else if *pile == turn.player {
                            seat.own_pile_draws += 1;
                        } else {
                            seat.other_pile_draws += 1;
                        }
                    }
                }
            }
        }
        GameStats {
            seed: history.seed,
            winners: history.winners.clone(),
            seats,
            round_turns: history
                .rounds
                .iter()
                .map(|r| r.turns.len() as u32)
                .collect(),
            round_out_turns: history
                .rounds
                .iter()
                .map(|r| r.turns.iter().position(|t| t.went_out))
                .map(|at| at.map(|i| i as u32 + 1))
                .collect(),
            round_points: history
                .rounds
                .iter()
                .map(|r| r.results.iter().map(|p| p.points).collect())
                .collect(),
            rounds_closed_by_lap_limit: history
                .rounds
                .iter()
                .filter(|r| r.closed_by_lap_limit)
                .count() as u32,
        }
    }

    /// The same game with players listed by who they are, not where they sat.
    /// `seating` holds the entrant in each seat.
    pub fn by_entrant(mut self, seating: &[usize]) -> GameStats {
        fn reorder<T: Clone>(seats: &[T], seating: &[usize]) -> Vec<T> {
            let mut order: Vec<usize> = (0..seats.len()).collect();
            order.sort_by_key(|&seat| seating[seat]);
            order.into_iter().map(|seat| seats[seat].clone()).collect()
        }
        self.seats = reorder(&self.seats, seating);
        for points in &mut self.round_points {
            *points = reorder(points, seating);
        }
        for winner in &mut self.winners {
            *winner = seating[*winner];
        }
        self.winners.sort_unstable();
        self
    }

    /// Share of the win: 1 for a sole winner, split evenly on a tie.
    pub fn win_share(&self, seat: usize) -> f64 {
        if self.winners.contains(&seat) {
            1.0 / self.winners.len() as f64
        } else {
            0.0
        }
    }
}

/// A mean with its 95% margin of error (normal approximation).
#[derive(Debug, Clone, Copy, Default, PartialEq, Serialize, Deserialize)]
pub struct Estimate {
    pub mean: f64,
    pub margin: f64,
}

/// Exact running sums, so batches played apart add up to the same result in any
/// order. Values are whole numbers of some unit, which `estimate` divides out.
#[derive(Debug, Clone, Copy, Default, PartialEq, Eq, Serialize, Deserialize)]
struct Running {
    n: u64,
    sum: u64,
    squares: u128,
}

impl Running {
    fn add(&mut self, value: u64) {
        self.n += 1;
        self.sum += value;
        self.squares += u128::from(value).pow(2);
    }

    fn merge(&mut self, other: &Running) {
        self.n += other.n;
        self.sum += other.sum;
        self.squares += other.squares;
    }

    fn estimate(&self, per_unit: u64) -> Estimate {
        if self.n == 0 {
            return Estimate::default();
        }
        let n = self.n as f64;
        let unit = per_unit as f64;
        let margin = if self.n > 1 {
            // n² times the variance, exact until the division.
            let spread = u128::from(self.n) * self.squares - u128::from(self.sum).pow(2);
            1.96 * (spread as f64 / (n * n * (n - 1.0))).sqrt()
        } else {
            0.0
        };
        Estimate {
            mean: self.sum as f64 / n / unit,
            margin: margin / unit,
        }
    }
}

/// Divisible by every number of winners who can share a game, 1 to 7.
const WIN_UNIT: u64 = 420;
/// Divisible by every number of rounds in which someone went out, 1 to 11.
const LAP_UNIT: u64 = 27_720;

#[derive(Debug, Clone, Default, PartialEq, Eq, Serialize, Deserialize)]
struct SeatTally {
    win: Running,
    score: Running,
    went_out: Running,
    min: Option<u32>,
    max: u32,
    turns: u64,
    pile_draws: u64,
    other_pile_draws: u64,
}

/// Results of a batch so far. Every estimate treats one game as one
/// observation, because rounds and seats within a game are not independent.
#[derive(Debug, Clone, Default, PartialEq, Eq, Serialize, Deserialize)]
pub struct Tally {
    seats: Vec<SeatTally>,
    turns: Running,
    laps_until_out: Running,
    points: Running,
    rounds: u64,
    reshuffles: u64,
    lap_limit_rounds: u64,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub struct SeatSummary {
    /// Share of games won, from 0 to 1. A tie is split.
    pub win_rate: Estimate,
    pub score: Estimate,
    pub min_score: u32,
    pub max_score: u32,
    /// Rounds per game in which this seat went out.
    pub went_out: Estimate,
    /// Share of draws taken from any discard pile.
    pub pile_draw_share: f64,
    /// Share of draws from piles other than the previous player's and its own.
    pub other_pile_draw_share: f64,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub struct Summary {
    pub num_games: usize,
    pub seats: Vec<SeatSummary>,
    pub turns_per_game: Estimate,
    /// Laps of the table before someone goes out, averaged over the rounds of a
    /// game.
    pub laps_until_out: Estimate,
    /// Points per player per round.
    pub points_per_round: Estimate,
    pub reshuffles: u64,
    pub rounds_closed_by_lap_limit: u64,
}

impl Tally {
    pub fn new(num_players: usize) -> Tally {
        Tally {
            seats: vec![SeatTally::default(); num_players],
            ..Tally::default()
        }
    }

    pub fn add(&mut self, game: &GameStats) {
        for (i, (tally, seat)) in self.seats.iter_mut().zip(&game.seats).enumerate() {
            let won = game.winners.contains(&i);
            tally.win.add(if won {
                WIN_UNIT / game.winners.len() as u64
            } else {
                0
            });
            tally.score.add(seat.score.into());
            tally.went_out.add(seat.went_out.into());
            tally.min = Some(tally.min.map_or(seat.score, |m| m.min(seat.score)));
            tally.max = tally.max.max(seat.score);
            tally.turns += u64::from(seat.turns);
            tally.pile_draws += u64::from(seat.turns - seat.deck_draws);
            tally.other_pile_draws += u64::from(seat.other_pile_draws);
            self.reshuffles += u64::from(seat.reshuffles);
        }
        self.turns
            .add(game.round_turns.iter().map(|&t| u64::from(t)).sum());
        let out: Vec<u64> = game
            .round_out_turns
            .iter()
            .flatten()
            .map(|&turn| turn.into())
            .collect();
        if !out.is_empty() {
            self.laps_until_out
                .add(out.iter().sum::<u64>() * LAP_UNIT / out.len() as u64);
        }
        self.points.add(
            game.round_points
                .iter()
                .flatten()
                .map(|&p| u64::from(p))
                .sum(),
        );
        self.rounds = game.round_points.len() as u64;
        self.lap_limit_rounds += u64::from(game.rounds_closed_by_lap_limit);
    }

    /// Add games of the same batch that were played elsewhere.
    pub fn merge(&mut self, other: &Tally) {
        for (mine, theirs) in self.seats.iter_mut().zip(&other.seats) {
            mine.win.merge(&theirs.win);
            mine.score.merge(&theirs.score);
            mine.went_out.merge(&theirs.went_out);
            mine.min = mine.min.into_iter().chain(theirs.min).min();
            mine.max = mine.max.max(theirs.max);
            mine.turns += theirs.turns;
            mine.pile_draws += theirs.pile_draws;
            mine.other_pile_draws += theirs.other_pile_draws;
        }
        self.turns.merge(&other.turns);
        self.laps_until_out.merge(&other.laps_until_out);
        self.points.merge(&other.points);
        self.rounds = self.rounds.max(other.rounds);
        self.reshuffles += other.reshuffles;
        self.lap_limit_rounds += other.lap_limit_rounds;
    }

    pub fn summary(&self) -> Summary {
        let players = self.seats.len() as u64;
        let share = |part: u64, whole: u64| part as f64 / whole.max(1) as f64;
        Summary {
            num_games: self.turns.n as usize,
            seats: self
                .seats
                .iter()
                .map(|s| SeatSummary {
                    win_rate: s.win.estimate(WIN_UNIT),
                    score: s.score.estimate(1),
                    min_score: s.min.unwrap_or(0),
                    max_score: s.max,
                    went_out: s.went_out.estimate(1),
                    pile_draw_share: share(s.pile_draws, s.turns),
                    other_pile_draw_share: share(s.other_pile_draws, s.turns),
                })
                .collect(),
            turns_per_game: self.turns.estimate(1),
            laps_until_out: self.laps_until_out.estimate(LAP_UNIT * players),
            points_per_round: self.points.estimate(self.rounds.max(1) * players),
            reshuffles: self.reshuffles,
            rounds_closed_by_lap_limit: self.lap_limit_rounds,
        }
    }
}

pub struct Simulator {
    config: SimulatorConfig,
    strategies: Vec<Box<dyn Strategy>>,
}

impl Simulator {
    /// Fails on an unknown rule set or strategy, or one that does not play the
    /// rule set.
    pub fn new(config: SimulatorConfig) -> Result<Simulator> {
        rules_by_id(&config.rules)?;
        let strategies = config
            .strategies
            .iter()
            .map(|name| strategy_by_name(name))
            .collect::<Result<Vec<_>>>()?;
        if let Some(refused) = strategies.iter().find(|s| !s.supports(&config.rules)) {
            return Err(GameError::UnsupportedStrategy {
                strategy: refused.name().into(),
                rules: config.rules,
            });
        }
        Ok(Simulator { config, strategies })
    }

    fn seed(&self, index: usize) -> u64 {
        self.config.base_seed.wrapping_add(index as u64)
    }

    /// The entrant in each seat of game `index`. Shuffled for every game, because
    /// playing just after a careless bot is worth points.
    pub fn seating(&self, index: usize) -> Vec<usize> {
        const SEATING: u64 = u64::from_le_bytes(*b"seating!");
        let mut seating: Vec<usize> = (0..self.strategies.len()).collect();
        seating.shuffle(&mut ChaCha12Rng::seed_from_u64(mix(&[
            self.seed(index),
            SEATING,
        ])));
        seating
    }

    /// Play game `index` of the batch. Any game can be replayed on its own.
    /// Players are in seat order.
    pub fn play(&self, index: usize) -> Result<GameHistory> {
        let table: Vec<&dyn Strategy> = self
            .seating(index)
            .into_iter()
            .map(|entrant| self.strategies[entrant].as_ref())
            .collect();
        play_table(&self.config.rules, &table, self.seed(index))
    }

    /// Play game `index` and list its players in the order of the config.
    pub fn stats(&self, index: usize) -> Result<GameStats> {
        let stats = GameStats::from_history(&self.play(index)?);
        Ok(stats.by_entrant(&self.seating(index)))
    }

    pub fn run(&self) -> Result<Vec<GameStats>> {
        (0..self.config.num_games).map(|i| self.stats(i)).collect()
    }
}

/// Play one full game between strategies.
pub fn play_game(
    rules_id: &str,
    strategies: &[Box<dyn Strategy>],
    seed: u64,
) -> Result<GameHistory> {
    let table: Vec<&dyn Strategy> = strategies.iter().map(AsRef::as_ref).collect();
    play_table(rules_id, &table, seed)
}

fn play_table(rules_id: &str, table: &[&dyn Strategy], seed: u64) -> Result<GameHistory> {
    let names = table.iter().map(|s| s.name().to_string()).collect();
    let mut game = Game::new(rules_by_id(rules_id)?, names, seed)?;
    while !game.is_over() {
        let seat = game.current_player().unwrap_or(0);
        let action = game.bot_action(table[seat])?;
        game.apply(action)?;
    }
    Ok(game.history())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn estimates_match_the_textbook() {
        let mut running = Running::default();
        for value in [2, 4, 4, 4, 5, 5, 7, 9] {
            running.add(value);
        }
        let Estimate { mean, margin } = running.estimate(1);
        assert!((mean - 5.0).abs() < 1e-12);
        assert!((margin - 1.96 * (32.0_f64 / 7.0 / 8.0).sqrt()).abs() < 1e-12);
    }

    #[test]
    fn a_tally_adds_up() {
        let simulator = Simulator::new(SimulatorConfig {
            rules: "aunt_janet".into(),
            strategies: ["Greedy", "Purist", "Dumper"].map(String::from).to_vec(),
            num_games: 20,
            base_seed: 5,
        })
        .unwrap();
        let games = simulator.run().unwrap();
        let mut tally = Tally::new(3);
        games.iter().for_each(|g| tally.add(g));
        let summary = tally.summary();
        assert_eq!(summary.num_games, 20);
        let wins: f64 = summary.seats.iter().map(|s| s.win_rate.mean).sum();
        assert!((wins - 1.0).abs() < 1e-9);
        let scores: f64 = summary.seats.iter().map(|s| s.score.mean).sum();
        assert!((scores - summary.points_per_round.mean * 33.0).abs() < 1e-6);
        assert_eq!(summary.seats[1].other_pile_draw_share, 0.0);
        assert!(summary.laps_until_out.mean > 0.5);
    }

    #[test]
    fn a_split_batch_adds_up_exactly() {
        let simulator = Simulator::new(SimulatorConfig {
            rules: "standard".into(),
            strategies: ["Greedy", "Dumper", "Runner", "Greedy"]
                .map(String::from)
                .to_vec(),
            num_games: 24,
            base_seed: 77,
        })
        .unwrap();
        let games = simulator.run().unwrap();
        let mut whole = Tally::new(4);
        games.iter().for_each(|g| whole.add(g));
        for workers in [2, 5] {
            let mut merged = Tally::new(4);
            for worker in (0..workers).rev() {
                let mut part = Tally::new(4);
                games
                    .iter()
                    .skip(worker)
                    .step_by(workers)
                    .for_each(|g| part.add(g));
                let text = serde_json::to_string(&part).unwrap();
                merged.merge(&serde_json::from_str(&text).unwrap());
            }
            assert_eq!(merged, whole);
        }
    }

    #[test]
    fn seating_is_fair_and_credited_to_the_right_bot() {
        let simulator = Simulator::new(SimulatorConfig {
            rules: "standard".into(),
            strategies: ["Dumper", "Greedy", "Runner"].map(String::from).to_vec(),
            num_games: 600,
            base_seed: 1,
        })
        .unwrap();
        let mut follows = [0_i32; 3];
        for index in 0..600 {
            let seating = simulator.seating(index);
            let at = seating.iter().position(|&e| e == 0).unwrap();
            follows[seating[(at + 2) % 3]] += 1;
        }
        assert_eq!(follows[0], 0);
        assert!(follows[1].abs_diff(300) < 60, "{follows:?}");
        for index in 0..5 {
            let history = simulator.play(index).unwrap();
            let stats = simulator.stats(index).unwrap();
            for (seat, name) in history.player_names.iter().enumerate() {
                let entrant = ["Dumper", "Greedy", "Runner"]
                    .iter()
                    .position(|n| n == name)
                    .unwrap();
                assert_eq!(stats.seats[entrant].score, history.totals[seat]);
                assert_eq!(
                    stats.winners.contains(&entrant),
                    history.winners.contains(&seat)
                );
            }
        }
    }
}
