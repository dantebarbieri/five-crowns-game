//! Batches of bot games and the statistics drawn from them.

use serde::{Deserialize, Serialize};

use crate::error::{GameError, Result};
use crate::game::Game;
use crate::history::{DrawRecord, GameHistory};
use crate::rules::rules_by_id;
use crate::strategies::strategy_by_name;
use crate::strategy::Strategy;

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct SimulatorConfig {
    pub rules: String,
    /// One strategy name per seat.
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
    pub seed: u64,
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

/// Running mean and variance (Welford), so a batch never has to be kept.
#[derive(Debug, Clone, Copy, Default)]
struct Running {
    n: f64,
    mean: f64,
    squares: f64,
}

impl Running {
    fn add(&mut self, value: f64) {
        self.n += 1.0;
        let delta = value - self.mean;
        self.mean += delta / self.n;
        self.squares += delta * (value - self.mean);
    }

    fn estimate(&self) -> Estimate {
        let margin = if self.n > 1.0 {
            1.96 * (self.squares / (self.n - 1.0) / self.n).sqrt()
        } else {
            0.0
        };
        Estimate {
            mean: self.mean,
            margin,
        }
    }
}

#[derive(Debug, Clone, Default)]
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
#[derive(Debug, Clone, Default)]
pub struct Tally {
    seats: Vec<SeatTally>,
    turns: Running,
    laps_until_out: Running,
    round_points: Running,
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
        let players = self.seats.len() as f64;
        for (i, (tally, seat)) in self.seats.iter_mut().zip(&game.seats).enumerate() {
            tally.win.add(game.win_share(i));
            tally.score.add(seat.score as f64);
            tally.went_out.add(seat.went_out as f64);
            tally.min = Some(tally.min.map_or(seat.score, |m| m.min(seat.score)));
            tally.max = tally.max.max(seat.score);
            tally.turns += u64::from(seat.turns);
            tally.pile_draws += u64::from(seat.turns - seat.deck_draws);
            tally.other_pile_draws += u64::from(seat.other_pile_draws);
            self.reshuffles += u64::from(seat.reshuffles);
        }
        self.turns.add(game.round_turns.iter().sum::<u32>() as f64);
        let out: Vec<f64> = game
            .round_out_turns
            .iter()
            .flatten()
            .map(|&turn| turn as f64 / players)
            .collect();
        if !out.is_empty() {
            self.laps_until_out
                .add(out.iter().sum::<f64>() / out.len() as f64);
        }
        let rounds = game.round_points.len() as f64;
        let points: u32 = game.round_points.iter().flatten().sum();
        self.round_points.add(points as f64 / rounds / players);
        self.lap_limit_rounds += u64::from(game.rounds_closed_by_lap_limit);
    }

    pub fn summary(&self) -> Summary {
        let share = |part: u64, whole: u64| part as f64 / whole.max(1) as f64;
        Summary {
            num_games: self.turns.n as usize,
            seats: self
                .seats
                .iter()
                .map(|s| SeatSummary {
                    win_rate: s.win.estimate(),
                    score: s.score.estimate(),
                    min_score: s.min.unwrap_or(0),
                    max_score: s.max,
                    went_out: s.went_out.estimate(),
                    pile_draw_share: share(s.pile_draws, s.turns),
                    other_pile_draw_share: share(s.other_pile_draws, s.turns),
                })
                .collect(),
            turns_per_game: self.turns.estimate(),
            laps_until_out: self.laps_until_out.estimate(),
            points_per_round: self.round_points.estimate(),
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

    /// Play game `index` of the batch. Any game can be replayed on its own.
    pub fn play(&self, index: usize) -> Result<GameHistory> {
        let seed = self.config.base_seed.wrapping_add(index as u64);
        play_game(&self.config.rules, &self.strategies, seed)
    }

    pub fn run(&self) -> Result<Vec<GameStats>> {
        (0..self.config.num_games)
            .map(|i| Ok(GameStats::from_history(&self.play(i)?)))
            .collect()
    }
}

/// Play one full game between strategies.
pub fn play_game(
    rules_id: &str,
    strategies: &[Box<dyn Strategy>],
    seed: u64,
) -> Result<GameHistory> {
    let names = strategies.iter().map(|s| s.name().to_string()).collect();
    let mut game = Game::new(rules_by_id(rules_id)?, names, seed)?;
    game.play_out(strategies)?;
    Ok(game.history())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn estimates_match_the_textbook() {
        let mut running = Running::default();
        for value in [2.0, 4.0, 4.0, 4.0, 5.0, 5.0, 7.0, 9.0] {
            running.add(value);
        }
        let Estimate { mean, margin } = running.estimate();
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
}
