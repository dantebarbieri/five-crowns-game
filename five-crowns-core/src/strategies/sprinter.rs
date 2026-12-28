use rand::Rng;

use super::common::{Trial, deck_or_any, ranked_discards, stalled, unseen_faces};
use crate::card::Card;
use crate::solver::{loose_cards, loose_cards_after_discard};
use crate::strategy::{Complexity, DrawSource, Strategy, StrategyDescription, StrategyView};

/// Races to go out and does not look at the price of its cards.
pub struct Sprinter;

impl Sprinter {
    /// Average number of loose cards after one more turn.
    fn distance(kept: &Trial, unseen: &[(Card, f64)], wild_rank: u8) -> f64 {
        let mut kept = *kept;
        let (mut sum, mut total) = (0.0, 0.0);
        for &(card, copies) in unseen {
            sum += copies * loose_cards_after_discard(kept.with(card), wild_rank) as f64;
            total += copies;
        }
        sum / f64::max(total, 1.0)
    }
}

impl Strategy for Sprinter {
    fn name(&self) -> &'static str {
        "Sprinter"
    }

    fn describe(&self) -> StrategyDescription {
        StrategyDescription {
            name: self.name().into(),
            summary: "Only wants to go out first. Counts loose cards, not points, so a hand full \
                      of kings one card from done looks perfect."
                .into(),
            complexity: Complexity::Medium,
            drawing: "Takes a face-up card if it leaves fewer loose cards than it has now.".into(),
            discarding: "Checks every card that could come next and keeps the hand that would \
                         have the fewest loose cards after it."
                .into(),
            strengths: vec![
                "Ends rounds before others are ready".into(),
                "Keeps the most flexible hand".into(),
            ],
            weaknesses: vec![
                "Pays heavily when someone else finishes first".into(),
                "Does not care what it feeds the next player".into(),
            ],
        }
    }

    fn choose_draw(&self, view: &StrategyView, _rng: &mut dyn Rng) -> DrawSource {
        if stalled(view) {
            return deck_or_any(view);
        }
        let mut hand = Trial::new(view.hand);
        let now = loose_cards(view.hand, view.wild_rank);
        let best = view
            .drawable
            .iter()
            .filter_map(|&pile| {
                let top = view.pile_top(pile)?;
                Some((
                    pile,
                    loose_cards_after_discard(hand.with(top), view.wild_rank),
                ))
            })
            .min_by_key(|&(_, loose)| loose);
        match best {
            Some((pile, loose)) if loose < now => DrawSource::Pile { pile },
            _ => deck_or_any(view),
        }
    }

    fn choose_discard(&self, view: &StrategyView, _rng: &mut dyn Rng) -> Card {
        let ranked = ranked_discards(view);
        if view.final_turn || ranked[0].1 == 0 {
            return ranked[0].0;
        }
        let unseen = unseen_faces(view);
        ranked
            .iter()
            .filter(|(card, _)| !card.is_wild(view.wild_rank))
            .map(|&(card, _)| {
                let kept = Trial::without(view.hand, card);
                (card, Self::distance(&kept, &unseen, view.wild_rank))
            })
            .min_by(|a, b| a.1.total_cmp(&b.1))
            .map_or(ranked[0].0, |(card, _)| card)
    }
}
