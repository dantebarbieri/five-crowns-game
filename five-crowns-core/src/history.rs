use serde::{Deserialize, Serialize};

use crate::card::Card;
use crate::meld::Meld;
use crate::seed::GameSeed;

/// Complete record of a game, including every hidden card. Never send one to a
/// player while the game is running.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct GameHistory {
    pub engine_rev: u32,
    pub rules: String,
    pub seed: GameSeed,
    pub player_names: Vec<String>,
    pub rounds: Vec<RoundHistory>,
    pub totals: Vec<u32>,
    /// Empty until the game is over.
    pub winners: Vec<usize>,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct RoundHistory {
    /// Counts from 0.
    pub round: usize,
    pub wild_rank: u8,
    pub dealer: usize,
    /// The shuffled deck in the order cards leave it: the deal, the opening
    /// discard if the rules flip one, then draws.
    pub deck: Vec<Card>,
    pub dealt_hands: Vec<Vec<Card>>,
    pub opening_discard: Option<Card>,
    pub turns: Vec<TurnRecord>,
    pub went_out: Option<usize>,
    /// True if nobody went out and the lap limit closed the round.
    pub closed_by_lap_limit: bool,
    pub results: Vec<PlayerResult>,
    /// Running totals after this round.
    pub totals: Vec<u32>,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct TurnRecord {
    pub player: usize,
    pub draw: DrawRecord,
    pub discard: Card,
    /// The pile the discard went onto.
    pub discard_pile: usize,
    /// Melds laid down, when going out or on a last turn.
    pub melds: Option<Vec<Meld>>,
    pub went_out: bool,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(tag = "from", rename_all = "snake_case")]
pub enum DrawRecord {
    Deck {
        card: Card,
        /// The new deck, in draw order, if this draw had to reshuffle.
        #[serde(default, skip_serializing_if = "Option::is_none")]
        reshuffled: Option<Vec<Card>>,
    },
    Pile {
        pile: usize,
        card: Card,
    },
}

/// How one player's hand ended a round.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct PlayerResult {
    pub melds: Vec<Meld>,
    pub leftover: Vec<Card>,
    pub points: u32,
}
