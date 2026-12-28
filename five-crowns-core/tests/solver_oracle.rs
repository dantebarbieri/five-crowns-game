//! Checks the solver against a brute force that shares none of its logic: it
//! tests every subset of the hand for being a meld by trying to lay the cards
//! out one position at a time, then tries every way to split the hand.

use chacha20::ChaCha12Rng;
use five_crowns_core::card::{Card, MAX_RANK, MIN_RANK, Suit, parse_cards, standard_deck};
use five_crowns_core::meld::Meld;
use five_crowns_core::solver::{best_layout, deadwood, deadwood_after_discard, discard_options};
use rand::prelude::SliceRandom;
use rand::{RngExt, SeedableRng};

fn wild(card: Card, wild_rank: u8) -> bool {
    card == Card::JOKER || card.rank() == Some(wild_rank)
}

fn oracle_is_meld(cards: &[Card], wild_rank: u8) -> bool {
    if cards.len() < 3 {
        return false;
    }
    let book = (MIN_RANK..=MAX_RANK).any(|rank| {
        cards
            .iter()
            .all(|&c| wild(c, wild_rank) || c.rank() == Some(rank))
    });
    let run = || {
        Suit::ALL.into_iter().any(|suit| {
            (MIN_RANK..=MAX_RANK).any(|start| {
                let end = start as usize + cards.len() - 1;
                if end > MAX_RANK as usize {
                    return false;
                }
                let mut hand = cards.to_vec();
                (start..=end as u8).all(|rank| {
                    let exact = hand.iter().position(|&c| c == Card::new(rank, suit));
                    match exact.or_else(|| hand.iter().position(|&c| wild(c, wild_rank))) {
                        Some(at) => {
                            hand.swap_remove(at);
                            true
                        }
                        None => false,
                    }
                })
            })
        })
    };
    book || run()
}

fn oracle_deadwood(hand: &[Card], wild_rank: u8) -> u16 {
    let size = 1usize << hand.len();
    let is_meld: Vec<bool> = (0..size)
        .map(|mask| {
            let cards: Vec<Card> = (0..hand.len())
                .filter(|i| mask >> i & 1 == 1)
                .map(|i| hand[i])
                .collect();
            oracle_is_meld(&cards, wild_rank)
        })
        .collect();
    let mut best = vec![0u16; size];
    for mask in 1..size {
        let low = mask.isolate_lowest_one();
        let rest = mask & !low;
        let mut value = best[rest] + hand[low.trailing_zeros() as usize].points(wild_rank);
        let mut sub = rest;
        while sub > 0 {
            if is_meld[sub | low] {
                value = value.min(best[rest & !sub]);
            }
            sub = (sub - 1) & rest;
        }
        best[mask] = value;
    }
    best[size - 1]
}

fn check_hand(hand: &[Card], wild_rank: u8) {
    let expected = oracle_deadwood(hand, wild_rank);
    assert_eq!(deadwood(hand, wild_rank), expected, "{hand:?} w{wild_rank}");

    let layout = best_layout(hand, wild_rank);
    assert_eq!(layout.points, expected);
    let left: u16 = layout.leftover.iter().map(|c| c.points(wild_rank)).sum();
    assert_eq!(left, expected, "{hand:?} w{wild_rank} {layout:?}");
    let mut placed = layout.leftover.clone();
    for meld in &layout.melds {
        assert!(oracle_is_meld(&meld.cards, wild_rank), "{meld:?}");
        placed.extend(&meld.cards);
    }
    placed.sort();
    let mut sorted = hand.to_vec();
    sorted.sort();
    assert_eq!(placed, sorted);
}

fn check_discards(hand: &[Card], wild_rank: u8) {
    let mut best = u16::MAX;
    for (card, points) in discard_options(hand, wild_rank) {
        let mut rest = hand.to_vec();
        rest.swap_remove(rest.iter().position(|&c| c == card).unwrap());
        let expected = oracle_deadwood(&rest, wild_rank);
        assert_eq!(points, expected, "{hand:?} minus {card} w{wild_rank}");
        best = best.min(expected);
    }
    assert_eq!(
        deadwood_after_discard(hand, wild_rank),
        best,
        "{hand:?} w{wild_rank}"
    );
}

