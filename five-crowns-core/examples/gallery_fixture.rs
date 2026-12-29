//! Engine-made hands and tables for the card gallery, as JSON on stdout.
//!
//! ```text
//! cargo run -p five-crowns-core --example gallery_fixture > frontend/src/fixtures/gallery.json
//! ```

use five_crowns_core::card::{Card, parse_cards};
use five_crowns_core::game::{Game, GameView, Phase};
use five_crowns_core::rules::rules_by_id;
use five_crowns_core::solver::{Layout, best_layout};
use five_crowns_core::strategies::Actuary;
use serde::Serialize;

#[derive(Serialize)]
struct Hand {
    title: &'static str,
    wild_rank: u8,
    cards: Vec<Card>,
    best: Layout,
}

#[derive(Serialize)]
struct Fixture {
    hands: Vec<Hand>,
    standard_table: GameView,
    aunt_janet_table: GameView,
    last_turns: GameView,
}

fn hand(title: &'static str, wild_rank: u8, text: &str) -> Hand {
    let cards = parse_cards(text).unwrap();
    Hand {
        title,
        wild_rank,
        best: best_layout(&cards, wild_rank),
        cards,
    }
}

/// Play bots until `stop` likes what the player to move can see.
fn table(rules: &str, names: &[&str], stop: impl Fn(&GameView) -> bool) -> GameView {
    let names: Vec<String> = names.iter().map(|n| n.to_string()).collect();
    for seed in 0..5_000 {
        let mut game = Game::new(rules_by_id(rules).unwrap(), names.clone(), seed).unwrap();
        while !game.is_over() {
            if let Some(player) = game.current_player() {
                let view = game.view(Some(player));
                if player == 0 && stop(&view) {
                    return view;
                }
            }
            let action = game.bot_action(&Actuary::default()).unwrap();
            game.apply(action).unwrap();
        }
    }
    panic!("no game matched");
}

fn main() {
    let fixture = Fixture {
        hands: vec![
            hand("Round 1, after drawing", 3, "3* 9H 9C JD"),
            hand("Round 6, halfway", 8, "5C 6C 8C QH QS Joker 4D 10* 10D"),
            hand(
                "Round 11, 14 cards",
                13,
                "KH 7* 8* 9* Joker QC QD QH 4S 5S 5D JC 10H 3C",
            ),
            hand(
                "Round 11, ready to go out",
                13,
                "3H 4H 5H 6H K* 9C 9D 9S 9C JD QD KD 10S Joker",
            ),
        ],
        standard_table: table("standard", &["You", "Priya", "Marco", "June"], |view| {
            view.phase == Phase::Draw && view.round == 6 && view.turns.len() > 8 && !view.final_turn
        }),
        aunt_janet_table: table(
            "aunt_janet",
            &["You", "Janet", "Priya", "Marco", "June", "Theo", "Wren"],
            |view| {
                view.phase == Phase::Draw
                    && view.round == 10
                    && view.drawable_piles.len() >= 5
                    && !view.final_turn
            },
        ),
        last_turns: table("aunt_janet", &["You", "Janet", "Priya", "Marco"], |view| {
            view.phase == Phase::Discard && view.round == 8 && view.laid.len() == 2
        }),
    };
    println!("{}", serde_json::to_string_pretty(&fixture).unwrap());
}
