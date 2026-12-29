use serde::{Deserialize, Serialize};

use crate::card::{Card, MAX_RANK, MIN_RANK, NUM_RANKS, Suit};

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(tag = "type", rename_all = "snake_case")]
pub enum MeldKind {
    /// Three or more cards of one rank, any suits.
    Book { rank: u8 },
    /// Three or more consecutive ranks of one suit, starting at `start`.
    Run { suit: Suit, start: u8 },
}

/// A valid book or run. In a run, `cards[i]` stands for rank `start + i`.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct Meld {
    pub kind: MeldKind,
    pub cards: Vec<Card>,
}

impl Meld {
    /// Recognize a book or run from cards in any order, or return `None`.
    ///
    /// Any number of wilds is allowed, including only wilds. Cards that could
    /// be either (one plain card and wilds) are read as a book.
    pub fn from_cards(cards: &[Card], wild_rank: u8) -> Option<Meld> {
        if cards.len() < 3 {
            return None;
        }
        let (mut wilds, mut naturals): (Vec<Card>, Vec<Card>) =
            cards.iter().partition(|c| c.is_wild(wild_rank));
        naturals.sort();

        let Some(first) = naturals.first() else {
            return Some(Meld {
                kind: MeldKind::Book { rank: wild_rank },
                cards: wilds,
            });
        };
        let rank = first.rank()?;
        if naturals.iter().all(|c| c.rank() == Some(rank)) {
            naturals.append(&mut wilds);
            return Some(Meld {
                kind: MeldKind::Book { rank },
                cards: naturals,
            });
        }

        let suit = first.suit()?;
        if cards.len() > NUM_RANKS || naturals.iter().any(|c| c.suit() != Some(suit)) {
            return None;
        }
        if naturals.windows(2).any(|pair| pair[0] == pair[1]) {
            return None;
        }
        let last = naturals.last()?.rank()?;
        let len = cards.len() as u8;
        if last - rank + 1 > len {
            return None;
        }
        // Spare wilds extend the top of the run first, then the bottom.
        let start = rank.min(MAX_RANK + 1 - len);
        debug_assert!(start >= MIN_RANK);
        let positions = start..start + len;
        let mut slots: Vec<Option<Card>> = positions
            .clone()
            .map(|r| naturals.iter().copied().find(|c| c.rank() == Some(r)))
            .collect();
        // A wild-rank card of this suit goes in its own place when it can.
        let own = (MIN_RANK..=MAX_RANK)
            .contains(&wild_rank)
            .then(|| Card::new(wild_rank, suit));
        if let Some(own) = own
            && positions.contains(&wild_rank)
            && let Some(at) = wilds.iter().position(|&w| w == own)
        {
            slots[(wild_rank - start) as usize] = Some(wilds.remove(at));
        }
        let mut wilds = wilds.into_iter();
        let cards = slots
            .into_iter()
            .map(|slot| slot.or_else(|| wilds.next()))
            .collect::<Option<Vec<Card>>>()?;
        Some(Meld {
            kind: MeldKind::Run { suit, start },
            cards,
        })
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::card::parse_cards;

    fn meld(text: &str, wild: u8) -> Option<Meld> {
        Meld::from_cards(&parse_cards(text).unwrap(), wild)
    }

    fn is_run(text: &str, wild: u8) -> bool {
        matches!(meld(text, wild), Some(m) if matches!(m.kind, MeldKind::Run { .. }))
    }

    fn is_book(text: &str, wild: u8) -> bool {
        matches!(meld(text, wild), Some(m) if matches!(m.kind, MeldKind::Book { .. }))
    }

    #[test]
    fn rulebook_examples() {
        assert!(is_book("8C 8* 8S", 3));
        assert!(is_book("KS KD KH KH", 3));
        assert!(is_book("8S QS Q*", 8));
        assert!(is_book("8* 9D 9D 9H", 8));
        assert!(is_run("5C 6C 7C", 3));
        assert!(is_run("9* 10* J* Q*", 3));
        assert!(is_run("9D 7C JD", 7));
        assert!(is_run("6D 7* 7S 9D", 7));
    }

    #[test]
    fn invalid_melds() {
        for text in [
            "5C 6C",
            "5C 6C 7H",
            "5C 6C 8C",
            "5C 5C 6C",
            "QS KS 3S",
            "5C 5C 6C Joker",
            "8C 8D 9C",
        ] {
            assert_eq!(meld(text, 4), None, "{text}");
        }
    }

    #[test]
    fn wild_only_and_mostly_wild_melds() {
        assert!(is_book("Joker Joker Joker", 5));
        assert!(is_book("5C 5D 5H", 5));
        assert!(is_book("Joker 5D QH", 5));
    }

    #[test]
    fn a_wild_rank_card_can_play_as_itself() {
        let run = meld("Joker 7H 6H 9H", 7).unwrap();
        assert_eq!(run.cards, parse_cards("6H 7H Joker 9H").unwrap());
    }

    #[test]
    fn spare_wilds_never_run_past_the_king() {
        let run = meld("QH KH Joker Joker", 3).unwrap();
        assert_eq!(
            run.kind,
            MeldKind::Run {
                suit: Suit::Hearts,
                start: 10
            }
        );
        assert_eq!(run.cards, parse_cards("Joker Joker QH KH").unwrap());
        assert_eq!(meld("3H 4H 5H 6H 7H 8H 9H 10H JH QH KH Joker", 3), None);
    }
}
