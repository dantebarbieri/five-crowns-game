//! Browser bindings: JSON strings in and out, no game logic of its own.

use five_crowns_core::card::Card;
use five_crowns_core::game::{ENGINE_REV, Game, GameView, Phase, PlayerAction};
use five_crowns_core::meld::Meld;
use five_crowns_core::rules::{RULES_IDS, rules_by_id};
use five_crowns_core::save::{SavedGame, Seat};
use five_crowns_core::seed::GameSeed;
use five_crowns_core::simulator::{Simulator, SimulatorConfig, Tally};
use five_crowns_core::solver::{self, Layout};
use five_crowns_core::strategies::{strategies_for, strategy_by_name};
use five_crowns_core::strategy::StrategyDescription;
use serde::{Deserialize, Serialize};
use wasm_bindgen::prelude::*;

type Js<T> = Result<T, JsError>;

fn json(value: &impl Serialize) -> Js<String> {
    Ok(serde_json::to_string(value)?)
}

fn parse<'a, T: Deserialize<'a>>(text: &'a str) -> Js<T> {
    Ok(serde_json::from_str(text)?)
}

#[wasm_bindgen]
pub fn engine_rev() -> u32 {
    ENGINE_REV
}

#[derive(Serialize)]
struct RuleSet {
    id: &'static str,
    name: &'static str,
    min_players: usize,
    max_players: usize,
    strategies: Vec<Bot>,
}

#[derive(Serialize)]
struct Bot {
    #[serde(flatten)]
    about: StrategyDescription,
    /// Null for a bot that wins too rarely to rate.
    rating: Option<i64>,
}

/// Ratings measured by `five-crowns-calibrate`.
const BOTS: &str = include_str!("../../bots.json");

fn rating(bots: &serde_json::Value, strategy: &str, rules: &str) -> Option<i64> {
    let pool = match rules {
        "standard" => "fivecrowns:ffa",
        _ => "fivecrowns:janet-ffa",
    };
    let bot = bots["bots"]
        .as_array()?
        .iter()
        .find(|b| b["strategy"] == strategy)?;
    bot["ratings"][pool]["display"].as_i64()
}

/// Every rule set, with the bots that may be offered for it.
#[wasm_bindgen]
pub fn rule_sets() -> Js<String> {
    let ratings = serde_json::from_str(BOTS)?;
    let sets = RULES_IDS
        .iter()
        .map(|&id| {
            let rules = rules_by_id(id)?;
            Ok(RuleSet {
                id,
                name: rules.name(),
                min_players: rules.min_players(),
                max_players: rules.max_players(),
                strategies: strategies_for(id)
                    .iter()
                    .map(|s| Bot {
                        about: s.describe(),
                        rating: rating(&ratings, s.name(), id),
                    })
                    .collect(),
            })
        })
        .collect::<Js<Vec<_>>>()?;
    json(&sets)
}

#[wasm_bindgen]
pub fn card_points(card: &str, wild_rank: u8) -> Js<u16> {
    let card: Card = card.parse().map_err(|e: String| JsError::new(&e))?;
    Ok(card.points(wild_rank))
}

#[derive(Serialize)]
struct Evaluation {
    /// The meld each group makes, or null.
    melds: Vec<Option<Meld>>,
    /// Loose cards and cards in groups that are not melds.
    leftover: Vec<Card>,
    points: u16,
}

fn evaluation(loose: Vec<Card>, groups: &[Vec<Card>], wild_rank: u8) -> Evaluation {
    let melds: Vec<Option<Meld>> = groups
        .iter()
        .map(|cards| Meld::from_cards(cards, wild_rank))
        .collect();
    let mut leftover = loose;
    for (group, meld) in groups.iter().zip(&melds) {
        if meld.is_none() {
            leftover.extend(group);
        }
    }
    let points = leftover.iter().map(|c| c.points(wild_rank)).sum();
    Evaluation {
        melds,
        leftover,
        points,
    }
}

