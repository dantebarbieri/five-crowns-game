use std::collections::HashMap;

use five_crowns_core::card::{Card, DECK_SIZE, standard_deck};
use five_crowns_core::error::GameError;
use five_crowns_core::game::{Game, GameView, Phase, PlayerAction};
use five_crowns_core::history::{DrawRecord, GameHistory};
use five_crowns_core::rules::{RULES_IDS, rules_by_id};
use five_crowns_core::simulator::{GameStats, Simulator, SimulatorConfig, play_game};
use five_crowns_core::solver::{best_layout, deadwood, discard_options};
use five_crowns_core::strategies::{Purist, all_strategies, strategies_for};
use five_crowns_core::strategy::{DrawSource, Strategy, StrategyDescription, StrategyView};
use rand::Rng;

fn new_game(rules: &str, players: usize, seed: u64) -> Game {
    let names = (0..players).map(|p| format!("P{p}")).collect();
    Game::new(rules_by_id(rules).unwrap(), names, seed).unwrap()
}

fn hand(game: &Game) -> Vec<Card> {
    let player = game.current_player().unwrap();
    game.view(Some(player)).hand.unwrap()
}

/// Always draws from the deck and throws the drawn card back, never melding.
struct Stubborn;

impl Strategy for Stubborn {
    fn name(&self) -> &'static str {
        "Stubborn"
    }
    fn describe(&self) -> StrategyDescription {
        unreachable!()
    }
    fn choose_draw(&self, _: &StrategyView, _: &mut dyn Rng) -> DrawSource {
        DrawSource::Deck
    }
    fn choose_discard(&self, view: &StrategyView, _: &mut dyn Rng) -> Card {
        view.drawn.unwrap().card
    }
    fn arrange(&self, kept: &[Card], view: &StrategyView) -> five_crowns_core::solver::Layout {
        five_crowns_core::solver::Layout {
            melds: Vec::new(),
            leftover: kept.to_vec(),
            points: kept.iter().map(|c| c.points(view.wild_rank)).sum(),
        }
    }
}

fn assert_all_cards_present(game: &Game) {
    let snapshot = game.snapshot();
    let mut cards: Vec<Card> = snapshot
        .deck
        .iter()
        .chain(snapshot.hands.iter().flatten())
        .chain(snapshot.piles.iter().flatten())
        .copied()
        .collect();
    cards.sort();
    let mut deck = standard_deck();
    deck.sort();
    assert_eq!(cards, deck);
}

/// Seat to act draws from the deck and discards a card that keeps it from
/// going out.
fn dull_turn(game: &mut Game) {
    game.apply(PlayerAction::DrawFromDeck).unwrap();
    let card = hand(game)[0];
    game.apply(PlayerAction::Discard { card }).unwrap();
}

#[test]
fn standard_deal_flips_a_card_and_starts_left_of_the_dealer() {
    for players in 2..=7 {
        let game = new_game("standard", players, 5);
        let view = game.view(None);
        assert_eq!(view.hand_sizes, vec![3; players]);
        assert_eq!(view.wild_rank, 3);
        assert_eq!(view.piles.len(), 1);
        assert_eq!(view.piles[0].len(), 1);
        assert_eq!(view.deck_remaining, DECK_SIZE - 3 * players - 1);
        assert_eq!(view.current_player, (view.dealer + 1) % players);
        assert_eq!(view.drawable_piles, vec![0]);
    }
}

#[test]
fn aunt_janet_deal_leaves_every_pile_empty() {
    let mut game = new_game("aunt_janet", 4, 5);
    let view = game.view(None);
    assert_eq!(view.piles, vec![Vec::<Card>::new(); 4]);
    assert_eq!(view.deck_remaining, DECK_SIZE - 12);
    assert_eq!(view.pile_owners, vec![Some(0), Some(1), Some(2), Some(3)]);
    assert!(view.drawable_piles.is_empty(), "the first draw is the deck");
    let first = view.current_player;
    assert_eq!(
        game.apply(PlayerAction::DrawFromPile { pile: first }),
        Err(GameError::PileEmpty(first))
    );
    dull_turn(&mut game);
    assert_eq!(game.view(None).piles[first].len(), 1);
    assert_eq!(game.view(None).drawable_piles, vec![first]);
}

