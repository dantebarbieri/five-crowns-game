//! Postgame analysis. Only the replay driver can see the game; all comparisons
//! take the acting player's view before the action and never the next card.
use crate::card::Card;
use crate::error::{GameError, Result};
use crate::game::PlayerAction::{self, *};
use crate::save::SavedGame;
use crate::solver::{deadwood_after_discard, discard_options};
use crate::strategies::common::{Trial, unseen_faces};
use crate::strategy::StrategyView;
use serde::Serialize;

#[derive(Clone, Debug, Serialize, PartialEq)]
pub struct Decision {
    pub grade: &'static str,
    pub index: usize,
    pub round: usize,
    pub kind: &'static str,
    pub played: String,
    pub alternative: String,
    pub cost: f64,
    pub other_cost: f64,
}

#[derive(Clone, Debug, Default, Serialize, PartialEq)]
pub struct Review {
    pub moves: Vec<Decision>,
    pub draws: usize,
    pub luck: f64,
    pub estimate: Option<Estimate>,
}

#[derive(Clone, Debug, Serialize, PartialEq)]
pub struct Estimate {
    pub rating: i32,
    pub lower: i32,
    pub upper: i32,
}

impl Review {
    // Cap outliers so a single missed meld cannot dominate a game.
    pub fn loss(&self) -> f64 {
        self.moves
            .iter()
            .map(|m| (m.cost - m.other_cost).clamp(0., 15.))
            .sum::<f64>()
            / self.moves.len().max(1) as f64
    }

    fn estimate(&self, rules: &str) -> Option<Estimate> {
        let loss = self.loss();
        if self.moves.len() < 32 {
            return None;
        }
        // Reproduce with examples/review_calibration.rs. Radius rounds the
        // held-out 90th percentile of absolute error up to the next ten.
        let (intercept, slope, radius) = match rules {
            "standard" if loss <= 2.5 => (1694., 272., 110),
            "aunt_janet" if loss <= 3.5 => (1630., 287., 150),
            _ => return None,
        };
        let rating = (intercept - slope * loss.ln_1p()).round() as i32;
        Some(Estimate {
            rating,
            lower: rating - radius,
            upper: rating + radius,
        })
    }
}

// When the deck runs out, the next shuffle is entirely public.
fn candidates(v: &StrategyView, kept: usize) -> Vec<(Card, f64)> {
    if v.deck_remaining > 0 {
        return unseen_faces(v);
    }
    v.piles
        .iter()
        .flat_map(|p| &p[..p.len().saturating_sub(kept)])
        .map(|&c| (c, 1.))
        .collect()
}

fn average(mut hand: Trial, wild: u8, cards: &[(Card, f64)]) -> f64 {
    let mut total = 0.;
    let mut points = 0.;
    for &(c, n) in cards {
        total += n;
        points += n * f64::from(deadwood_after_discard(hand.with(c), wild));
    }
    points / total.max(1.)
}

fn grade(kind: &str, saved: f64, sacrifice: bool) -> &'static str {
    if kind == "pass" && saved.abs() <= 0.05 {
        "Missed exit"
    } else if saved.abs() <= 0.05 {
        "Close"
    } else if saved >= 3. && sacrifice {
        "Brilliant"
    } else if saved >= 5. {
        "Great"
    } else if saved > 0. {
        "Best"
    } else if saved > -3. {
        "Inaccuracy"
    } else if saved > -10. {
        "Mistake"
    } else {
        "Blunder"
    }
}

fn compare(
    v: &StrategyView,
    index: usize,
    kind: &'static str,
    played: (String, f64),
    options: Vec<(String, f64)>,
) -> Option<Decision> {
    let (alternative, other_cost) = options
        .into_iter()
        .filter(|o| o.0 != played.0)
        .min_by(|a, b| a.1.total_cmp(&b.1))?;
    Some(Decision {
        grade: grade(kind, other_cost - played.1, false),
        index,
        round: v.round + 1,
        kind,
        played: played.0,
        cost: played.1,
        alternative,
        other_cost,
    })
}

fn draw(
    v: &StrategyView,
    index: usize,
    pile: Option<usize>,
    kept: usize,
) -> (Option<Decision>, Option<f64>) {
    let mut options = vec![];
    let mut hand = Trial::new(v.hand);
    let deck = v
        .can_draw_from_deck
        .then(|| average(hand, v.wild_rank, &candidates(v, kept)));
    if let Some(cost) = deck {
        options.push(("Deck".into(), cost))
    }
    for &p in v.drawable {
        let card = v.pile_top(p).unwrap();
        options.push((
            format!("{card} from pile {}", p + 1),
            f64::from(deadwood_after_discard(hand.with(card), v.wild_rank)),
        ));
    }
    let choice = match pile {
        None => 0,
        Some(p) => usize::from(deck.is_some()) + v.drawable.iter().position(|&i| i == p).unwrap(),
    };
    (
        compare(v, index, "draw", options[choice].clone(), options),
        deck.filter(|_| pile.is_none()),
    )
}

