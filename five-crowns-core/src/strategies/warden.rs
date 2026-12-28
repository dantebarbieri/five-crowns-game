use rand::Rng;

use super::common::{Trial, affinity, best_pile, danger, deck_or_any};
use crate::card::Card;
use crate::solver::{deadwood, discard_options};
use crate::strategy::{Complexity, DrawSource, Strategy, StrategyDescription, StrategyView};

/// Keeps a good hand, but would rather lose a few points than feed anyone.
pub struct Warden;

/// Points it will give up to avoid one unit of [`danger`].
const CAUTION: f64 = 4.0;

impl Strategy for Warden {
    fn name(&self) -> &'static str {
        "Warden"
    }

    fn describe(&self) -> StrategyDescription {
        StrategyDescription {
            name: self.name().into(),
            summary: "Watches what everyone picks up and refuses to supply it. Remembers every \
                      card taken from a discard pile and never helps finish the set."
                .into(),
            complexity: Complexity::Medium,
            drawing: "Takes a face-up card that lowers its score by more than a few points, or \
                      a wild simply so that nobody else gets it."
                .into(),
            discarding: "Weighs its own score against how useful each discard would be to the \
                         players who could take it."
                .into(),
            strengths: vec![
                "Starves the player to its left".into(),
                "Almost never gives away a wild".into(),
            ],
            weaknesses: vec![
                "Holds dead cards longer than it should".into(),
                "Cannot guard against cards drawn from the deck".into(),
            ],
        }
    }

    fn choose_draw(&self, view: &StrategyView, _rng: &mut dyn Rng) -> DrawSource {
        let now = deadwood(view.hand, view.wild_rank);
        let wild = view.drawable.iter().copied().find(|&pile| {
            view.pile_top(pile)
                .is_some_and(|c| c.is_wild(view.wild_rank))
        });
        match (best_pile(view), wild) {
            (Some((pile, _, 0)), _) => DrawSource::Pile { pile },
            (_, Some(pile)) if !view.final_turn => DrawSource::Pile { pile },
            (Some((pile, _, score)), _) if score + 4 < now => DrawSource::Pile { pile },
            _ => deck_or_any(view),
        }
    }

    fn choose_discard(&self, view: &StrategyView, _rng: &mut dyn Rng) -> Card {
        let options = discard_options(view.hand, view.wild_rank);
        if let Some(&(card, _)) = options.iter().find(|(_, score)| *score == 0) {
            return card;
        }
        // On its last turn its own score is settled, so caution counts less.
        let caution = if view.final_turn { 0.5 } else { CAUTION };
        let cost = |card: Card, score: u16| {
            let rest = Trial::without(view.hand, card);
            let link = affinity(card, rest.cards(), view.wild_rank);
            score as f64 + caution * danger(card, view) + link
        };
        options
            .iter()
            .min_by(|a, b| cost(a.0, a.1).total_cmp(&cost(b.0, b.1)))
            .expect("a hand is never empty when discarding")
            .0
    }
}
