//! Exact meld solver: the split of a hand into books and runs that leaves the
//! fewest points.
//!
//! The search picks the lowest remaining plain card (by suit, then rank) and
//! tries every run it can start, every book it can join, and leaving it over.
//! Four facts keep that small without losing the optimum:
//!
//! 1. Wilds are interchangeable while melding, so only their number matters. A
//!    wild-rank card playing as itself is just a wild in that position.
//! 2. A run never needs a wild where the real card is still available: swap
//!    them and the other meld takes the wild at the same cost. So a run is
//!    fixed by where it starts and ends.
//! 3. One book per rank is enough, and once a rank has a book, no card of that
//!    rank is worth leaving over.
//! 4. A spare wild always fits an existing meld. Books have no size limit, and
//!    a full 3-to-king run can be split in two. Wilds only score when there is
//!    no meld at all, which needs fewer than three wilds.
//!
//! `tests/solver_oracle.rs` checks this against an independent brute force.

use serde::{Deserialize, Serialize};

use crate::card::{Card, NUM_RANKS};
use crate::meld::Meld;

/// Largest hand the solver accepts. Play needs 14 (13 dealt plus a draw).
pub const MAX_CARDS: usize = 20;

/// A hand arranged for scoring.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct Layout {
    pub melds: Vec<Meld>,
    pub leftover: Vec<Card>,
    pub points: u16,
}

#[derive(Clone, Copy, Default)]
struct Group {
    cards: u32,
    is_run: bool,
}

#[derive(Clone, Copy, Default)]
struct Path {
    groups: [Group; MAX_CARDS],
    len: usize,
}

struct Search<const TRACK: bool, const DISCARD: bool> {
    /// Count every card as one point, to minimize loose cards instead.
    unit: bool,
    len: usize,
    total_cards: usize,
    suit: [u8; MAX_CARDS],
    rank: [u8; MAX_CARDS],
    suit_mask: [u32; 5],
    rank_mask: [u32; NUM_RANKS],
    wilds: u32,
    wild_points: u16,
    wild_max: u16,
    best: u16,
    floor: u16,
    saw_exact_triples: bool,
    path: Path,
    best_path: Path,
}

#[derive(Clone, Copy)]
struct Node {
    cards: u32,
    wilds: u32,
    left: u16,
    left_max: u16,
    melds: u8,
    /// Ranks that already have a book.
    booked: u16,
    /// Ranks with a card left over, for which a book would never help.
    unbooked: u16,
}

impl<const TRACK: bool, const DISCARD: bool> Search<TRACK, DISCARD> {
    fn new(hand: &[Card], wild_rank: u8, unit: bool) -> Self {
        assert!(hand.len() <= MAX_CARDS, "hand too large to solve");
        let mut search = Search {
            unit,
            len: 0,
            total_cards: hand.len(),
            suit: [0; MAX_CARDS],
            rank: [0; MAX_CARDS],
            suit_mask: [0; 5],
            rank_mask: [0; NUM_RANKS],
            wilds: 0,
            wild_points: 0,
            wild_max: 0,
            best: u16::MAX,
            floor: 0,
            saw_exact_triples: false,
            path: Path::default(),
            best_path: Path::default(),
        };
        let mut faces = [0u8; MAX_CARDS];
        for &card in hand {
            if card.is_wild(wild_rank) {
                search.wilds += 1;
                let points = if unit { 1 } else { card.points(wild_rank) };
                search.wild_points += points;
                search.wild_max = search.wild_max.max(points);
            } else {
                let mut at = search.len;
                while at > 0 && faces[at - 1] > card.index() as u8 {
                    faces[at] = faces[at - 1];
                    at -= 1;
                }
                faces[at] = card.index() as u8;
                search.len += 1;
            }
        }
        for (i, &face) in faces.iter().enumerate().take(search.len) {
            let (suit, rank) = (face / NUM_RANKS as u8, face % NUM_RANKS as u8);
            search.suit[i] = suit;
            search.rank[i] = rank;
            search.suit_mask[suit as usize] |= 1 << i;
            search.rank_mask[rank as usize] |= 1 << i;
        }
        search
    }

