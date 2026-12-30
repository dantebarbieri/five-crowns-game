//! What a player's last turn of a round would have been worth with the card on
//! the deck, had they not drawn from a discard pile.
//!
//! Only for a round that is over: until then that card may still be hidden.

use serde::{Deserialize, Serialize};

use crate::card::Card;
use crate::history::{DrawRecord, PlayerResult, RoundHistory};
use crate::rules::Rules;
use crate::solver::best_turn;

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct WhatIf {
    pub player: usize,
    /// The card drawn from a discard pile.
    pub took: Card,
    /// What the hand did score.
    pub points: u32,
    /// `None` if the deck was empty. It would have been shuffled first, so
    /// nobody can say which card was next.
    pub instead: Option<Instead>,
}

/// The best the hand could have been with the card on the deck.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct Instead {
    pub card: Card,
    pub discard: Card,
    #[serde(flatten)]
    pub result: PlayerResult,
}

/// The answer for everyone whose last draw of this finished round came from a
/// discard pile, in seat order.
pub fn what_ifs(round: &RoundHistory, rules: &dyn Rules) -> Vec<WhatIf> {
    let dealt: usize = round.dealt_hands.iter().map(Vec::len).sum();
    let mut deck = &round.deck[dealt + usize::from(round.opening_discard.is_some())..];
    let mut last: Vec<Option<WhatIf>> = vec![None; round.dealt_hands.len()];
    for turn in &round.turns {
        let player = turn.player;
        match &turn.draw {
            DrawRecord::Deck { reshuffled, .. } => {
                if let Some(new) = reshuffled {
                    deck = new;
                }
                deck = &deck[1..];
                last[player] = None;
            }
            DrawRecord::Pile { card: took, .. } => {
                last[player] = Some(WhatIf {
                    player,
                    took: *took,
                    points: round.results[player].points,
                    // Only the last turn of each player lays anything down.
                    instead: turn.melds.as_ref().and(deck.first()).and_then(|&card| {
                        best_with(
                            card,
                            *took,
                            turn.discard,
                            &round.results[player],
                            round,
                            rules,
                        )
                    }),
                });
            }
        }
    }
    last.into_iter().flatten().collect()
}

fn best_with(
    card: Card,
    took: Card,
    discarded: Card,
    result: &PlayerResult,
    round: &RoundHistory,
    rules: &dyn Rules,
) -> Option<Instead> {
    let melded = result.melds.iter().flat_map(|m| &m.cards);
    let mut hand: Vec<Card> = melded.chain(&result.leftover).copied().collect();
    hand.push(discarded);
    let at = hand.iter().position(|&c| c == took)?;
    hand[at] = card;
    let (discard, layout) = best_turn(&hand, round.wild_rank)?;
    let points = layout.leftover.iter();
    Some(Instead {
        card,
        discard,
        result: PlayerResult {
            points: points
                .map(|&c| u32::from(rules.card_points(c, round.round)))
                .sum(),
            melds: layout.melds,
            leftover: layout.leftover,
        },
    })
}