/// Judge groups a player made by hand.
#[wasm_bindgen]
pub fn evaluate_groups(loose: &str, groups: &str, wild_rank: u8) -> Js<String> {
    json(&evaluation(
        parse(loose)?,
        &parse::<Vec<Vec<Card>>>(groups)?,
        wild_rank,
    ))
}

#[wasm_bindgen]
pub fn best_layout(cards: &str, wild_rank: u8) -> Js<String> {
    json(&solver::best_layout(&parse::<Vec<Card>>(cards)?, wild_rank))
}

#[derive(Serialize)]
struct BestTurn {
    discard: Card,
    layout: Layout,
}

/// The discard that leaves the fewest points, and the melds after it.
#[wasm_bindgen]
pub fn best_turn(cards: &str, wild_rank: u8) -> Js<String> {
    let best = solver::best_turn(&parse::<Vec<Card>>(cards)?, wild_rank);
    json(&best.map(|(discard, layout)| BestTurn { discard, layout }))
}

#[derive(Serialize)]
struct SaveInfo {
    rules: String,
    seats: Vec<Seat>,
    engine_rev: u32,
    /// False when another engine revision wrote it.
    current: bool,
    actions: usize,
    /// Why it cannot be replayed with this engine, if it cannot.
    problem: Option<String>,
    round: usize,
    finished: bool,
    totals: Vec<u32>,
}

/// Look at a save before opening it. Fails only if it is not a save at all.
#[wasm_bindgen]
pub fn inspect_save(text: &str) -> Js<String> {
    let save = SavedGame::parse(text)?;
    let game = save.game();
    let (round, finished, totals) = match &game {
        Ok(game) => (
            game.snapshot().round,
            game.is_over(),
            game.totals().to_vec(),
        ),
        Err(_) => (0, false, Vec::new()),
    };
    json(&SaveInfo {
        current: save.is_current(),
        engine_rev: save.engine_rev,
        actions: save.actions.len(),
        problem: game.err().map(|e| e.to_string()),
        rules: save.rules,
        seats: save.seats,
        round,
        finished,
        totals,
    })
}

#[derive(Deserialize)]
struct NewGame {
    rules: String,
    seed: GameSeed,
    seats: Vec<Seat>,
}

/// A game on this device. It holds every hidden card, so the page must only
/// render the views it asks for.
#[wasm_bindgen]
pub struct LocalGame {
    game: Game,
    save: SavedGame,
}

#[wasm_bindgen]
impl LocalGame {
    #[wasm_bindgen(constructor)]
    pub fn new(config: &str) -> Js<LocalGame> {
        let NewGame { rules, seed, seats } = parse(config)?;
        let save = SavedGame::new(&rules, seed, seats, Vec::new());
        Ok(LocalGame {
            game: save.game()?,
            save,
        })
    }

    pub fn load(text: &str) -> Js<LocalGame> {
        let old = SavedGame::parse(text)?;
        // Its actions are legal under this engine, so it continues as ours.
        let save = SavedGame::new(&old.rules, old.seed, old.seats, old.actions);
        Ok(LocalGame {
            game: save.game()?,
            save,
        })
    }

    pub fn save(&self) -> Js<String> {
        json(&self.save)
    }

    pub fn view(&self, viewer: Option<usize>) -> Js<String> {
        json(&self.game.view(viewer))
    }

    pub fn act(&mut self, action: &str) -> Js<()> {
        self.apply(parse(action)?)
    }

    /// Play the current seat's move if a bot sits there. Returns whether it did.
    pub fn bot_act(&mut self) -> Js<bool> {
        let Some(seat) = self.game.current_player() else {
            return Ok(false);
        };
        let Some(name) = &self.save.seats[seat].strategy else {
            return Ok(false);
        };
        let action = self.game.bot_action(strategy_by_name(name)?.as_ref())?;
        self.apply(action)?;
        Ok(true)
    }

    fn apply(&mut self, action: PlayerAction) -> Js<()> {
        self.game.apply(action.clone())?;
        self.save.actions.push(action);
        Ok(())
    }
}