#[test]
fn aunt_janet_lets_you_take_from_any_pile_including_your_own() {
    let mut game = new_game("aunt_janet", 3, 9);
    for _ in 0..3 {
        dull_turn(&mut game);
    }
    let me = game.current_player().unwrap();
    assert_eq!(game.view(None).drawable_piles, vec![0, 1, 2]);
    for pile in 0..3 {
        let mut game = Game::replay(
            rules_by_id("aunt_janet").unwrap(),
            vec!["a".into(), "b".into(), "c".into()],
            9,
            replay_actions(&game),
        )
        .unwrap();
        let top = *game.view(None).piles[pile].last().unwrap();
        game.apply(PlayerAction::DrawFromPile { pile }).unwrap();
        assert!(hand(&game).contains(&top));
        assert_eq!(game.view(None).known_cards[me], vec![top]);
    }
}

/// Rebuild the opening dull turns of an unfinished round from public turns.
fn replay_actions(game: &Game) -> Vec<PlayerAction> {
    game.view(None)
        .turns
        .iter()
        .flat_map(|t| {
            [
                PlayerAction::DrawFromDeck,
                PlayerAction::Discard { card: t.discard },
            ]
        })
        .collect()
}

#[test]
fn moves_out_of_turn_are_rejected_and_change_nothing() {
    let mut game = new_game("standard", 3, 11);
    let start = game.snapshot();
    let card = hand(&game)[0];
    for action in [
        PlayerAction::Discard { card },
        PlayerAction::ContinueToNextRound,
        PlayerAction::DrawFromPile { pile: 1 },
        PlayerAction::GoOut {
            discard: card,
            melds: vec![],
        },
    ] {
        assert!(game.apply(action).is_err());
    }
    assert_eq!(game.snapshot(), start);

    game.apply(PlayerAction::DrawFromDeck).unwrap();
    let drawn = game.snapshot();
    let mine = hand(&game);
    let foreign = standard_deck()
        .into_iter()
        .find(|c| !mine.contains(c))
        .unwrap();
    for action in [
        PlayerAction::DrawFromDeck,
        PlayerAction::Discard { card: foreign },
        PlayerAction::LayDown {
            discard: mine[0],
            melds: vec![],
        },
        PlayerAction::GoOut {
            discard: mine[0],
            melds: vec![],
        },
        PlayerAction::GoOut {
            discard: mine[0],
            melds: vec![vec![foreign; 3]],
        },
        PlayerAction::GoOut {
            discard: mine[0],
            melds: vec![vec![mine[0], mine[1], mine[2]]],
        },
    ] {
        assert!(game.apply(action.clone()).is_err(), "{action:?}");
    }
    assert_eq!(game.snapshot(), drawn);
}

/// Play dull turns until someone can go out, over several seeds.
fn game_ready_to_go_out(rules: &str, players: usize) -> (Game, Card) {
    for seed in 0.. {
        let mut game = new_game(rules, players, seed);
        for _ in 0..40 {
            game.apply(PlayerAction::DrawFromDeck).unwrap();
            let mine = hand(&game);
            let wild = game.view(None).wild_rank;
            let (card, points) = discard_options(&mine, wild)
                .into_iter()
                .min_by_key(|o| o.1)
                .unwrap();
            if points == 0 {
                return (game, card);
            }
            game.apply(PlayerAction::Discard { card }).unwrap();
        }
    }
    unreachable!()
}

fn melds_after(game: &Game, discard: Card) -> Vec<Vec<Card>> {
    let mut kept = hand(game);
    let at = kept.iter().position(|&c| c == discard).unwrap();
    kept.remove(at);
    best_layout(&kept, game.view(None).wild_rank)
        .melds
        .into_iter()
        .map(|m| m.cards)
        .collect()
}

