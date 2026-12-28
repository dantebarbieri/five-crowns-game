use crate::card::{Card, MIN_RANK, standard_deck};
use crate::error::{GameError, Result};

/// A rule set. The engine asks this trait and never checks which one it has.
pub trait Rules: Send + Sync {
    /// Stable identifier, stored in saves and replays.
    fn id(&self) -> &'static str;

    fn name(&self) -> &'static str;

    fn min_players(&self) -> usize {
        2
    }

    fn max_players(&self) -> usize {
        7
    }

    fn num_rounds(&self) -> usize {
        11
    }

    /// Cards dealt to each player. `round` counts from 0.
    fn hand_size(&self, round: usize) -> usize {
        round + MIN_RANK as usize
    }

    /// The rank that is wild this round: the same number as the hand size.
    fn wild_rank(&self, round: usize) -> u8 {
        self.hand_size(round) as u8
    }

    fn build_deck(&self) -> Vec<Card> {
        standard_deck()
    }

    fn card_points(&self, card: Card, round: usize) -> u16 {
        card.points(self.wild_rank(round))
    }

    fn num_discard_piles(&self, num_players: usize) -> usize;

    /// The pile the first card is flipped onto after the deal, if any.
    fn opening_pile(&self) -> Option<usize>;

    fn discard_target(&self, player: usize) -> usize;

    /// Piles this player may draw from, whether or not they hold any cards.
    fn drawable_piles(&self, player: usize, num_players: usize) -> Vec<usize>;

    /// Cards on top of each discard pile that stay put when the deck runs out
    /// and the rest are shuffled into a new deck.
    ///
    /// The rulebook says to shuffle the discard pile but not what happens to its
    /// top card. Aunt Janet's Rules have no rule for this, because it does not
    /// come up in real play: for them this is this app's own fallback.
    fn cards_kept_on_pile(&self) -> usize {
        1
    }

    /// Full laps of the table before a round is closed without anyone going
    /// out: everyone then gets one last turn and scores as usual. Only aimless
    /// bots reach this; see `docs/design.md` for how far normal play stays
    /// from it.
    fn max_laps_per_round(&self) -> usize {
        100
    }

    /// Lowest total wins, and a tie is a shared win.
    fn winners(&self, totals: &[u32]) -> Vec<usize> {
        let best = totals.iter().min();
        (0..totals.len())
            .filter(|&p| Some(&totals[p]) == best)
            .collect()
    }
}

/// The publisher's rules: one shared discard pile.
#[derive(Debug, Clone, Copy, Default)]
pub struct StandardRules;

impl Rules for StandardRules {
    fn id(&self) -> &'static str {
        "standard"
    }

    fn name(&self) -> &'static str {
        "Standard"
    }

    fn num_discard_piles(&self, _num_players: usize) -> usize {
        1
    }

    fn opening_pile(&self) -> Option<usize> {
        Some(0)
    }

    fn discard_target(&self, _player: usize) -> usize {
        0
    }

    fn drawable_piles(&self, _player: usize, _num_players: usize) -> Vec<usize> {
        vec![0]
    }
}

/// Each player discards onto their own face-up pile, and anyone may draw the
/// top card of any pile, their own included. No card is flipped after the deal.
/// Pile `p` belongs to player `p`.
#[derive(Debug, Clone, Copy, Default)]
pub struct AuntJanetRules;

impl Rules for AuntJanetRules {
    fn id(&self) -> &'static str {
        "aunt_janet"
    }

    fn name(&self) -> &'static str {
        "Aunt Janet's Rules"
    }

    fn num_discard_piles(&self, num_players: usize) -> usize {
        num_players
    }

    fn opening_pile(&self) -> Option<usize> {
        None
    }

    fn discard_target(&self, player: usize) -> usize {
        player
    }

    fn drawable_piles(&self, _player: usize, num_players: usize) -> Vec<usize> {
        (0..num_players).collect()
    }
}

pub const RULES_IDS: [&str; 2] = ["standard", "aunt_janet"];

pub fn rules_by_id(id: &str) -> Result<Box<dyn Rules>> {
    match id {
        "standard" => Ok(Box::new(StandardRules)),
        "aunt_janet" => Ok(Box::new(AuntJanetRules)),
        _ => Err(GameError::UnknownRules(id.to_string())),
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn rounds_go_from_threes_to_kings() {
        let rules = StandardRules;
        assert_eq!(rules.num_rounds(), 11);
        assert_eq!((rules.hand_size(0), rules.wild_rank(0)), (3, 3));
        assert_eq!((rules.hand_size(10), rules.wild_rank(10)), (13, 13));
    }

    #[test]
    fn ties_share_the_win() {
        assert_eq!(StandardRules.winners(&[40, 12, 90, 12]), vec![1, 3]);
    }

    #[test]
    fn ids_round_trip() {
        for id in RULES_IDS {
            assert_eq!(rules_by_id(id).unwrap().id(), id);
        }
        assert!(rules_by_id("nope").is_err());
    }

    #[test]
    fn aunt_janet_opens_every_pile_to_everyone() {
        let rules = AuntJanetRules;
        assert_eq!(rules.num_discard_piles(4), 4);
        assert_eq!(rules.opening_pile(), None);
        for player in 0..4 {
            assert_eq!(rules.discard_target(player), player);
            assert_eq!(rules.drawable_piles(player, 4), vec![0, 1, 2, 3]);
        }
    }
}