#[derive(Serialize)]
struct Analysis {
    player: usize,
    hand: Vec<Card>,
    /// The best discard, when this player is about to discard.
    discard: Option<Card>,
    layout: Layout,
    /// What the player did next.
    chosen: Option<Chosen>,
}

#[derive(Serialize)]
struct Chosen {
    discard: Card,
    points: u16,
}

#[derive(Serialize)]
struct Frame {
    view: GameView,
    /// The viewer's hand, or everyone's when there is no viewer.
    analysis: Vec<Analysis>,
}

#[derive(Serialize)]
struct ReplayInfo {
    finished: bool,
    rules: String,
    seats: Vec<Seat>,
    /// Actions in the game: frames run from 0 to this number.
    actions: usize,
    /// The frame each round starts on.
    rounds: Vec<usize>,
}

/// Steps through a saved game.
#[wasm_bindgen]
pub struct Replay {
    finished: bool,
    save: SavedGame,
    at: usize,
    game: Game,
    rounds: Vec<usize>,
}

#[wasm_bindgen]
impl Replay {
    #[wasm_bindgen(constructor)]
    pub fn new(text: &str) -> Js<Replay> {
        let save = SavedGame::parse(text)?;
        let finished = save.game()?.is_over() && save.is_current();
        let later = save
            .actions
            .iter()
            .enumerate()
            .filter(|(_, action)| **action == PlayerAction::ContinueToNextRound)
            .map(|(at, _)| at + 1);
        let rounds = std::iter::once(0).chain(later).collect();
        Ok(Replay {
            finished,
            game: save.game_at(0)?,
            save,
            at: 0,
            rounds,
        })
    }

    pub fn info(&self) -> Js<String> {
        json(&ReplayInfo {
            finished: self.finished,
            rules: self.save.rules.clone(),
            seats: self.save.seats.clone(),
            actions: self.save.actions.len(),
            rounds: self.rounds.clone(),
        })
    }

    /// The table after `index` actions, as `viewer` saw it, or with all hands
    /// open.
    pub fn frame(&mut self, index: usize, viewer: Option<usize>) -> Js<String> {
        let index = index.min(self.save.actions.len());
        if index < self.at {
            self.game = self.save.game_at(index)?;
        } else {
            for action in &self.save.actions[self.at..index] {
                self.game.apply(action.clone())?;
            }
        }
        self.at = index;
        json(&Frame {
            view: self.game.view(viewer),
            analysis: self.analyze(viewer),
        })
    }

    fn analyze(&self, viewer: Option<usize>) -> Vec<Analysis> {
        let table = self.game.snapshot();
        if matches!(table.phase, Phase::RoundOver | Phase::GameOver) {
            return Vec::new();
        }
        let next = self.save.actions.get(self.at);
        let laid = self.game.view(None).laid;
        table
            .hands
            .into_iter()
            .enumerate()
            .filter(|(player, _)| viewer.is_none_or(|v| v == *player))
            .map(|(player, hand)| {
                let done = laid.iter().any(|l| l.player == player);
                let discarding =
                    !done && table.phase == Phase::Discard && table.current_player == player;
                let best = discarding
                    .then(|| solver::best_turn(&hand, table.wild_rank))
                    .flatten();
                let (discard, layout) = match best {
                    Some((discard, layout)) => (Some(discard), layout),
                    None => (None, solver::best_layout(&hand, table.wild_rank)),
                };
                Analysis {
                    player,
                    discard,
                    layout,
                    chosen: next
                        .filter(|_| discarding)
                        .and_then(|action| chosen(action, &hand, table.wild_rank)),
                    hand,
                }
            })
            .collect()
    }
}

#[wasm_bindgen]
pub fn review(text: &str, seat: usize) -> Js<String> {
    json(&SavedGame::parse(text)?.review(seat)?)
}

