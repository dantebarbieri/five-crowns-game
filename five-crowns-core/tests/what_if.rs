//! "What if I had drawn from the deck?" after a round.

use five_crowns_core::card::Card;
use five_crowns_core::game::{Game, Phase, PlayerAction};
use five_crowns_core::history::{DrawRecord, PlayerResult, RoundHistory, TurnRecord};
use five_crowns_core::meld::Meld;
use five_crowns_core::rules::{RULES_IDS, StandardRules, rules_by_id};
use five_crowns_core::solver::deadwood_after_discard;
use five_crowns_core::strategies::strategies_for;
use five_crowns_core::what_if::what_ifs;

/// Follow whole games, noting what each player held and what lay on the deck
/// whenever they took a discard.
#[test]
fn answers_match_what_was_on_the_deck() {
    for rules in RULES_IDS {
        let (mut answers, mut better, mut worse) = (0, 0, 0);
        for seed in 0..12 {
            let bots: Vec<_> = strategies_for(rules).into_iter().skip(1).take(5).collect();
            let names = bots.iter().map(|b| b.name().to_string()).collect();
            let mut game = Game::new(rules_by_id(rules).unwrap(), names, seed).unwrap();
            let mut noted = vec![None; bots.len()];
            loop {
                let view = game.view(None);
                if !matches!(game.phase(), Phase::RoundOver | Phase::GameOver) {
                    assert!(view.what_ifs.is_empty(), "the round is still on");
                } else {
                    let players: Vec<usize> = view.what_ifs.iter().map(|w| w.player).collect();
                    let expected: Vec<usize> =
                        (0..bots.len()).filter(|&p| noted[p].is_some()).collect();
                    assert_eq!(players, expected);
                    for answer in &view.what_ifs {
                        let (hand, top): (Vec<Card>, Option<Card>) =
                            noted[answer.player].clone().unwrap();
                        let actual = view.results.as_ref().unwrap()[answer.player].points;
                        assert_eq!(answer.points, actual);
                        assert_eq!(answer.instead.as_ref().map(|i| i.card), top);
                        let Some(instead) = &answer.instead else {
                            continue;
                        };
                        let mut with = hand;
                        with.push(instead.card);
                        assert_eq!(
                            instead.result.points,
                            u32::from(deadwood_after_discard(&with, view.wild_rank))
                        );
                        let melds = instead.result.melds.iter().flat_map(|m| m.cards.clone());
                        let mut used: Vec<Card> =
                            melds.chain(instead.result.leftover.clone()).collect();
                        used.push(instead.discard);
                        used.sort();
                        with.sort();
                        assert_eq!(used, with);
                        answers += 1;
                        better += usize::from(instead.result.points < actual);
                        worse += usize::from(instead.result.points > actual);
                    }
                    noted.fill(None);
                }
                if game.is_over() {
                    break;
                }
                let seat = game.current_player().unwrap_or(0);
                let action = game.bot_action(bots[seat].as_ref()).unwrap();
                match action {
                    PlayerAction::DrawFromDeck => noted[seat] = None,
                    PlayerAction::DrawFromPile { .. } => {
                        let hidden = game.snapshot();
                        noted[seat] =
                            Some((hidden.hands[seat].clone(), hidden.deck.last().copied()));
                    }
                    _ => {}
                }
                game.apply(action).unwrap();
            }
        }
        assert!(
            answers > 50 && better > 0 && worse > 0,
            "{rules}: {answers}"
        );
    }
}

/// One player with 9 9 4 of a 3-card round takes the third 9 and goes out.
fn took_a_nine(deck: &[&str]) -> RoundHistory {
    let card = |code: &str| code.parse::<Card>().unwrap();
    let nines = ["9H", "9C", "9D"].map(card);
    let result = PlayerResult {
        melds: vec![Meld::from_cards(&nines, 3).unwrap()],
        leftover: vec![],
        points: 0,
    };
    let dealt = ["9H", "9C", "4S"].map(card);
    let order = dealt.iter().copied().chain(deck.iter().map(|c| card(c)));
    RoundHistory {
        round: 0,
        wild_rank: 3,
        dealer: 0,
        deck: order.collect(),
        dealt_hands: vec![dealt.to_vec()],
        opening_discard: None,
        turns: vec![TurnRecord {
            player: 0,
            draw: DrawRecord::Pile {
                pile: 0,
                card: card("9D"),
            },
            discard: card("4S"),
            discard_pile: 0,
            melds: Some(result.melds.clone()),
            went_out: true,
        }],
        went_out: Some(0),
        closed_by_lap_limit: false,
        results: vec![result],
        totals: vec![0],
    }
}

#[test]
fn the_deck_can_be_worse() {
    let answers = what_ifs(&took_a_nine(&["KH", "9S"]), &StandardRules);
    let instead = answers[0].instead.as_ref().unwrap();
    // 9 9 4 and a king: the king goes, and nothing melds.
    assert_eq!(instead.card, instead.discard);
    assert_eq!(instead.result.points, 22);
}

#[test]
fn an_empty_deck_has_no_next_card() {
    let answers = what_ifs(&took_a_nine(&[]), &StandardRules);
    assert_eq!((answers.len(), &answers[0].instead), (1, &None));
}