    fn points(&self, i: usize) -> u16 {
        if self.unit {
            1
        } else {
            self.rank[i] as u16 + 3
        }
    }

    /// Cards that no meld can use are left over before the search starts.
    fn root(&self) -> Node {
        let mut node = Node {
            cards: (1u32 << self.len) - 1,
            wilds: self.wilds,
            left: 0,
            left_max: 0,
            melds: 0,
            booked: 0,
            unbooked: 0,
        };
        if self.wilds >= 2 {
            return node;
        }
        for i in 0..self.len {
            let same_rank = self.rank_mask[self.rank[i] as usize].count_ones() + self.wilds;
            if same_rank >= 3 || self.can_run(i) {
                continue;
            }
            let points = self.points(i);
            node.cards &= !(1 << i);
            node.left += points;
            node.left_max = node.left_max.max(points);
        }
        node
    }

    /// Whether card `i` fits some three-card window of its suit.
    fn can_run(&self, i: usize) -> bool {
        let mut held = 0u32;
        let mut mask = self.suit_mask[self.suit[i] as usize];
        while mask != 0 {
            held |= 1 << self.rank[mask.trailing_zeros() as usize];
            mask &= mask - 1;
        }
        let rank = self.rank[i] as usize;
        (rank.saturating_sub(2)..=rank.min(NUM_RANKS - 3))
            .any(|start| (held >> start & 0b111).count_ones() + self.wilds >= 3)
    }

    fn cost(left: u16, left_max: u16) -> u16 {
        if DISCARD { left - left_max } else { left }
    }

    fn finish(&mut self, mut node: Node) {
        if node.melds == 0 && self.wilds < 3 {
            node.left += self.wild_points;
            node.left_max = node.left_max.max(self.wild_max);
        }
        if DISCARD && node.left == 0 {
            let melds = node.melds.max(1) as usize;
            if self.total_cards == melds * 3 {
                self.saw_exact_triples = true;
                return;
            }
        }
        let cost = Self::cost(node.left, node.left_max);
        if cost < self.best {
            self.best = cost;
            if TRACK {
                self.best_path = self.path;
            }
        }
    }

    fn descend(&mut self, node: Node, group: Group) {
        if TRACK {
            self.path.groups[self.path.len] = group;
            self.path.len += 1;
        }
        self.explore(node);
        if TRACK {
            self.path.len -= 1;
        }
    }

    fn explore(&mut self, node: Node) {
        if self.best <= self.floor || Self::cost(node.left, node.left_max) >= self.best {
            return;
        }
        if node.cards == 0 {
            self.finish(node);
            return;
        }
        let first = node.cards.trailing_zeros() as usize;
        let bit = 1u32 << first;
        let rank = self.rank[first];
        let rank_bit = 1u16 << rank;

        let mut runs = [(0u32, 0u32); NUM_RANKS];
        let mut run_count = 0;
        let mut used = bit;
        let mut last = rank;
        let mut gaps = 0u32;
        let mut later = node.cards & self.suit_mask[self.suit[first] as usize] & !bit;
        while later != 0 {
            let next = later.trailing_zeros() as usize;
            later &= later - 1;
            let next_rank = self.rank[next];
            if next_rank == last {
                continue;
            }
            gaps += (next_rank - last - 1) as u32;
            if gaps > node.wilds {
                break;
            }
            used |= 1 << next;
            last = next_rank;
            let wilds = gaps + u32::from(last - rank < 2);
            if wilds <= node.wilds {
                runs[run_count] = (used, wilds);
                run_count += 1;
            }
        }
        for &(cards, wilds) in runs[..run_count].iter().rev() {
            self.descend(
                Node {
                    cards: node.cards & !cards,
                    wilds: node.wilds - wilds,
                    melds: node.melds + 1,
                    ..node
                },
                Group {
                    cards,
                    is_run: true,
                },
            );
        }

        if (node.booked | node.unbooked) & rank_bit == 0 {
            let others = node.cards & self.rank_mask[rank as usize] & !bit;
            let mut subset = others;
            loop {
                let wilds = 2u32.saturating_sub(subset.count_ones());
                if wilds <= node.wilds {
                    let cards = subset | bit;
                    self.descend(
                        Node {
                            cards: node.cards & !cards,
                            wilds: node.wilds - wilds,
                            melds: node.melds + 1,
                            booked: node.booked | rank_bit,
                            ..node
                        },
                        Group {
                            cards,
                            is_run: false,
                        },
                    );
                }
                if subset == 0 {
                    break;
                }
                subset = (subset - 1) & others;
            }
        }

        if node.booked & rank_bit == 0 {
            let points = self.points(first);
            self.explore(Node {
                cards: node.cards & !bit,
                left: node.left + points,
                left_max: node.left_max.max(points),
                unbooked: node.unbooked | rank_bit,
                ..node
            });
        }
    }