fn chosen(action: &PlayerAction, hand: &[Card], wild_rank: u8) -> Option<Chosen> {
    let (discard, melds) = match action {
        PlayerAction::Discard { card } => (*card, None),
        PlayerAction::GoOut { discard, melds } | PlayerAction::LayDown { discard, melds } => {
            (*discard, Some(melds))
        }
        _ => return None,
    };
    let mut kept = hand.to_vec();
    kept.remove(kept.iter().position(|&c| c == discard)?);
    let points = match melds {
        None => solver::deadwood(&kept, wild_rank),
        // On a last turn the player pays for any meld they missed.
        Some(melds) => {
            for card in melds.iter().flatten() {
                kept.remove(kept.iter().position(|c| c == card)?);
            }
            kept.iter().map(|c| c.points(wild_rank)).sum()
        }
    };
    Some(Chosen { discard, points })
}

#[derive(Serialize)]
struct GameRow {
    index: usize,
    scores: Vec<u32>,
    winners: Vec<usize>,
    turns: u32,
}

/// One worker's share of a batch of bot games: every `step`th game from `first`.
#[wasm_bindgen]
pub struct SimulationBatch {
    simulator: Simulator,
    tally: Tally,
    num_games: usize,
    next: usize,
    step: usize,
}

#[wasm_bindgen]
impl SimulationBatch {
    #[wasm_bindgen(constructor)]
    pub fn new(config: &str, first: usize, step: usize) -> Js<SimulationBatch> {
        let config: SimulatorConfig = parse(config)?;
        let players = config.strategies.len();
        let rules = rules_by_id(&config.rules)?;
        if !(rules.min_players()..=rules.max_players()).contains(&players) {
            return Err(JsError::new("this game needs 2 to 7 players"));
        }
        Ok(SimulationBatch {
            tally: Tally::new(players),
            num_games: config.num_games,
            simulator: Simulator::new(config)?,
            next: first,
            step: step.max(1),
        })
    }

    pub fn finished(&self) -> bool {
        self.next >= self.num_games
    }

    /// Play the next game and return its row, listing players in config order.
    pub fn run(&mut self) -> Js<String> {
        if self.finished() {
            return Err(JsError::new("this batch is finished"));
        }
        let stats = self.simulator.stats(self.next)?;
        self.tally.add(&stats);
        let row = GameRow {
            index: self.next,
            scores: stats.seats.iter().map(|s| s.score).collect(),
            turns: stats.round_turns.iter().sum(),
            winners: stats.winners,
        };
        self.next += self.step;
        json(&row)
    }

    /// Exact sums so far, for [`merged_summary`].
    pub fn tally(&self) -> Js<String> {
        json(&self.tally)
    }

    /// A game of this batch as a save, for the replay viewer.
    pub fn game(&self, index: usize) -> Js<String> {
        json(&SavedGame::from_simulation(&self.simulator.play(index)?))
    }
}