/// Hands from a narrowed pack, so that melds, duplicates and wilds are common.
fn dense_hand(rng: &mut ChaCha12Rng, len: usize, wild_rank: u8) -> Vec<Card> {
    let suits = rng.random_range(1..=5usize);
    let low = rng.random_range(MIN_RANK..=MAX_RANK - 3);
    let high = rng.random_range(low + 3..=MAX_RANK);
    let wilds = rng.random_range(0..=6usize);
    let mut deck: Vec<Card> = standard_deck();
    deck.shuffle(rng);
    let mut wild_seen = 0;
    let mut hand: Vec<Card> = Vec::new();
    let mut spare = Vec::new();
    for card in deck {
        let fits = if wild(card, wild_rank) {
            wild_seen += 1;
            wild_seen <= wilds
        } else {
            (low..=high).contains(&card.rank().unwrap()) && (card.suit().unwrap() as usize) < suits
        };
        if fits {
            hand.push(card);
        } else {
            spare.push(card);
        }
    }
    hand.extend(spare);
    hand.truncate(len);
    hand
}

fn scaled(release: usize) -> usize {
    if cfg!(debug_assertions) {
        release / 20
    } else {
        release
    }
}

#[test]
fn random_small_hands_match_brute_force() {
    let mut rng = ChaCha12Rng::seed_from_u64(1);
    let mut deck = standard_deck();
    for _ in 0..scaled(40_000) {
        let len = rng.random_range(1..=9);
        let wild_rank = rng.random_range(MIN_RANK..=MAX_RANK);
        deck.shuffle(&mut rng);
        check_hand(&deck[..len], wild_rank);
        let dense = dense_hand(&mut rng, len, wild_rank);
        check_hand(&dense, wild_rank);
    }
}

#[test]
fn every_discard_matches_brute_force() {
    let mut rng = ChaCha12Rng::seed_from_u64(2);
    for _ in 0..scaled(12_000) {
        let len = rng.random_range(4..=9);
        let wild_rank = rng.random_range(MIN_RANK..=MAX_RANK);
        let hand = dense_hand(&mut rng, len, wild_rank);
        check_discards(&hand, wild_rank);
    }
}

#[test]
fn full_size_hands_match_brute_force() {
    let mut rng = ChaCha12Rng::seed_from_u64(3);
    for i in 0..scaled(1_200) {
        let len = 10 + i % 5;
        let wild_rank = rng.random_range(MIN_RANK..=MAX_RANK);
        let hand = dense_hand(&mut rng, len, wild_rank);
        check_hand(&hand, wild_rank);
    }
}

#[test]
fn awkward_hands_match_brute_force() {
    for (text, wild_rank) in [
        // Two overlapping runs that share ranks through both copies.
        ("4H 5H 6H 6H 7H 8H 5H 7H", 3),
        // Every card belongs to both a book and a run.
        ("5H 6H 7H 5C 6C 7C 5D 6D 7D", 3),
        ("5H 6H 7H 5C 6C 7C 5D 6D 7D 8D", 3),
        // The book must give up exactly one card to each of two runs.
        ("8H 8C 8D 8* 8S 9S 10S 6H 7H", 3),
        // One wild, three places that want it.
        ("5H 7H 9C 9D JS QS Joker", 3),
        // Wild-rank cards that would fit naturally in a run.
        ("6H 7H 8H 7C 7D 10S", 7),
        ("3H 4H 5H 6H 7H 8H 9H 10H JH QH KH Joker", 4),
        ("3H 4H 5H 6H 7H 8H 9H 10H JH QH KH Joker Joker", 3),
        ("3H 4H 5H 6H 7H 8H 9H 10H JH QH KH 3H 4H 5H", 6),
        // Runs pinned to the ends of the suit.
        ("3S 4S Joker QS KS KC", 9),
        ("QS KS 3S 4S", 9),
        // Wilds only, and exact triples.
        ("Joker Joker Joker 9C 9D", 9),
        ("8H 8C 8D KH KC KD", 5),
        ("8H 8C 8D KH KC KD 4S 5S 6S", 7),
        // Many wilds and nothing else in common.
        ("3H 5C 7D 9S J* KH Joker Joker Joker Joker", 4),
        (
            "Joker Joker Joker Joker Joker Joker KH KS K* KC KD 3H 9C",
            13,
        ),
    ] {
        let hand = parse_cards(text).unwrap();
        check_hand(&hand, wild_rank);
        if hand.len() >= 4 && hand.len() <= 12 {
            check_discards(&hand, wild_rank);
        }
    }
}

#[test]
fn meld_recognition_matches_brute_force() {
    let mut rng = ChaCha12Rng::seed_from_u64(4);
    let mut valid = 0;
    for _ in 0..scaled(200_000) {
        let len = rng.random_range(2..=6);
        let wild_rank = rng.random_range(MIN_RANK..=MAX_RANK);
        let hand = dense_hand(&mut rng, len, wild_rank);
        let meld = Meld::from_cards(&hand, wild_rank);
        assert_eq!(meld.is_some(), oracle_is_meld(&hand, wild_rank), "{hand:?}");
        valid += usize::from(meld.is_some());
    }
    assert!(valid > scaled(200_000) / 50, "too few valid melds sampled");
}