    fn run(&mut self) -> u16 {
        let root = self.root();
        self.explore(root);
        self.best
    }
}

/// Fewest points this hand can be left with.
pub fn deadwood(hand: &[Card], wild_rank: u8) -> u16 {
    Search::<false, false>::new(hand, wild_rank, false).run()
}

/// Fewest points this hand can be left with after discarding one card.
///
/// Equal to the minimum of [`discard_options`], in a single search.
pub fn deadwood_after_discard(hand: &[Card], wild_rank: u8) -> u16 {
    let mut search = Search::<false, true>::new(hand, wild_rank, false);
    let best = search.run();
    // When everything melds in exact threes, any discard breaks a meld and the
    // best repair may be a different split, so check each discard.
    if search.saw_exact_triples && best > 0 {
        return discard_options(hand, wild_rank)
            .into_iter()
            .map(|(_, points)| points)
            .min()
            .unwrap_or(0);
    }
    best
}

/// Fewest cards that must stay outside melds.
pub fn loose_cards(hand: &[Card], wild_rank: u8) -> u16 {
    Search::<false, false>::new(hand, wild_rank, true).run()
}

/// Fewest cards that must stay outside melds after discarding one card. Zero
/// exactly when [`deadwood_after_discard`] is zero: the hand can go out.
pub fn loose_cards_after_discard(hand: &[Card], wild_rank: u8) -> u16 {
    let mut search = Search::<false, true>::new(hand, wild_rank, true);
    let best = search.run();
    // Exact threes: breaking one leaves two loose cards at most.
    if search.saw_exact_triples {
        best.min(2)
    } else {
        best
    }
}

/// Each distinct card that can be discarded, with the fewest points the rest
/// of the hand can then be left with. In face order.
pub fn discard_options(hand: &[Card], wild_rank: u8) -> Vec<(Card, u16)> {
    let whole = deadwood(hand, wild_rank);
    let mut sorted = [Card::JOKER; MAX_CARDS];
    let sorted = &mut sorted[..hand.len()];
    sorted.copy_from_slice(hand);
    sorted.sort_unstable();

    let mut options: Vec<(Card, u16)> = Vec::with_capacity(hand.len());
    let mut rest = [Card::JOKER; MAX_CARDS];
    for i in 0..sorted.len() {
        if i > 0 && sorted[i] == sorted[i - 1] {
            continue;
        }
        rest[..i].copy_from_slice(&sorted[..i]);
        rest[i..sorted.len() - 1].copy_from_slice(&sorted[i + 1..]);
        let mut search = Search::<false, false>::new(&rest[..sorted.len() - 1], wild_rank, false);
        // Losing a card cannot help by more than its own points.
        search.floor = whole.saturating_sub(sorted[i].points(wild_rank));
        options.push((sorted[i], search.run()));
    }
    options
}