#[test]
fn everyone_else_gets_exactly_one_more_turn() {
    for rules in RULES_IDS {
        for players in 2..=7 {
            let (mut game, discard) = game_ready_to_go_out(rules, players);
            let goer = game.current_player().unwrap();
            assert_eq!(game.view(Some(goer)).can_go_out, Some(true));
            let melds = melds_after(&game, discard);
            game.apply(PlayerAction::GoOut { discard, melds }).unwrap();
            assert_eq!(game.view(None).laid[0].player, goer);
            assert!(game.view(None).round_went_out.is_empty());

            for step in 1..players {
                assert_eq!(game.current_player(), Some((goer + step) % players));
                assert!(game.view(None).final_turn);
                game.apply(PlayerAction::DrawFromDeck).unwrap();
                let card = hand(&game)[0];
                assert!(game.apply(PlayerAction::Discard { card }).is_err());
                game.apply(PlayerAction::LayDown {
                    discard: card,
                    melds: vec![],
                })
                .unwrap();
            }
            assert_eq!(game.phase(), Phase::RoundOver);
            assert_eq!(game.view(None).round_went_out, [Some(goer)]);
            let results = game.view(None).results.unwrap();
            assert_eq!(results[goer].points, 0);
            for (player, result) in results.iter().enumerate() {
                let sum: u32 = result.leftover.iter().map(|c| c.points(3) as u32).sum();
                assert_eq!(result.points, sum);
                assert_eq!(result.leftover.len(), if player == goer { 0 } else { 3 });
            }
            game.apply(PlayerAction::ContinueToNextRound).unwrap();
            let view = game.view(None);
            assert_eq!((view.round, view.wild_rank), (1, 4));
            assert_eq!(view.hand_sizes, vec![4; players]);
        }
    }
}

#[test]
fn players_score_the_melds_they_choose_not_the_best_ones() {
    let (mut game, discard) = game_ready_to_go_out("standard", 2);
    let melds = melds_after(&game, discard);
    game.apply(PlayerAction::GoOut { discard, melds }).unwrap();
    let other = game.current_player().unwrap();
    game.apply(PlayerAction::DrawFromDeck).unwrap();
    let mine = hand(&game);
    game.apply(PlayerAction::LayDown {
        discard: mine[0],
        melds: vec![],
    })
    .unwrap();
    let expected: u32 = mine[1..].iter().map(|c| c.points(3) as u32).sum();
    assert_eq!(game.totals()[other], expected);
}

#[test]
fn the_deal_passes_left_every_round() {
    for rules in RULES_IDS {
        let bots: Vec<Box<dyn Strategy>> = strategies_for(rules).into_iter().take(5).collect();
        let history = play_game(rules, &bots, 3).unwrap();
        assert_eq!(history.rounds.len(), 11);
        for (i, round) in history.rounds.iter().enumerate() {
            assert_eq!(round.dealer, (history.rounds[0].dealer + i) % 5);
            assert_eq!(round.turns[0].player, (round.dealer + 1) % 5);
            assert_eq!(round.wild_rank as usize, i + 3);
            assert!(round.dealt_hands.iter().all(|h| h.len() == i + 3));
            assert_eq!(round.opening_discard.is_some(), rules == "standard");
        }
    }
}

#[test]
fn the_first_dealer_varies() {
    let mut dealers = HashMap::new();
    for seed in 0..400 {
        *dealers
            .entry(new_game("standard", 4, seed).view(None).dealer)
            .or_insert(0) += 1;
    }
    assert_eq!(dealers.len(), 4);
    assert!(dealers.values().all(|&n| n > 60), "{dealers:?}");
}

