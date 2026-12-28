//! Batches of bot games and the statistics drawn from them.

use serde::{Deserialize, Serialize};

use crate::error::Result;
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

#[derive(Debug, Clone, Default, PartialEq, Serialize, Deserialize)]
pub struct SeatSummary {
    pub win_rate: f64,
    pub average_score: f64,
    pub min_score: u32,
    pub max_score: u32,
    pub rounds_won: f64,
}

#[derive(Debug, Clone, Default, PartialEq, Serialize, Deserialize)]
pub struct AggregateStats {
    pub num_games: usize,
    pub seats: Vec<SeatSummary>,
    pub average_turns_per_round: f64,
    pub average_turns_per_game: f64,
}

impl AggregateStats {
    pub fn new(games: &[GameStats]) -> AggregateStats {
        let Some(first) = games.first() else {
            return AggregateStats::default();
        };
        let n = games.len() as f64;
        let turns: f64 = games.iter().flat_map(|g| &g.round_turns).sum::<u32>() as f64;
        let rounds: usize = games.iter().map(|g| g.round_turns.len()).sum();
        let seats = (0..first.seats.len())
            .map(|seat| {
                let scores = || games.iter().map(|g| g.seats[seat].score);
                SeatSummary {
                    win_rate: games.iter().map(|g| g.win_share(seat)).sum::<f64>() / n,
                    average_score: scores().sum::<u32>() as f64 / n,
                    min_score: scores().min().unwrap_or(0),
                    max_score: scores().max().unwrap_or(0),
                    rounds_won: games.iter().map(|g| g.seats[seat].went_out).sum::<u32>() as f64
                        / n,
                }
            })
            .collect();
        AggregateStats {
            num_games: games.len(),
            seats,
            average_turns_per_round: turns / rounds.max(1) as f64,
            average_turns_per_game: turns / n,
        }
    }
}

pub struct Simulator {
    config: SimulatorConfig,
    strategies: Vec<Box<dyn Strategy>>,
}

impl Simulator {
    /// Fails on an unknown rule set or strategy. A strategy that does not play
    /// the rule set fails on its first move.
    pub fn new(config: SimulatorConfig) -> Result<Simulator> {
        rules_by_id(&config.rules)?;
        let strategies = config
            .strategies
            .iter()
            .map(|name| strategy_by_name(name))
            .collect::<Result<_>>()?;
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