/// The discard that leaves the fewest points, and the arrangement after it.
/// Among equal discards it gives up the most expensive card.
pub fn best_turn(hand: &[Card], wild_rank: u8) -> Option<(Card, Layout)> {
    let (discard, _) = discard_options(hand, wild_rank)
        .into_iter()
        .min_by_key(|&(card, points)| (points, std::cmp::Reverse(card.points(wild_rank))))?;
    let mut kept = hand.to_vec();
    kept.remove(kept.iter().position(|&c| c == discard)?);
    Some((discard, best_layout(&kept, wild_rank)))
}

/// The best arrangement of a hand, with wilds placed where they are used.
pub fn best_layout(hand: &[Card], wild_rank: u8) -> Layout {
    let mut search = Search::<true, false>::new(hand, wild_rank, false);
    let points = search.run();
    let mut naturals: Vec<Card> = hand
        .iter()
        .copied()
        .filter(|c| !c.is_wild(wild_rank))
        .collect();
    naturals.sort_unstable();
    let mut wilds: Vec<Card> = hand
        .iter()
        .copied()
        .filter(|c| c.is_wild(wild_rank))
        .collect();
    wilds.sort_unstable();

    let path = &search.best_path.groups[..search.best_path.len];
    let mut leftover_mask = (1u32 << naturals.len()) - 1;
    let mut groups: Vec<(bool, Vec<Card>)> = Vec::with_capacity(path.len());
    for group in path {
        leftover_mask &= !group.cards;
        let mut cards: Vec<Card> = (0..naturals.len())
            .filter(|i| group.cards >> i & 1 == 1)
            .map(|i| naturals[i])
            .collect();
        let (first, last) = (cards[0], cards[cards.len() - 1]);
        let needed = if group.is_run {
            (last.index() - first.index() + 1).max(3) - cards.len()
        } else {
            3usize.saturating_sub(cards.len())
        };
        for _ in 0..needed {
            // Let a wild-rank card fill its own place in a run if possible.
            let own = wilds.iter().position(|w| {
                group.is_run
                    && w.suit() == first.suit()
                    && (first.rank()..=last.rank()).contains(&w.rank())
            });
            cards.push(match own {
                Some(at) => wilds.remove(at),
                None => wilds.pop().expect("search never overspends wilds"),
            });
        }
        groups.push((group.is_run, cards));
    }

    let mut leftover: Vec<Card> = (0..naturals.len())
        .filter(|i| leftover_mask >> i & 1 == 1)
        .map(|i| naturals[i])
        .collect();
    if groups.is_empty() {
        if wilds.len() >= 3 {
            groups.push((false, std::mem::take(&mut wilds)));
        } else {
            leftover.append(&mut wilds);
        }
    } else {
        place_spare_wilds(&mut groups, wilds, wild_rank);
    }

    Layout {
        melds: groups
            .iter()
            .map(|(_, cards)| {
                Meld::from_cards(cards, wild_rank).expect("solver builds valid melds")
            })
            .collect(),
        leftover,
        points,
    }
}