fn discard(
    v: &StrategyView,
    index: usize,
    action: &PlayerAction,
    card: Card,
    kept: usize,
) -> Option<Decision> {
    let scores = discard_options(v.hand, v.wild_rank);
    // A non-obvious discard accepts more deadwood now to improve the forecast.
    let sacrifice = scores
        .iter()
        .find(|(c, _)| *c == card)
        .is_some_and(|(_, paid)| scores.iter().any(|(_, cost)| cost < paid));
    let finish = !v.final_turn && scores.iter().any(|s| s.1 == 0);
    let cards = candidates(v, kept);
    let forecast = !v.final_turn && !finish && !cards.is_empty();
    let mut options = vec![];
    let mut played = None;
    for (c, score) in scores {
        let hand = Trial::without(v.hand, c);
        let cost = if forecast {
            average(hand, v.wild_rank, &cards)
        } else {
            f64::from(score)
        };
        let label = if finish && score == 0 {
            format!("Go out with {c} discarded")
        } else {
            format!("Discard {c}")
        };
        if c == card {
            played = Some(match action {
                LayDown { melds, .. } => {
                    let points = |c: &Card| f64::from(c.points(v.wild_rank));
                    let paid = hand.cards().iter().map(points).sum::<f64>()
                        - melds.iter().flatten().map(points).sum::<f64>();
                    if paid > cost {
                        (format!("Discard {c} with missed melds"), paid)
                    } else {
                        (label.clone(), cost)
                    }
                }
                Discard { .. } if finish && score == 0 => {
                    (format!("Keep playing after discarding {c}"), cost)
                }
                _ => (label.clone(), cost),
            });
        }
        options.push((label, cost));
    }
    let kind = if forecast {
        "next"
    } else if finish && matches!(action, Discard { .. }) {
        "pass"
    } else if finish {
        "finish"
    } else if v.final_turn {
        "score"
    } else {
        "now"
    };
    let mut choice = compare(v, index, kind, played?, options)?;
    if forecast && sacrifice {
        choice.grade = grade(kind, choice.other_cost - choice.cost, true);
    }
    Some(choice)
}

impl SavedGame {
    pub fn review(&self, seat: usize) -> Result<Review> {
        if !self.is_current() || seat >= self.seats.len() || !self.game()?.is_over() {
            return Err(GameError::InvalidSave(
                "Review needs a finished game and a valid seat".into(),
            ));
        }
        let mut game = self.game_at(0)?;
        let kept = game.rules().cards_kept_on_pile();
        let mut review = Review::default();
        let mut expected = None;
        for (index, action) in self.actions.iter().enumerate() {
            if game.current_player() == Some(seat) {
                let decision = game.with_strategy_view(seat, |v| match action {
                    DrawFromDeck => {
                        let (choice, cost) = draw(v, index, None, kept);
                        expected = cost;
                        choice
                    }
                    DrawFromPile { pile } => draw(v, index, Some(*pile), kept).0,
                    Discard { card }
                    | GoOut { discard: card, .. }
                    | LayDown { discard: card, .. } => {
                        if let Some(cost) = expected.take() {
                            review.draws += 1;
                            review.luck +=
                                cost - f64::from(deadwood_after_discard(v.hand, v.wild_rank));
                        }
                        discard(v, index, action, *card, kept)
                    }
                    ContinueToNextRound => None,
                });
                review.moves.extend(decision);
            }
            game.apply(action.clone())?;
        }
        review.estimate = review.estimate(&self.rules);
        Ok(review)
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::game::Game;
    use crate::rules::{RULES_IDS, rules_by_id};
    use crate::simulator::play_game;
    use crate::strategies::strategy_by_name;

    #[test]
    fn grades_distinguish_forecast_sacrifices_and_unpriced_exits() {
        assert_eq!(grade("pass", 0., false), "Missed exit");
        assert_eq!(grade("next", 3., true), "Brilliant");
        assert_eq!(grade("next", 3., false), "Best");
        assert_eq!(grade("draw", 5., false), "Great");
        assert_eq!(grade("draw", -0.05, false), "Close");
        assert_eq!(grade("score", -3., false), "Mistake");
        assert_eq!(grade("score", -10., false), "Blunder");
    }

    #[test]
    fn hidden_cards_cannot_change_a_recommendation() {
        for rules in RULES_IDS {
            let mut g = Game::new(
                rules_by_id(rules).unwrap(),
                vec!["A".into(), "B".into()],
                42,
            )
            .unwrap();
            let p = g.current_player().unwrap();
            let first = |g: &Game| g.with_strategy_view(p, |v| draw(v, 0, None, 1));
            let before = first(&g);
            assert_eq!(
                before.0.is_none(),
                g.view(Some(p)).drawable_piles.is_empty()
            );
            g.scramble_hidden(Some(p), 123);
            assert_eq!(first(&g), before);
            g.apply(DrawFromDeck).unwrap();
            let second = |g: &Game| {
                g.with_strategy_view(p, |v| {
                    discard(v, 1, &Discard { card: v.hand[0] }, v.hand[0], 1)
                })
            };
            let before = second(&g).unwrap();
            g.scramble_hidden(Some(p), 456);
            assert_eq!(second(&g).unwrap(), before);
        }
    }

    #[test]
    fn only_finished_games_and_supported_samples_are_rated() {
        for rules in RULES_IDS {
            let bots = ["Dumper", "Greedy"].map(|name| strategy_by_name(name).unwrap());
            let mut save = SavedGame::from_simulation(&play_game(rules, &bots, 12).unwrap());
            let mut review = save.review(0).unwrap();
            let estimate = review.estimate.as_ref().unwrap();
            assert!(estimate.lower < estimate.rating && estimate.rating < estimate.upper);
            assert!(review.draws > 0 && review.luck.is_finite());
            assert!(review.moves.iter().any(|m| m.cost < m.other_cost));
            assert!(review.moves.iter().any(|m| m.cost > m.other_cost));
            assert!(review.moves.iter().all(|m| m.played != m.alternative
                && save.game_at(m.index).unwrap().current_player() == Some(0)));
            for m in &mut review.moves {
                m.cost = m.other_cost + 10.;
            }
            assert!(review.estimate(rules).is_none());
            review.moves.truncate(5);
            for m in &mut review.moves {
                m.cost = 0.;
            }
            assert!(review.estimate(rules).is_none());
            save.actions.pop();
            assert!(save.review(0).is_err());
        }
    }
}