#[test]
fn games_replay_exactly_from_their_json() {
    for rules in RULES_IDS {
        let bots = strategies_for(rules);
        for players in 2..=7 {
            for seed in 0..4 {
                let table: Vec<Box<dyn Strategy>> = strategies_for(rules)
                    .into_iter()
                    .cycle_from(seed as usize)
                    .take(players)
                    .collect();
                let history = play_game(rules, &table, seed).unwrap();
                let json = serde_json::to_string(&history).unwrap();
                let parsed: GameHistory = serde_json::from_str(&json).unwrap();
                assert_eq!(parsed, history);
                assert!(parsed.verify().unwrap());
                assert_eq!(play_game(rules, &table, seed).unwrap(), history);
            }
        }
        assert!(bots.len() >= 7);
    }
}

trait CycleFrom {
    fn cycle_from(self, start: usize) -> std::vec::IntoIter<Box<dyn Strategy>>;
}

impl CycleFrom for std::vec::IntoIter<Box<dyn Strategy>> {
    fn cycle_from(self, start: usize) -> std::vec::IntoIter<Box<dyn Strategy>> {
        let mut all: Vec<Box<dyn Strategy>> = self.collect();
        let shift = start * 3 % all.len();
        all.rotate_left(shift);
        all.into_iter()
    }
}

#[test]
fn a_tampered_history_fails_verification() {
    let bots: Vec<Box<dyn Strategy>> = strategies_for("standard").into_iter().take(3).collect();
    let mut history = play_game("standard", &bots, 8).unwrap();
    history.totals[0] += 1;
    assert!(!history.verify().unwrap());
}

#[test]
fn a_resumed_game_continues_identically() {
    let bots: Vec<Box<dyn Strategy>> = strategies_for("aunt_janet").into_iter().skip(6).collect();
    let names: Vec<String> = bots.iter().map(|b| b.name().to_string()).collect();
    let rules = || rules_by_id("aunt_janet").unwrap();
    let mut game = Game::new(rules(), names.clone(), 21).unwrap();
    let mut log = Vec::new();
    for _ in 0..137 {
        let seat = game.current_player().unwrap_or(0);
        let action = game.bot_action(bots[seat].as_ref()).unwrap();
        log.push(action.clone());
        game.apply(action).unwrap();
    }
    let json = serde_json::to_string(&log).unwrap();
    let log: Vec<PlayerAction> = serde_json::from_str(&json).unwrap();
    let mut resumed = Game::replay(rules(), names, 21, log).unwrap();
    assert_eq!(resumed.snapshot(), game.snapshot());
    game.play_out(&bots).unwrap();
    resumed.play_out(&bots).unwrap();
    assert_eq!(resumed.history(), game.history());
}

#[test]
fn no_card_is_ever_lost_or_copied() {
    for rules in RULES_IDS {
        let bots: Vec<Box<dyn Strategy>> = strategies_for(rules).into_iter().take(7).collect();
        let names = bots.iter().map(|b| b.name().to_string()).collect();
        let mut game = Game::new(rules_by_id(rules).unwrap(), names, 4).unwrap();
        while !game.is_over() {
            let seat = game.current_player().unwrap_or(0);
            let action = game.bot_action(bots[seat].as_ref()).unwrap();
            game.apply(action).unwrap();
            assert_all_cards_present(&game);
        }
    }
}

/// How many copies of `card` everyone can be sure `player` holds, worked out
/// from the public turns and melds alone. Copies seen to arrive since any moment,
/// less those seen to leave since then, must still be there.
fn sure_copies(view: &GameView, player: usize, card: Card) -> usize {
    let is = |c: Card| (c == card) as i32;
    let mut steps = Vec::new();
    for turn in view.turns.iter().filter(|t| t.player == player) {
        steps.push(turn.drawn.map_or(0, is));
        steps.push(-is(turn.discard));
    }
    let laid: i32 = view
        .laid
        .iter()
        .filter(|l| l.player == player)
        .flat_map(|l| l.melds.iter().flat_map(|m| &m.cards))
        .map(|&c| is(c))
        .sum();
    steps.push(-laid);
    if view.current_player == player {
        let drawn = view.drawn.as_ref().and_then(|d| d.card);
        steps.push(drawn.map_or(0, is));
    }
    let mut since = 0;
    let mut most = 0;
    for step in steps.iter().rev() {
        since += step;
        most = most.max(since);
    }
    (most + laid) as usize
}

