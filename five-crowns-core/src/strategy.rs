use rand::Rng;
use serde::{Deserialize, Serialize};

use crate::card::{Card, NUM_FACES};
use crate::meld::Meld;
use crate::solver::{Layout, best_layout};

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(tag = "from", rename_all = "snake_case")]
pub enum DrawSource {
    Deck,
    /// A discard pile, always named by index. Standard rules only have pile 0.
    Pile {
        pile: usize,
    },
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
pub struct Drawn {
    pub card: Card,
    pub source: DrawSource,
}

/// A finished turn as everyone at the table saw it.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
pub struct PublicTurn {
    pub player: usize,
    pub source: DrawSource,
    /// The card drawn, if it came from a face-up pile.
    pub drawn: Option<Card>,
    pub discard: Card,
    pub discard_pile: usize,
}

/// Everything one player may legally know when deciding, and nothing else.
///
/// Built by the engine with other players' hands and the deck left out, so a
/// strategy cannot peek even by accident.
#[derive(Debug, Clone, Serialize)]
pub struct StrategyView<'a> {
    pub player: usize,
    pub num_players: usize,
    pub dealer: usize,
    pub round: usize,
    pub num_rounds: usize,
    pub wild_rank: u8,
    /// Own hand, including a card just drawn.
    pub hand: &'a [Card],
    /// Set after drawing and before discarding.
    pub drawn: Option<Drawn>,
    /// Full discard piles, top card last. Every card in them was played face
    /// up, so remembering them is fair.
    pub piles: &'a [Vec<Card>],
    /// Nonempty piles this player may draw from.
    pub drawable: &'a [usize],
    pub can_draw_from_deck: bool,
    pub deck_remaining: usize,
    /// Who could take this player's next discard before it is covered, in turn
    /// order.
    pub discard_reaches: &'a [usize],
    /// Cards each player is sure to hold: taken from a face-up pile and not
    /// seen to leave since, or laid down. Listed once for each copy.
    pub known_cards: &'a [Vec<Card>],
    pub turns: &'a [PublicTurn],
    pub totals: &'a [u32],
    pub went_out: Option<usize>,
    /// This is the player's last turn of the round.
    pub final_turn: bool,
}

impl StrategyView<'_> {
    pub fn pile_top(&self, pile: usize) -> Option<Card> {
        self.piles.get(pile).and_then(|p| p.last().copied())
    }

    /// Copies of each face this player cannot account for: in the deck or in
    /// another hand. Indexed by [`Card::index`].
    pub fn unseen(&self) -> [u8; NUM_FACES] {
        let mut counts = [0u8; NUM_FACES];
        for (index, count) in counts.iter_mut().enumerate() {
            *count = Card::from_index(index).copies();
        }
        let others = self
            .known_cards
            .iter()
            .enumerate()
            .filter(|&(p, _)| p != self.player)
            .flat_map(|(_, cards)| cards);
        for card in self
            .hand
            .iter()
            .chain(self.piles.iter().flatten())
            .chain(others)
        {
            counts[card.index()] = counts[card.index()].saturating_sub(1);
        }
        counts
    }

    /// Turns this player has already finished this round.
    pub fn turns_taken(&self) -> usize {
        self.turns
            .iter()
            .filter(|t| t.player == self.player)
            .count()
    }
}

/// A computer player. Strategies hold no state between decisions: anything
/// they remember is in the view, so games resume and replay exactly.
pub trait Strategy: Send + Sync {
    fn name(&self) -> &'static str;

    fn describe(&self) -> StrategyDescription;

    /// Whether this strategy may be offered under a rule set. The engine
    /// refuses a strategy that does not support the rules in play.
    fn supports(&self, _rules_id: &str) -> bool {
        true
    }

    /// Choose the deck or one of `view.drawable`.
    fn choose_draw(&self, view: &StrategyView, rng: &mut dyn Rng) -> DrawSource;

    /// Choose a card from `view.hand` to discard.
    fn choose_discard(&self, view: &StrategyView, rng: &mut dyn Rng) -> Card;

    /// Arrange the cards kept after the discard. The engine lays the melds down
    /// when they use every card or the turn is the last one.
    fn arrange(&self, kept: &[Card], view: &StrategyView) -> Layout {
        best_layout(kept, view.wild_rank)
    }
}

/// Plain-language account of how a strategy plays, shown in the app.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct StrategyDescription {
    pub name: String,
    pub summary: String,
    pub complexity: Complexity,
    pub drawing: String,
    pub discarding: String,
    pub strengths: Vec<String>,
    pub weaknesses: Vec<String>,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum Complexity {
    Trivial,
    Low,
    Medium,
    High,
}

/// A hand laid down for everyone to see.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct LaidHand {
    pub player: usize,
    pub melds: Vec<Meld>,
    /// Number of cards that did not meld. The cards themselves are shown when
    /// the round is scored.
    pub leftover_count: usize,
}