/// Statistics over the shares of a batch, however it was split.
#[wasm_bindgen]
pub fn merged_summary(tallies: Vec<String>) -> Js<String> {
    let mut parts = tallies.iter().map(|text| parse::<Tally>(text));
    let mut whole = parts
        .next()
        .ok_or_else(|| JsError::new("nothing to add up"))??;
    for part in parts {
        whole.merge(&part?);
    }
    json(&whole.summary())
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::{Value, json};

    fn read(text: Js<String>) -> Value {
        serde_json::from_str(&text.unwrap_or_else(|_| panic!("the call failed"))).unwrap()
    }

    fn game() -> LocalGame {
        let config = json!({
            "rules": "aunt_janet",
            "seed": 3,
            "seats": [
                {"name": "Ann", "strategy": null},
                {"name": "Bot", "strategy": "Greedy"},
                {"name": "Cam", "strategy": "Purist"},
            ],
        });
        LocalGame::new(&config.to_string()).unwrap_or_else(|_| panic!("no game"))
    }

    /// Ann draws from the deck and plays what the solver suggests.
    fn play_out(game: &mut LocalGame) {
        loop {
            if game.bot_act().unwrap_or(false) {
                continue;
            }
            let view = read(game.view(Some(0)));
            let action = match view["phase"].as_str().unwrap() {
                "game_over" => return,
                "round_over" => json!({"type": "continue_to_next_round"}),
                "draw" => json!({"type": "draw_from_deck"}),
                _ => {
                    let wild = view["wild_rank"].as_u64().unwrap() as u8;
                    let best = read(best_turn(&view["hand"].to_string(), wild));
                    let melds: Vec<Value> = best["layout"]["melds"]
                        .as_array()
                        .unwrap()
                        .iter()
                        .map(|m| m["cards"].clone())
                        .collect();
                    let discard = &best["discard"];
                    if view["final_turn"] == true {
                        json!({"type": "lay_down", "discard": discard, "melds": melds})
                    } else if best["layout"]["points"] == 0 {
                        json!({"type": "go_out", "discard": discard, "melds": melds})
                    } else {
                        json!({"type": "discard", "card": discard})
                    }
                }
            };
            assert!(game.act(&action.to_string()).is_ok(), "{action}");
        }
    }

    #[test]
    fn a_mixed_game_saves_loads_and_replays() {
        let mut game = game();
        play_out(&mut game);
        let save = game.save().unwrap_or_default();
        let loaded = LocalGame::load(&save).unwrap_or_else(|_| panic!("no load"));
        assert_eq!(read(loaded.view(None)), read(game.view(None)));

        let info = read(inspect_save(&save));
        assert_eq!(
            (&info["current"], &info["finished"]),
            (&json!(true), &json!(true))
        );

        let mut replay = Replay::new(&save).unwrap_or_else(|_| panic!("no replay"));
        let about = read(replay.info());
        assert_eq!(about["rounds"].as_array().unwrap().len(), 11);
        let last = about["actions"].as_u64().unwrap() as usize;
        assert_eq!(
            read(replay.frame(last, None))["view"],
            read(game.view(None))
        );
        for index in [40, 7, 8, 0] {
            let open = read(replay.frame(index, None));
            if open["view"]["phase"] == "round_over" {
                assert_eq!(open["analysis"], json!([]));
                continue;
            }
            assert_eq!(open["analysis"].as_array().unwrap().len(), 3);
            let own = read(replay.frame(index, Some(1)));
            assert_eq!(own["analysis"].as_array().unwrap().len(), 1);
            assert_eq!(own["analysis"][0]["hand"], own["view"]["hand"]);
        }
    }

    #[test]
    fn groups_are_judged_by_the_engine() {
        let groups = json!([["9H", "9C", "9D"], ["4S", "5S", "7S"]]).to_string();
        let result = read(evaluate_groups(r#"["Joker"]"#, &groups, 8));
        assert_eq!(result["melds"][0]["kind"]["type"], "book");
        assert_eq!(result["melds"][1], Value::Null);
        assert_eq!(result["points"], 50 + 16);
    }

    #[test]
    fn rule_sets_offer_only_their_own_bots() {
        let sets = read(rule_sets());
        let names = |i: usize| sets[i]["strategies"].to_string();
        assert!(!names(0).contains("Purist"));
        assert!(names(1).contains("Purist"));
    }

    #[test]
    fn a_simulated_game_can_be_replayed() {
        let config = json!({
            "rules": "standard", "strategies": ["Greedy", "Runner"], "num_games": 5, "base_seed": 1,
        });
        let mut batches = [0, 1].map(|first| {
            SimulationBatch::new(&config.to_string(), first, 2)
                .unwrap_or_else(|_| panic!("no batch"))
        });
        let mut rows = Vec::new();
        for batch in &mut batches {
            while !batch.finished() {
                rows.push(read(batch.run()));
            }
        }
        rows.sort_by_key(|row| row["index"].as_u64());
        assert_eq!(rows.len(), 5);
        let info = read(inspect_save(&batches[0].game(4).unwrap_or_default()));
        let mut scores = [info["totals"].clone(), rows[4]["scores"].clone()];
        scores.iter_mut().for_each(|s| {
            s.as_array_mut()
                .unwrap()
                .sort_by_key(|v| v.as_u64().unwrap())
        });
        assert_eq!(scores[0], scores[1]);
        let tallies = batches.iter().map(|b| b.tally().unwrap_or_default());
        assert_eq!(read(merged_summary(tallies.collect()))["num_games"], 5);
    }
}