#[test]
fn known_cards_are_exactly_what_public_moves_prove() {
    let copies = |cards: &[Card], card: Card| cards.iter().filter(|&&c| c == card).count();
    let mut faces = standard_deck();
    faces.sort();
    faces.dedup();
    let mut split = 0;
    for rules in RULES_IDS {
        for seed in 0..60 {
            let players = 2 + seed % 6;
            let bots: Vec<Box<dyn Strategy>> = strategies_for(rules)
                .into_iter()
                .cycle_from(seed)
                .take(players)
                .collect();
            let mut game = new_game(rules, players, seed as u64);
            while !game.is_over() {
                let seat = game.current_player().unwrap_or(0);
                let action = game.bot_action(bots[seat].as_ref()).unwrap();
                game.apply(action).unwrap();
                let view = game.view(None);
                let hands = game.snapshot().hands;
                for (player, known) in view.known_cards.iter().enumerate() {
                    for &card in &faces {
                        let count = copies(known, card);
                        assert!(
                            count <= copies(&hands[player], card),
                            "{rules}, seed {seed}: {card} is not in the hand"
                        );
                        assert_eq!(
                            count,
                            sure_copies(&view, player, card),
                            "{rules}, seed {seed}: {card}"
                        );
                    }
                }
                if game.phase() != Phase::RoundOver {
                    continue;
                }
                for laid in &view.laid {
                    let shown: Vec<Card> =
                        laid.melds.iter().flat_map(|m| m.cards.clone()).collect();
                    split += faces
                        .iter()
                        .filter(|&&c| {
                            (1..copies(&hands[laid.player], c)).contains(&copies(&shown, c))
                        })
                        .count();
                }
            }
        }
    }
    assert!(
        split > 20,
        "only {split} hands laid down some copies and kept others"
    );
}

#[test]
fn an_empty_deck_is_refilled_from_under_the_pile_tops() {
    for rules in RULES_IDS {
        let mut game = new_game(rules, 7, 2);
        let mut tops: Vec<Option<Card>> = Vec::new();
        while game.view(None).deck_remaining > 0 {
            game.apply(game.bot_action(&Stubborn).unwrap()).unwrap();
            tops = game
                .view(None)
                .piles
                .iter()
                .map(|p| p.last().copied())
                .collect();
        }
        if game.phase() == Phase::Discard {
            game.apply(game.bot_action(&Stubborn).unwrap()).unwrap();
            tops = game
                .view(None)
                .piles
                .iter()
                .map(|p| p.last().copied())
                .collect();
        }
        assert!(game.view(None).can_draw_from_deck);
        game.apply(PlayerAction::DrawFromDeck).unwrap();
        let view = game.view(None);
        assert!(view.piles.iter().all(|p| p.len() == 1), "{rules}");
        let after: Vec<Option<Card>> = view.piles.iter().map(|p| p.last().copied()).collect();
        assert_eq!(after, tops, "{rules}: tops stay where they were");
        assert_all_cards_present(&game);
    }
}

#[test]
fn a_round_nobody_can_finish_is_closed_by_the_lap_limit() {
    for rules in RULES_IDS {
        let bots: Vec<Box<dyn Strategy>> = vec![Box::new(Stubborn), Box::new(Stubborn)];
        let history = play_game(rules, &bots, 1).unwrap();
        for round in &history.rounds {
            assert!(round.closed_by_lap_limit);
            assert_eq!(round.went_out, None);
            // The limit, then one last turn each.
            assert_eq!(round.turns.len(), 2 * 101);
            assert!(round.results.iter().all(|r| r.points > 0));
        }
        let stats = GameStats::from_history(&history);
        assert_eq!(stats.rounds_closed_by_lap_limit, 11);
        assert!(stats.seats.iter().any(|s| s.reshuffles > 0));
        assert!(history.verify().unwrap());
    }
}

