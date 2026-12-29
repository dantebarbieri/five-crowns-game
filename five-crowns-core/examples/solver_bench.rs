//! Solver timing: `cargo run --release -p five-crowns-core --example solver_bench`

use std::hint::black_box;
use std::time::Instant;

use chacha20::ChaCha12Rng;
use five_crowns_core::card::{Card, standard_deck};
use five_crowns_core::solver::{best_layout, deadwood, deadwood_after_discard, discard_options};
use rand::SeedableRng;
use rand::prelude::SliceRandom;

const HANDS: usize = 20_000;

fn time(hands: &[Vec<Card>], wild: u8, f: impl Fn(&[Card], u8)) -> (f64, f64, f64) {
    let mut each: Vec<f64> = hands
        .iter()
        .map(|hand| {
            let start = Instant::now();
            f(hand, wild);
            start.elapsed().as_nanos() as f64 / 1000.0
        })
        .collect();
    let mean = each.iter().sum::<f64>() / each.len() as f64;
    each.sort_by(f64::total_cmp);
    (mean, each[each.len() * 99 / 100], each[each.len() - 1])
}

fn row(label: &str, (mean, p99, max): (f64, f64, f64)) {
    println!("{label:<44} {mean:>9.2} {p99:>9.2} {max:>9.2}");
}

fn main() {
    let mut rng = ChaCha12Rng::seed_from_u64(7);
    let deck = standard_deck();
    println!("{HANDS} hands per row, one thread, microseconds");
    println!("{:<44} {:>9} {:>9} {:>9}", "", "mean", "p99", "max");
    for held in [4usize, 7, 10, 14] {
        let wild = held as u8 - 1;
        let hands: Vec<Vec<Card>> = (0..HANDS)
            .map(|_| {
                let mut deck = deck.clone();
                deck.shuffle(&mut rng);
                deck.truncate(held);
                deck
            })
            .collect();
        row(
            &format!("{held} cards: score"),
            time(&hands, wild, |h, w| {
                black_box(deadwood(h, w));
            }),
        );
        row(
            &format!("{held} cards: score after best discard"),
            time(&hands, wild, |h, w| {
                black_box(deadwood_after_discard(h, w));
            }),
        );
        row(
            &format!("{held} cards: score of every discard"),
            time(&hands, wild, |h, w| {
                black_box(discard_options(h, w));
            }),
        );
        row(
            &format!("{held} cards: full arrangement"),
            time(&hands, wild, |h, w| {
                black_box(best_layout(h, w));
            }),
        );
    }
    println!("\n14 cards by number of wilds: score after best discard");
    for wilds in 0..=8usize {
        let hands: Vec<Vec<Card>> = (0..HANDS)
            .map(|_| {
                let mut deck = deck.clone();
                deck.shuffle(&mut rng);
                let (w, n): (Vec<Card>, Vec<Card>) = deck.into_iter().partition(|c| c.is_wild(13));
                w.into_iter()
                    .take(wilds)
                    .chain(n.into_iter().take(14 - wilds))
                    .collect()
            })
            .collect();
        row(
            &format!("{wilds} wilds"),
            time(&hands, 13, |h, w| {
                black_box(deadwood_after_discard(h, w));
            }),
        );
    }
}
