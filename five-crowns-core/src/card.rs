use std::fmt;
use std::str::FromStr;

use serde::{Deserialize, Deserializer, Serialize, Serializer};

pub const NUM_SUITS: usize = 5;
pub const NUM_RANKS: usize = 11;
pub const MIN_RANK: u8 = 3;
pub const MAX_RANK: u8 = 13;
/// Distinct card faces: 55 suited cards plus the joker.
pub const NUM_FACES: usize = NUM_SUITS * NUM_RANKS + 1;
pub const DECK_SIZE: usize = 116;

#[derive(Debug, Clone, Copy, PartialEq, Eq, PartialOrd, Ord, Hash, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum Suit {
    Stars,
    Hearts,
    Clubs,
    Spades,
    Diamonds,
}

impl Suit {
    pub const ALL: [Suit; NUM_SUITS] = [
        Suit::Stars,
        Suit::Hearts,
        Suit::Clubs,
        Suit::Spades,
        Suit::Diamonds,
    ];

    fn letter(self) -> char {
        match self {
            Suit::Stars => '*',
            Suit::Hearts => 'H',
            Suit::Clubs => 'C',
            Suit::Spades => 'S',
            Suit::Diamonds => 'D',
        }
    }
}

/// A card face. The two copies of a face are indistinguishable, as they are on
/// a real table, so nothing can leak which copy moved where.
///
/// Serialized as text: rank then suit letter (`"7H"`, `"10*"` for stars), or
/// `"Joker"`.
#[derive(Clone, Copy, PartialEq, Eq, PartialOrd, Ord, Hash)]
pub struct Card(u8);

impl Card {
    pub const JOKER: Card = Card((NUM_FACES - 1) as u8);

    /// Panics if `rank` is outside 3..=13 (11 = jack, 12 = queen, 13 = king).
    pub fn new(rank: u8, suit: Suit) -> Card {
        assert!((MIN_RANK..=MAX_RANK).contains(&rank), "invalid rank {rank}");
        Card(suit as u8 * NUM_RANKS as u8 + rank - MIN_RANK)
    }

    /// Dense index in `0..NUM_FACES`, for counting tables.
    pub fn index(self) -> usize {
        self.0 as usize
    }

    pub fn from_index(index: usize) -> Card {
        assert!(index < NUM_FACES, "invalid card index {index}");
        Card(index as u8)
    }

    pub fn is_joker(self) -> bool {
        self == Card::JOKER
    }

    pub fn rank(self) -> Option<u8> {
        (!self.is_joker()).then_some(self.0 % NUM_RANKS as u8 + MIN_RANK)
    }

    pub fn suit(self) -> Option<Suit> {
        (!self.is_joker()).then(|| Suit::ALL[self.0 as usize / NUM_RANKS])
    }

    /// Jokers and every card of the round's wild rank are wild.
    pub fn is_wild(self, wild_rank: u8) -> bool {
        self.rank().is_none_or(|r| r == wild_rank)
    }

    /// Penalty points when left unused.
    pub fn points(self, wild_rank: u8) -> u16 {
        match self.rank() {
            None => 50,
            Some(r) if r == wild_rank => 20,
            Some(r) => r as u16,
        }
    }

    /// Copies of this face in the full 116-card pack.
    pub fn copies(self) -> u8 {
        if self.is_joker() { 6 } else { 2 }
    }
}

impl fmt::Display for Card {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        match (self.rank(), self.suit()) {
            (Some(rank), Some(suit)) => {
                match rank {
                    11 => write!(f, "J")?,
                    12 => write!(f, "Q")?,
                    13 => write!(f, "K")?,
                    n => write!(f, "{n}")?,
                }
                write!(f, "{}", suit.letter())
            }
            _ => write!(f, "Joker"),
        }
    }
}

impl fmt::Debug for Card {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        fmt::Display::fmt(self, f)
    }
}

impl FromStr for Card {
    type Err = String;

    fn from_str(s: &str) -> Result<Self, Self::Err> {
        let invalid = || format!("invalid card: {s:?}");
        if s == "Joker" {
            return Ok(Card::JOKER);
        }
        let letter = s.chars().next_back().ok_or_else(invalid)?;
        let suit = Suit::ALL
            .into_iter()
            .find(|suit| suit.letter() == letter)
            .ok_or_else(invalid)?;
        let rank = match &s[..s.len() - letter.len_utf8()] {
            "3" => 3,
            "4" => 4,
            "5" => 5,
            "6" => 6,
            "7" => 7,
            "8" => 8,
            "9" => 9,
            "10" => 10,
            "J" => 11,
            "Q" => 12,
            "K" => 13,
            _ => return Err(invalid()),
        };
        Ok(Card::new(rank, suit))
    }
}

impl Serialize for Card {
    fn serialize<S: Serializer>(&self, serializer: S) -> Result<S::Ok, S::Error> {
        serializer.collect_str(self)
    }
}

impl<'de> Deserialize<'de> for Card {
    fn deserialize<D: Deserializer<'de>>(deserializer: D) -> Result<Self, D::Error> {
        String::deserialize(deserializer)?
            .parse()
            .map_err(serde::de::Error::custom)
    }
}

/// Two 58-card decks: five suits of 3 through king, plus three jokers each.
pub fn standard_deck() -> Vec<Card> {
    (0..NUM_FACES)
        .map(Card::from_index)
        .flat_map(|card| std::iter::repeat_n(card, card.copies() as usize))
        .collect()
}

/// Parse a space-separated list of cards. Handy in tests and tools.
pub fn parse_cards(text: &str) -> Result<Vec<Card>, String> {
    text.split_whitespace().map(str::parse).collect()
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn deck_matches_the_rulebook() {
        let deck = standard_deck();
        assert_eq!(deck.len(), DECK_SIZE);
        assert_eq!(deck.iter().filter(|c| c.is_joker()).count(), 6);
        for suit in Suit::ALL {
            for rank in MIN_RANK..=MAX_RANK {
                let card = Card::new(rank, suit);
                assert_eq!(deck.iter().filter(|&&c| c == card).count(), 2);
            }
        }
    }

    #[test]
    fn points_follow_the_wild_rank() {
        let king = Card::new(13, Suit::Stars);
        assert_eq!(king.points(3), 13);
        assert_eq!(king.points(13), 20);
        assert_eq!(Card::JOKER.points(13), 50);
        assert_eq!(Card::new(3, Suit::Clubs).points(4), 3);
        assert_eq!(Card::new(3, Suit::Clubs).points(3), 20);
    }

    #[test]
    fn text_form_round_trips_for_every_face() {
        for index in 0..NUM_FACES {
            let card = Card::from_index(index);
            assert_eq!(card.to_string().parse::<Card>().unwrap(), card);
            let json = serde_json::to_string(&card).unwrap();
            assert_eq!(serde_json::from_str::<Card>(&json).unwrap(), card);
        }
        for bad in ["", "H", "2H", "14H", "7", "7X", "joker", "7é"] {
            assert!(bad.parse::<Card>().is_err(), "{bad:?} should not parse");
        }
    }
}
