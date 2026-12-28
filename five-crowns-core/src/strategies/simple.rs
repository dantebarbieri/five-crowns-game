use rand::{Rng, RngExt};

use super::common::{best_pile, deck_or_any, ranked_discards, stalled};
use crate::card::Card;
use crate::solver::{best_layout, deadwood, deadwood_after_discard};
use crate::strategy::{Complexity, DrawSource, Strategy, StrategyDescription, StrategyView};

/// Uniformly random draws and discards.
pub struct Random;

impl Strategy for Random {
    fn name(&self) -> &'static str {
        "Random"
    }

    fn describe(&self) -> StrategyDescription {
        StrategyDescription {
            name: self.name().into(),
            summary: "Draws from anywhere and discards anything. If a finished hand falls into \
                      its lap, it will notice and go out."
                .into(),
            complexity: Complexity::Trivial,
            drawing: "Picks the deck or an open pile with equal chance.".into(),
            discarding: "Throws away any card with equal chance, jokers included.".into(),
            strengths: vec!["Impossible to read".into()],
            weaknesses: vec![
                "Hands wilds to everyone else".into(),
                "Almost never goes out after the first few rounds".into(),
            ],
        }
    }

    fn choose_draw(&self, view: &StrategyView, rng: &mut dyn Rng) -> DrawSource {
        let choices = view.drawable.len() + usize::from(view.can_draw_from_deck);
        match view.drawable.get(rng.random_range(0..choices.max(1))) {
            Some(&pile) => DrawSource::Pile { pile },
            None => DrawSource::Deck,
        }
    }

    fn choose_discard(&self, view: &StrategyView, rng: &mut dyn Rng) -> Card {
        view.hand[rng.random_range(0..view.hand.len())]
    }
}

/// Always throws the most expensive card that is not in a meld.
pub struct Dumper;

impl Strategy for Dumper {
    fn name(&self) -> &'static str {
        "Dumper"
    }

    fn describe(&self) -> StrategyDescription {
        StrategyDescription {
            name: self.name().into(),
            summary: "Terrified of points. Whatever is not in a finished meld goes out of the \
                      door, most expensive first, unused jokers included."
                .into(),
            complexity: Complexity::Low,
            drawing: "Takes a face-up card only if it finishes or extends a meld right away. \
                      Otherwise draws from the deck."
                .into(),
            discarding: "Discards its most expensive loose card, even one of a promising pair."
                .into(),
            strengths: vec!["Rarely caught with a disastrous hand".into()],
            weaknesses: vec![
                "Breaks up pairs of high cards that were one draw from a book".into(),
                "Feeds unused wilds to its opponents".into(),
            ],
        }
    }

    fn choose_draw(&self, view: &StrategyView, _rng: &mut dyn Rng) -> DrawSource {
        if stalled(view) {
            return deck_or_any(view);
        }
        // A card that melds costs nothing to hold.
        let now = deadwood(view.hand, view.wild_rank);
        let melds = view.drawable.iter().find(|&&pile| {
            view.pile_top(pile).is_some_and(|top| {
                let mut hand = view.hand.to_vec();
                hand.push(top);
                deadwood(&hand, view.wild_rank) <= now
                    && deadwood_after_discard(&hand, view.wild_rank) < now
            })
        });
        match melds {
            Some(&pile) => DrawSource::Pile { pile },
            None => deck_or_any(view),
        }
    }

    fn choose_discard(&self, view: &StrategyView, _rng: &mut dyn Rng) -> Card {
        best_layout(view.hand, view.wild_rank)
            .leftover
            .into_iter()
            .max_by_key(|c| c.points(view.wild_rank))
            .unwrap_or_else(|| ranked_discards(view)[0].0)
    }
}

/// Collects wilds above all else and never lets one go.
pub struct Hoarder;

impl Strategy for Hoarder {
    fn name(&self) -> &'static str {
        "Hoarder"
    }

    fn describe(&self) -> StrategyDescription {
        StrategyDescription {
            name: self.name().into(),
            summary: "Believes wilds solve everything. Digs through the deck for them, grabs any \
                      it sees, and will hold one to the bitter end."
                .into(),
            complexity: Complexity::Low,
            drawing: "Takes any face-up wild, or a card that lets it go out. Otherwise always \
                      digs in the deck, ignoring useful plain cards on the piles."
                .into(),
            discarding: "Never discards a wild while it holds a plain card. Otherwise keeps the \
                         lowest score."
                .into(),
            strengths: vec![
                "Never gives an opponent a wild".into(),
                "Two wilds and any card make a meld".into(),
            ],
            weaknesses: vec![
                "Passes up plain cards that would finish a meld".into(),
                "Pays 50 for a joker it could not use".into(),
            ],
        }
    }

    fn choose_draw(&self, view: &StrategyView, _rng: &mut dyn Rng) -> DrawSource {
        if stalled(view) {
            return deck_or_any(view);
        }
        let wild = view.drawable.iter().copied().find(|&pile| {
            view.pile_top(pile)
                .is_some_and(|c| c.is_wild(view.wild_rank))
        });
        if let Some(pile) = wild {
            return DrawSource::Pile { pile };
        }
        match best_pile(view) {
            Some((pile, _, 0)) => DrawSource::Pile { pile },
            _ => deck_or_any(view),
        }
    }

    fn choose_discard(&self, view: &StrategyView, _rng: &mut dyn Rng) -> Card {
        let ranked = ranked_discards(view);
        ranked
            .iter()
            .find(|(card, _)| !card.is_wild(view.wild_rank))
            .unwrap_or(&ranked[0])
            .0
    }
}