#[test]
fn player_count_is_checked() {
    for players in [0, 1, 8] {
        let names = vec!["x".to_string(); players];
        assert!(Game::new(rules_by_id("standard").unwrap(), names, 0).is_err());
    }
}

#[test]
fn purist_only_uses_the_deck_and_the_pile_before_it() {
    let bots: Vec<Box<dyn Strategy>> = (0..5).map(|_| Box::new(Purist::default()) as _).collect();
    let history = play_game("aunt_janet", &bots, 77).unwrap();
    let mut piles = 0;
    for turn in history.rounds.iter().flat_map(|r| &r.turns) {
        if let DrawRecord::Pile { pile, .. } = turn.draw {
            assert_eq!(pile, (turn.player + 4) % 5);
            piles += 1;
        }
    }
    assert!(piles > 0);
}

#[test]
fn a_strategy_cannot_play_rules_it_does_not_support() {
    let bots: Vec<Box<dyn Strategy>> = (0..2).map(|_| Box::new(Purist::default()) as _).collect();
    assert!(matches!(
        play_game("standard", &bots, 0),
        Err(GameError::UnsupportedStrategy { .. })
    ));
}

#[test]
fn simulator_games_can_be_replayed_one_at_a_time() {
    for rules in RULES_IDS {
        let simulator = Simulator::new(SimulatorConfig {
            rules: rules.into(),
            strategies: vec!["Greedy".into(), "Booker".into(), "Actuary".into()],
            num_games: 5,
            base_seed: 50,
        })
        .unwrap();
        let games = simulator.run().unwrap();
        for (i, stats) in games.iter().enumerate() {
            let history = simulator.play(i).unwrap();
            let seated = GameStats::from_history(&history);
            assert_eq!(&seated.by_entrant(&simulator.seating(i)), stats);
            for seat in &stats.seats {
                let draws = seat.deck_draws
                    + seat.previous_pile_draws
                    + seat.other_pile_draws
                    + seat.own_pile_draws;
                assert_eq!(draws, seat.turns);
            }
            let share: f64 = (0..3).map(|s| stats.win_share(s)).sum();
            assert!((share - 1.0).abs() < 1e-9);
        }
    }
}

#[test]
fn bots_never_miss_a_finished_hand() {
    for strategy in all_strategies() {
        for rules in RULES_IDS {
            if !strategy.supports(rules) || strategy.name() == "Random" {
                continue;
            }
            let bots: Vec<Box<dyn Strategy>> = (0..3)
                .map(|_| five_crowns_core::strategies::strategy_by_name(strategy.name()).unwrap())
                .collect();
            let names = vec!["x".to_string(); 3];
            let mut game = Game::new(rules_by_id(rules).unwrap(), names, 6).unwrap();
            while !game.is_over() {
                let seat = game.current_player().unwrap_or(0);
                let could = game.view(Some(seat)).can_go_out == Some(true);
                let action = game.bot_action(bots[seat].as_ref()).unwrap();
                if could {
                    assert!(
                        matches!(action, PlayerAction::GoOut { .. }),
                        "{} kept {:?}, deadwood {}",
                        strategy.name(),
                        hand(&game),
                        deadwood(&hand(&game), game.view(None).wild_rank)
                    );
                }
                game.apply(action).unwrap();
            }
        }
    }
}

#[test]
fn bots_other_than_random_never_reach_the_lap_limit() {
    for rules in RULES_IDS {
        for strategy in strategies_for(rules) {
            let name = strategy.name();
            if name == "Random" {
                continue;
            }
            for players in [2, 4] {
                let games = Simulator::new(SimulatorConfig {
                    rules: rules.into(),
                    strategies: vec![name.into(); players],
                    num_games: 20,
                    base_seed: 900,
                })
                .unwrap()
                .run()
                .unwrap();
                for game in games {
                    assert_eq!(game.rounds_closed_by_lap_limit, 0, "{name}, {rules}");
                }
            }
        }
    }
}
