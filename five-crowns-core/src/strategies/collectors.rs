use rand::Rng;

use super::common::{Trial, best_pile, deck_or_any, ranked_discards, stalled};
use crate::card::Card;
use crate::solver::deadwood_after_discard;
use crate::strategy::{Complexity, DrawSource, Strategy, StrategyDescription, StrategyView};

/// Collects ranks and does not notice runs until they are finished.
pub struct Booker;

/// Collects suits and does not notice books until they are finished.
pub struct Runner;

/// How many plain cards in `hand`, other than one copy of `card`, share its rank.
fn rank_mates(card: Card, hand: &[Card]) -> f64 {
    let same = hand.iter().filter(|c| c.rank() == card.rank()).count();
    same.saturating_sub(1) as f64
}

/// Same-suit neighbors within two ranks, nearer ones counting more.
fn run_mates(card: Card, hand: &[Card]) -> f64 {
    let Some(rank) = card.rank() else { return 0.0 };
    [(1u8, 1.0), (2, 0.6)]
        .into_iter()
        .flat_map(|(gap, weight)| [(rank.wrapping_sub(gap), weight), (rank + gap, weight)])
        .filter(|&(r, _)| {
            hand.iter()
                .any(|c| c.suit() == card.suit() && c.rank() == Some(r))
        })
        .map(|(_, weight)| weight)
        .sum()
}

/// How much of its collection a hand holds. Wilds beat any plain card.
fn collection(hand: &[Card], wild_rank: u8, mates: fn(Card, &[Card]) -> f64) -> f64 {
    hand.iter()
        .map(|&card| {
            if card.is_wild(wild_rank) {
                100.0
            } else {
                mates(card, hand)
            }
        })
        .sum()
}

/// Take the pile card that most improves the collection after the discard it
/// would lead to. An even trade is not worth it: two such bots would swap the
/// same cards forever.
fn take_if_wanted(view: &StrategyView, mates: fn(Card, &[Card]) -> f64) -> DrawSource {
    if let Some((pile, _, 0)) = best_pile(view) {
        return DrawSource::Pile { pile };
    }
    if stalled(view) {
        return deck_or_any(view);
    }
    let now = collection(view.hand, view.wild_rank, mates);
    let wanted = view
        .drawable
        .iter()
        .filter_map(|&pile| {
            let mut hand = view.hand.to_vec();
            hand.push(view.pile_top(pile)?);
            let least = least_wanted(&hand, view.wild_rank, mates);
            let kept = Trial::without(&hand, least);
            Some((pile, collection(kept.cards(), view.wild_rank, mates)))
        })
        .filter(|&(_, worth)| worth > now)
        .max_by(|a, b| a.1.total_cmp(&b.1));
    match wanted {
        Some((pile, _)) => DrawSource::Pile { pile },
        None => deck_or_any(view),
    }
}

fn least_wanted(hand: &[Card], wild_rank: u8, mates: fn(Card, &[Card]) -> f64) -> Card {
    let worth = |card: Card| {
        if card.is_wild(wild_rank) {
            f64::INFINITY
        } else {
            mates(card, hand)
        }
    };
    hand.iter()
        .copied()
        .min_by(|&a, &b| {
            worth(a)
                .total_cmp(&worth(b))
                .then(b.points(wild_rank).cmp(&a.points(wild_rank)))
        })
        .expect("a hand is never empty when discarding")
}

fn drop_least_wanted(view: &StrategyView, mates: fn(Card, &[Card]) -> f64) -> Card {
    let can_finish = view.final_turn || deadwood_after_discard(view.hand, view.wild_rank) == 0;
    if can_finish {
        return ranked_discards(view)[0].0;
    }
    least_wanted(view.hand, view.wild_rank, mates)
}

impl Strategy for Booker {
    fn name(&self) -> &'static str {
        "Booker"
    }

    fn describe(&self) -> StrategyDescription {
        StrategyDescription {
            name: self.name().into(),
            summary: "Sorts its hand by number and never by suit. Loves pairs, and only finds \
                      out it has a run when it lays its hand down."
                .into(),
            complexity: Complexity::Low,
            drawing:
                "Takes wilds and face-up cards that match a rank it holds, if that beats what \
                      it would throw away."
                    .into(),
            discarding: "Drops the card with the fewest matching ranks, most expensive first."
                .into(),
            strengths: vec![
                "Books accept any of five suits, so pairs fill quickly".into(),
                "Good in short rounds".into(),
            ],
            weaknesses: vec![
                "Tears up runs without noticing".into(),
                "Easy to read once it has picked up two of a rank".into(),
            ],
        }
    }

    fn choose_draw(&self, view: &StrategyView, _rng: &mut dyn Rng) -> DrawSource {
        take_if_wanted(view, rank_mates)
    }

    fn choose_discard(&self, view: &StrategyView, _rng: &mut dyn Rng) -> Card {
        drop_least_wanted(view, rank_mates)
    }
}

impl Strategy for Runner {
    fn name(&self) -> &'static str {
        "Runner"
    }

    fn describe(&self) -> StrategyDescription {
        StrategyDescription {
            name: self.name().into(),
            summary: "Sorts its hand by suit and chases long runs. Three of a kind looks to it \
                      like three unrelated cards."
                .into(),
            complexity: Complexity::Low,
            drawing:
                "Takes wilds and face-up cards close to one it holds in the same suit, if that \
                      beats what it would throw away."
                    .into(),
            discarding: "Drops the card with the fewest close neighbors in its suit, most \
                         expensive first."
                .into(),
            strengths: vec!["A long run can use up most of a big hand".into()],
            weaknesses: vec![
                "Only two copies of each card it needs exist".into(),
                "Breaks up finished books".into(),
            ],
        }
    }

    fn choose_draw(&self, view: &StrategyView, _rng: &mut dyn Rng) -> DrawSource {
        take_if_wanted(view, run_mates)
    }

    fn choose_discard(&self, view: &StrategyView, _rng: &mut dyn Rng) -> Card {
        drop_least_wanted(view, run_mates)
    }
}
