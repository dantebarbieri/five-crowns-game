use crate::card::{Card, NUM_FACES};
use crate::solver::{MAX_CARDS, deadwood_after_discard, discard_options};
use crate::strategy::{DrawSource, StrategyView};

/// A hand with room to try one more card without allocating.
#[derive(Clone, Copy)]
pub struct Trial {
    cards: [Card; MAX_CARDS],
    len: usize,
}

impl Trial {
    pub fn new(kept: &[Card]) -> Trial {
        let mut cards = [Card::JOKER; MAX_CARDS];
        cards[..kept.len()].copy_from_slice(kept);
        Trial {
            cards,
            len: kept.len(),
        }
    }

    /// The hand without one copy of `card`.
    pub fn without(hand: &[Card], card: Card) -> Trial {
        let mut trial = Trial::new(hand);
        let at = hand.iter().position(|&c| c == card).unwrap_or(0);
        trial.cards[at] = trial.cards[trial.len - 1];
        trial.len -= 1;
        trial
    }

    pub fn cards(&self) -> &[Card] {
        &self.cards[..self.len]
    }

    pub fn with(&mut self, card: Card) -> &[Card] {
        self.cards[self.len] = card;
        &self.cards[..self.len + 1]
    }
}

/// The unseen faces and how many copies of each could still turn up.
pub fn unseen_faces(view: &StrategyView) -> Vec<(Card, f64)> {
    let counts = view.unseen();
    (0..NUM_FACES)
        .filter(|&i| counts[i] > 0)
        .map(|i| (Card::from_index(i), counts[i] as f64))
        .collect()
}

/// The pile card that leaves the lowest score after a discard, with that score.
/// Earlier piles win ties.
pub fn best_pile(view: &StrategyView) -> Option<(usize, Card, u16)> {
    let mut trial = Trial::new(view.hand);
    view.drawable
        .iter()
        .filter_map(|&pile| {
            let top = view.pile_top(pile)?;
            let score = deadwood_after_discard(trial.with(top), view.wild_rank);
            Some((pile, top, score))
        })
        .min_by_key(|&(_, _, score)| score)
}

/// Draw from the deck, or from the first open pile if the deck is unavailable.
pub fn deck_or_any(view: &StrategyView) -> DrawSource {
    match view.drawable.first() {
        Some(&pile) if !view.can_draw_from_deck => DrawSource::Pile { pile },
        _ => DrawSource::Deck,
    }
}

/// Nobody has touched the deck for three laps: players are trading the same
/// face-up cards. Every bot but Random then draws from the deck unless a pile
/// lets it go out, which brings in new cards and keeps rounds finite.
pub fn stalled(view: &StrategyView) -> bool {
    let span = 3 * view.num_players;
    view.turns.len() >= span
        && view.turns[view.turns.len() - span..]
            .iter()
            .all(|t| t.source != DrawSource::Deck)
        && best_pile(view).is_none_or(|(_, _, score)| score > 0)
}

/// How well `card` could work with `others`: shared ranks, and same-suit cards
/// close enough for a run.
pub fn affinity(card: Card, others: &[Card], wild_rank: u8) -> f64 {
    let (Some(rank), Some(suit)) = (card.rank(), card.suit()) else {
        return 0.0;
    };
    others
        .iter()
        .filter(|c| !c.is_wild(wild_rank))
        .map(|other| {
            let (Some(r), Some(s)) = (other.rank(), other.suit()) else {
                return 0.0;
            };
            match (r == rank, s == suit, r.abs_diff(rank)) {
                (true, _, _) => 1.0,
                (_, true, 1) => 1.0,
                (_, true, 2) => 0.6,
                _ => 0.0,
            }
        })
        .sum()
}

/// How much a discard is likely to help the players who could take it.
///
/// Zero when nobody can reach it. Wilds help anyone; other cards help a player
/// known to hold matching cards.
pub fn danger(card: Card, view: &StrategyView) -> f64 {
    view.discard_reaches
        .iter()
        .enumerate()
        .map(|(steps, &player)| {
            // Each player in line may take or cover it before the next one.
            let chance = 0.7f64.powi(steps as i32);
            let gain = if card.is_wild(view.wild_rank) {
                3.0
            } else {
                0.3 + affinity(card, &view.known_cards[player], view.wild_rank)
            };
            chance * gain
        })
        .sum()
}

/// Discards sorted by the score they leave, lowest first. Among equal scores
/// the card least connected to the rest of the hand comes first.
pub fn ranked_discards(view: &StrategyView) -> Vec<(Card, u16)> {
    let mut options: Vec<(Card, u16, f64)> = discard_options(view.hand, view.wild_rank)
        .into_iter()
        .map(|(card, score)| {
            let rest = Trial::without(view.hand, card);
            let mut link = affinity(card, rest.cards(), view.wild_rank);
            if card.is_wild(view.wild_rank) {
                link += 100.0;
            }
            (card, score, link)
        })
        .collect();
    options.sort_by(|a, b| a.1.cmp(&b.1).then(a.2.total_cmp(&b.2)));
    options.into_iter().map(|(c, s, _)| (c, s)).collect()
}
