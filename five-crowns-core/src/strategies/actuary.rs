use rand::Rng;

use super::common::{Trial, danger, deck_or_any, ranked_discards, stalled, unseen_faces};
use crate::card::Card;
use crate::solver::{deadwood_after_discard, discard_options};
use crate::strategy::{Complexity, DrawSource, Strategy, StrategyDescription, StrategyView};

/// Counts cards and plays for the lowest expected score.
///
/// A hand is valued by averaging over every card that could come next, weighted
/// by how many copies are unaccounted for.
#[derive(Debug, Clone, Copy)]
pub struct Actuary {
    pub weights: Weights,
}

#[derive(Debug, Clone, Copy)]
pub struct Weights {
    /// Points now, against the expected points after one more turn.
    pub now: f64,
    /// Value of each unit of chance to go out next turn.
    pub finish: f64,
    /// Points it will give up to avoid one unit of danger.
    pub caution: f64,
    /// A face-up card must beat the deck's average by this much.
    pub margin: f64,
    /// Discards examined in depth.
    pub width: usize,
}

impl Default for Actuary {
    fn default() -> Self {
        Actuary {
            weights: Weights {
                now: 0.0,
                finish: 10.0,
                caution: 1.0,
                margin: 0.0,
                width: 8,
            },
        }
    }
}

impl Actuary {
    fn value(&self, kept: &Trial, score: u16, unseen: &[(Card, f64)], wild_rank: u8) -> f64 {
        let mut kept = *kept;
        let (mut points, mut finishes, mut total) = (0.0, 0.0, 0.0);
        for &(card, copies) in unseen {
            let next = deadwood_after_discard(kept.with(card), wild_rank);
            points += copies * next as f64;
            if next == 0 {
                finishes += copies;
            }
            total += copies;
        }
        let total = f64::max(total, 1.0);
        self.weights.now * score as f64 + (1.0 - self.weights.now) * points / total
            - self.weights.finish * finishes / total
    }

    /// Value of the best hand reachable by discarding from `hand`.
    fn best_after(
        &self,
        hand: &[Card],
        unseen: &[(Card, f64)],
        view: &StrategyView,
        width: usize,
    ) -> f64 {
        let mut options = discard_options(hand, view.wild_rank);
        options.sort_by_key(|&(_, score)| score);
        if options[0].1 == 0 {
            return -self.weights.finish - 5.0;
        }
        options
            .iter()
            .take(width)
            .map(|&(card, score)| {
                let kept = Trial::without(hand, card);
                self.value(&kept, score, unseen, view.wild_rank)
            })
            .fold(f64::INFINITY, f64::min)
    }
}

impl Strategy for Actuary {
    fn name(&self) -> &'static str {
        "Actuary"
    }

    fn describe(&self) -> StrategyDescription {
        StrategyDescription {
            name: self.name().into(),
            summary: "Counts every card it has seen and works out, for each choice, the average \
                      score it leads to. Patient, unsentimental and very hard to beat."
                .into(),
            complexity: Complexity::High,
            drawing: "Compares the best hand each face-up card would give with the average over \
                      cards that could still be in the deck."
                .into(),
            discarding: "For each discard, tries every unseen card as its next draw, weighted by \
                         how many copies are left. Prefers a low average score, a good chance \
                         of going out, and discards that do not help whoever can reach them."
                .into(),
            strengths: vec![
                "Knows exactly which draws would help and how likely they are".into(),
                "Finds the perfect arrangement every time".into(),
                "Remembers what others have picked up".into(),
            ],
            weaknesses: vec![
                "Looks only one turn ahead".into(),
                "Does not adapt to being ahead or behind".into(),
            ],
        }
    }

    fn choose_draw(&self, view: &StrategyView, _rng: &mut dyn Rng) -> DrawSource {
        if view.drawable.is_empty() || (!view.final_turn && stalled(view)) {
            return deck_or_any(view);
        }
        let unseen = unseen_faces(view);
        let mut hand = Trial::new(view.hand);
        let tops = |view: &StrategyView| -> Vec<(usize, Card)> {
            let mut tops: Vec<(usize, Card)> = Vec::new();
            for &pile in view.drawable {
                if let Some(top) = view.pile_top(pile)
                    && tops.iter().all(|&(_, card)| card != top)
                {
                    tops.push((pile, top));
                }
            }
            tops
        };

        if view.final_turn {
            // Only the score matters now, so compare exact averages.
            let total: f64 = unseen.iter().map(|(_, n)| n).sum();
            let deck: f64 = unseen
                .iter()
                .map(|&(c, n)| n * deadwood_after_discard(hand.with(c), view.wild_rank) as f64)
                .sum::<f64>()
                / f64::max(total, 1.0);
            let best = tops(view)
                .into_iter()
                .map(|(pile, c)| (pile, deadwood_after_discard(hand.with(c), view.wild_rank)))
                .min_by_key(|&(_, score)| score);
            return match best {
                Some((pile, score)) if (score as f64) < deck || !view.can_draw_from_deck => {
                    DrawSource::Pile { pile }
                }
                _ => DrawSource::Deck,
            };
        }

        let best = tops(view)
            .into_iter()
            .map(|(pile, c)| (pile, self.best_after(hand.with(c), &unseen, view, 4)))
            .min_by(|a, b| a.1.total_cmp(&b.1));
        let Some((pile, value)) = best else {
            return deck_or_any(view);
        };
        if !view.can_draw_from_deck {
            return DrawSource::Pile { pile };
        }
        // Every seventh copy, in face order, is an even spread over the ranks
        // and suits at a fraction of the cost.
        let copies: Vec<Card> = unseen
            .iter()
            .flat_map(|&(card, n)| std::iter::repeat_n(card, n as usize))
            .collect();
        let sample: Vec<Card> = copies.iter().copied().skip(3).step_by(7).collect();
        let deck = sample
            .iter()
            .map(|&c| self.best_after(hand.with(c), &unseen, view, 2))
            .sum::<f64>()
            / sample.len().max(1) as f64;
        if sample.is_empty() || value + self.weights.margin < deck {
            DrawSource::Pile { pile }
        } else {
            DrawSource::Deck
        }
    }

    fn choose_discard(&self, view: &StrategyView, _rng: &mut dyn Rng) -> Card {
        let ranked = ranked_discards(view);
        if view.final_turn || ranked[0].1 == 0 {
            let best = ranked[0].1;
            return ranked
                .iter()
                .filter(|(_, score)| *score == best)
                .min_by(|a, b| danger(a.0, view).total_cmp(&danger(b.0, view)))
                .map_or(ranked[0].0, |&(card, _)| card);
        }
        let unseen = unseen_faces(view);
        ranked
            .iter()
            .take(self.weights.width)
            .map(|&(card, score)| {
                let kept = Trial::without(view.hand, card);
                let value = self.value(&kept, score, &unseen, view.wild_rank);
                (card, value + self.weights.caution * danger(card, view))
            })
            .min_by(|a, b| a.1.total_cmp(&b.1))
            .map_or(ranked[0].0, |(card, _)| card)
    }
}
