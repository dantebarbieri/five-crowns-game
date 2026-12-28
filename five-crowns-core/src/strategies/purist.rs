use rand::Rng;

use super::Actuary;
use crate::card::Card;
use crate::solver::Layout;
use crate::strategy::{Complexity, DrawSource, Strategy, StrategyDescription, StrategyView};

/// Plays Aunt Janet's Rules as if they were the original game: the deck, or the
/// discard of the player just before it, and nothing else.
///
/// Wraps another strategy and hides the other piles only when it draws. All
/// other reasoning is the wrapped strategy's own, so playing the two against
/// each other measures what the extra piles are worth.
pub struct Purist {
    inner: Box<dyn Strategy>,
}

impl Purist {
    pub const NAME: &'static str = "Purist";

    pub fn wrapping(inner: Box<dyn Strategy>) -> Self {
        Purist { inner }
    }
}

impl Default for Purist {
    fn default() -> Self {
        Purist::wrapping(Box::new(Actuary::default()))
    }
}

impl Strategy for Purist {
    fn name(&self) -> &'static str {
        Self::NAME
    }

    fn supports(&self, rules_id: &str) -> bool {
        rules_id == "aunt_janet"
    }

    fn describe(&self) -> StrategyDescription {
        StrategyDescription {
            name: self.name().into(),
            summary: format!(
                "Has read the official rulebook and sees no reason to learn a second one. \
                 Surrounded by piles of free cards, it stares straight ahead and draws from the \
                 deck or the player before it, exactly as the publisher intended. Underneath \
                 the stubbornness is a full-strength {}.",
                self.inner.name()
            ),
            complexity: Complexity::High,
            drawing: format!(
                "Considers only the deck and the previous player's pile. If that pile is empty, \
                 it draws from the deck. Between those two it chooses as {} would.",
                self.inner.name()
            ),
            discarding: format!("Exactly as {} does.", self.inner.name()),
            strengths: vec![
                "Plays the original game very well".into(),
                "Immune to peer pressure".into(),
            ],
            weaknesses: vec![
                "This is not the original game".into(),
                "Will walk past the joker it needs, on principle".into(),
            ],
        }
    }

    fn choose_draw(&self, view: &StrategyView, rng: &mut dyn Rng) -> DrawSource {
        let before = (view.player + view.num_players - 1) % view.num_players;
        let proper: Vec<usize> = view
            .drawable
            .iter()
            .copied()
            .filter(|&pile| pile == before)
            .collect();
        if proper.is_empty() && view.can_draw_from_deck {
            return DrawSource::Deck;
        }
        if proper.is_empty() {
            return self.inner.choose_draw(view, rng);
        }
        self.inner.choose_draw(
            &StrategyView {
                drawable: &proper,
                ..view.clone()
            },
            rng,
        )
    }

    fn choose_discard(&self, view: &StrategyView, rng: &mut dyn Rng) -> Card {
        self.inner.choose_discard(view, rng)
    }

    fn arrange(&self, kept: &[Card], view: &StrategyView) -> Layout {
        self.inner.arrange(kept, view)
    }
}