fn place_spare_wilds(groups: &mut Vec<(bool, Vec<Card>)>, spare: Vec<Card>, wild_rank: u8) {
    for wild in spare {
        let target = groups
            .iter()
            .position(|(is_run, _)| !is_run)
            .or_else(|| groups.iter().position(|(_, cards)| cards.len() < NUM_RANKS));
        match target {
            Some(at) => groups[at].1.push(wild),
            None => {
                // Every meld is a full 3-to-king run: split one to make room.
                let (_, cards) = groups.pop().expect("at least one meld");
                let full = Meld::from_cards(&cards, wild_rank).expect("a full run is valid");
                let (low, high) = full.cards.split_at(NUM_RANKS / 2);
                let mut low = low.to_vec();
                low.push(wild);
                groups.push((true, low));
                groups.push((true, high.to_vec()));
            }
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::card::parse_cards;

    fn check(text: &str, wild: u8, expected: u16) -> Layout {
        let hand = parse_cards(text).unwrap();
        assert_eq!(deadwood(&hand, wild), expected, "{text}");
        let layout = best_layout(&hand, wild);
        assert_eq!(layout.points, expected, "{text}");
        let left: u16 = layout.leftover.iter().map(|c| c.points(wild)).sum();
        assert_eq!(left, expected, "{text}: {layout:?}");
        let mut placed: Vec<Card> = layout
            .melds
            .iter()
            .flat_map(|m| m.cards.clone())
            .chain(layout.leftover.clone())
            .collect();
        let mut sorted = hand.clone();
        placed.sort();
        sorted.sort();
        assert_eq!(placed, sorted, "{text}: cards must be conserved");
        layout
    }

    #[test]
    fn nothing_melds() {
        check("5H 7C 9D", 3, 21);
        check("5H 7C Joker", 3, 62);
        check("5H 7C 3D", 3, 32);
    }

    #[test]
    fn two_wilds_save_the_most_expensive_card() {
        check("5H 7C Joker 3D", 3, 5);
        check("Joker 3D KH", 3, 0);
    }

    #[test]
    fn only_wilds() {
        check("Joker Joker Joker", 3, 0);
        check("3H 3D Joker 3C", 3, 0);
        check("Joker Joker", 3, 100);
    }

    #[test]
    fn contested_card_goes_where_it_saves_more() {
        // The 7H completes either the run or the book, but not both.
        check("5H 6H 7H 7C 7D", 3, 11);
        check("5H 6H 7H 7C 7D 7S", 3, 0);
    }

    #[test]
    fn duplicates_make_two_overlapping_runs() {
        check("4H 5H 6H 6H 7H 8H", 3, 0);
        check("5H 5H 6H 6H 7H 7H", 3, 0);
        check("5H 5H 6H 6H 7H", 3, 11);
    }

    #[test]
    fn long_book_is_split_to_feed_runs() {
        check("8H 8C 8D 8S 9S 10S 6H 7H", 3, 13);
        check("8H 8C 8D 8* 8S 9S 10S 6H 7H", 3, 0);
    }

    #[test]
    fn spare_wild_splits_a_full_run() {
        check("3H 4H 5H 6H 7H 8H 9H 10H JH QH KH Joker", 4, 0);
        check("3H 4H 5H 6H 7H 8H 9H 10H JH QH KH Joker Joker", 3, 0);
    }

    #[test]
    fn one_gap_wild_serves_only_one_meld() {
        check("5H 7H 9C 9D Joker", 3, 12);
        check("5H 7H 9C 9D Joker 3C", 3, 0);
    }

    #[test]
    fn discarding_from_exact_triples_breaks_one() {
        let hand = parse_cards("8H 8C 8D KH KC KD").unwrap();
        assert_eq!(deadwood(&hand, 5), 0);
        assert_eq!(deadwood_after_discard(&hand, 5), 16);
        let hand = parse_cards("8H 8C 8D KH KC KD KS").unwrap();
        assert_eq!(deadwood_after_discard(&hand, 6), 0);
    }

    #[test]
    fn best_turn_gives_up_the_most_expensive_of_equal_discards() {
        let hand = parse_cards("8H 8C 8D KS").unwrap();
        let (discard, layout) = best_turn(&hand, 3).unwrap();
        assert_eq!((discard.to_string().as_str(), layout.points), ("KS", 0));
        assert_eq!(best_turn(&[], 3), None);
    }

    #[test]
    fn a_lone_wild_is_the_best_discard() {
        let hand = parse_cards("5H 7C 9D Joker").unwrap();
        assert_eq!(deadwood_after_discard(&hand, 3), 21);
    }
}
