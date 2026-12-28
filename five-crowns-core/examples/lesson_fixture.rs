//! Finds short, suitable positions for the rules lessons and prints them as
//! saves. Seat 0 is the reader.
//!
//! cargo run --release --example lesson_fixture > frontend/src/fixtures/lessons.json

use five_crowns_core::card::Card;
use five_crowns_core::game::{Game, Phase, PlayerAction};
use five_crowns_core::meld::MeldKind;
use five_crowns_core::rules::rules_by_id;
use five_crowns_core::save::{SavedGame, Seat};
use five_crowns_core::solver::{Layout, best_turn};
use five_crowns_core::strategies::strategy_by_name;

fn seats(names: &[(&str, &str)]) -> Vec<Seat> {
    let bots = names.iter().map(|(name, strategy)| Seat {
        name: name.to_string(),
        strategy: Some(strategy.to_string()),
    });
    let you = Seat {
        name: "You".into(),
        strategy: None,
    };
    std::iter::once(you).chain(bots).collect()
}

fn new_game(rules: &str, seats: &[Seat], seed: u64) -> Game {
    let names = seats.iter().map(|s| s.name.clone()).collect();
    Game::new(rules_by_id(rules).unwrap(), names, seed).unwrap()
}

/// Seat 0's best turn if it held one more card.
fn with_card(game: &Game, card: Card) -> (Card, Layout) {
    let table = game.snapshot();
    let mut hand = table.hands[0].clone();
    hand.push(card);
    best_turn(&hand, table.wild_rank).unwrap()
}

fn bots_until_reader(game: &mut Game, seats: &[Seat], log: &mut Vec<PlayerAction>) {
    while let Some(seat) = game.current_player().filter(|&p| p != 0) {
        let strategy = strategy_by_name(seats[seat].strategy.as_ref().unwrap()).unwrap();
        let action = game.bot_action(strategy.as_ref()).unwrap();
        game.apply(action.clone()).unwrap();
        log.push(action);
    }
}

/// The deck card completes a plain run, and the face-up card does not help.
fn go_out(seats: &[Seat], seed: u64) -> Option<SavedGame> {
    let game = new_game("standard", seats, seed);
    let table = game.snapshot();
    if table.current_player != 0 || with_card(&game, *table.piles[0].last()?).1.points == 0 {
        return None;
    }
    let (_, layout) = with_card(&game, *table.deck.last()?);
    let wilds = layout.melds.iter().flat_map(|m| &m.cards);
    let plain = wilds.filter(|c| c.is_wild(table.wild_rank)).count() == 0;
    let run = matches!(layout.melds.first()?.kind, MeldKind::Run { .. });
    (layout.points == 0 && plain && run)
        .then(|| SavedGame::new("standard", seed, seats.to_vec(), Vec::new()))
}

/// Someone has gone out, and the reader can meld only part of the hand
/// whichever card they draw.
fn last_turn(seats: &[Seat], seed: u64) -> Option<SavedGame> {
    let mut game = new_game("standard", seats, seed);
    let mut log = Vec::new();
    let reader = strategy_by_name("Greedy").unwrap();
    loop {
        bots_until_reader(&mut game, seats, &mut log);
        let table = game.snapshot();
        if table.round > 3 || table.phase == Phase::GameOver {
            return None;
        }
        if table.round == 3 && table.turns_left == Some(2) && table.phase == Phase::Draw {
            let options = [*table.deck.last()?, *table.piles[0].last()?];
            let good = options.iter().all(|&card| {
                let (_, layout) = with_card(&game, card);
                layout.melds.len() == 1 && (1..=3).contains(&layout.leftover.len())
            });
            return good.then(|| SavedGame::new("standard", seed, seats.to_vec(), log));
        }
        let action = game.bot_action(reader.as_ref()).unwrap();
        game.apply(action.clone()).unwrap();
        log.push(action);
    }
}

/// The reader starts, so there is nothing to take. On their next turn a pile
/// that is neither theirs nor the previous player's lets them go out.
fn aunt_janet(seats: &[Seat], seed: u64) -> Option<SavedGame> {
    let mut game = new_game("aunt_janet", seats, seed);
    if game.current_player() != Some(0) {
        return None;
    }
    let start = SavedGame::new("aunt_janet", seed, seats.to_vec(), Vec::new());
    game.apply(PlayerAction::DrawFromDeck).unwrap();
    let table = game.snapshot();
    let (card, layout) = best_turn(&table.hands[0], table.wild_rank)?;
    if layout.points == 0 {
        return None;
    }
    game.apply(PlayerAction::Discard { card }).unwrap();
    bots_until_reader(&mut game, seats, &mut Vec::new());
    let table = game.snapshot();
    if table.turns_left.is_some() || table.piles.iter().any(Vec::is_empty) {
        return None;
    }
    let ready = |pile: usize| {
        let card = *table.piles[pile].last().unwrap();
        !card.is_wild(table.wild_rank) && with_card(&game, card).1.points == 0
    };
    (ready(2) && !ready(0) && !ready(1) && !ready(3)).then_some(start)
}

fn main() {
    let three = seats(&[("Mia", "Greedy"), ("Leo", "Dumper")]);
    let four = seats(&[("Mia", "Greedy"), ("Leo", "Dumper"), ("Zoe", "Booker")]);
    let lessons = serde_json::json!({
        "go_out": (1..).find_map(|seed| go_out(&three, seed)),
        "last_turn": (1..).find_map(|seed| last_turn(&three, seed)),
        "aunt_janet": (1..).find_map(|seed| aunt_janet(&four, seed)),
    });
    println!("{}", serde_json::to_string_pretty(&lessons).unwrap());
}
