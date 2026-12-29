use rand::Rng;

use super::common::{best_pile, deck_or_any, ranked_discards, stalled};
use crate::card::Card;
use crate::solver::deadwood;
use crate::strategy::{Complexity, DrawSource, Strategy, StrategyDescription, StrategyView};

/// Always takes the lowest score available right now.
pub struct Greedy;

impl Strategy for Greedy {
    fn name(&self) -> &'static str {
        "Greedy"
    }

    fn describe(&self) -> StrategyDescription {
        StrategyDescription {
            name: self.name().into(),
            summary: "Plays every turn as if it were the last. Always leaves itself the lowest \
                      score it can, and never thinks one card ahead."
                .into(),
            complexity: Complexity::Low,
            drawing: "Takes the face-up card that lowers its score the most, if any does. \
                      Otherwise draws from the deck."
                .into(),
            discarding: "Finds the perfect arrangement for every possible discard and keeps the \
                         lowest. Ties go to the card least connected to the rest."
                .into(),
            strengths: vec![
                "Never misses a meld it already has".into(),
                "Hard to catch with a big score".into(),
            ],
            weaknesses: vec![
                "Swaps a promising pair of kings for a useless 3".into(),
                "Slow to go out in long rounds".into(),
            ],
        }
    }

    fn choose_draw(&self, view: &StrategyView, _rng: &mut dyn Rng) -> DrawSource {
        if stalled(view) {
            return deck_or_any(view);
        }
        match best_pile(view) {
            Some((pile, _, score)) if score < deadwood(view.hand, view.wild_rank) => {
                DrawSource::Pile { pile }
            }
            _ => deck_or_any(view),
        }
    }

    fn choose_discard(&self, view: &StrategyView, _rng: &mut dyn Rng) -> Card {
        ranked_discards(view)[0].0
    }
}
