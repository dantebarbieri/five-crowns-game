//! The public copy of a finished game, for anyone who has a link to it.
//!
//! Every struct is taken apart field by field, so a field added to a replay
//! later does not compile here until someone decides whether to publish it.

use five_crowns_core::history::GameHistory;
use five_crowns_core::save::{SAVE_NOTICE, SavedGame, Seat};
use five_crowns_core::strategies::strategy_by_name;
use game_accounts::share::{SharedSeat, shared_names};
use serde::Serialize;
use uuid::Uuid;

use crate::bot_names::{BOT_NAMES, same_name};
use crate::bundle::{REPLAY_FORMAT, ReplayBundle, ReplaySeat};
use crate::history::is_human;
use crate::store::{GameConfig, SeatRecord};

#[derive(Debug, Serialize)]
pub struct PublicSeat {
    pub seat: usize,
    pub display_name: String,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub bot_strategy: Option<String>,
    #[serde(skip_serializing_if = "std::ops::Not::not")]
    pub forfeited: bool,
    pub place: Option<u16>,
    pub total: u32,
}

#[derive(Debug, Serialize)]
pub struct PublicReplay {
    pub replay_format: u32,
    pub game: String,
    pub rules_rev: u32,
    pub engine_build: String,
    pub rules: String,
    pub turn_timer_secs: Option<u64>,
    pub rated: bool,
    pub finished: bool,
    /// The seat of whoever made the link.
    pub shared_by: usize,
    pub seats: Vec<PublicSeat>,
    pub save: SavedGame,
    pub history: GameHistory,
}

/// `None` if `sharer` was not a person in this game, or if this version cannot
/// read the stored replay.
pub fn build(
    bundle: &[u8],
    records: &[SeatRecord],
    config: &GameConfig,
    sharer: Uuid,
) -> Option<PublicReplay> {
    let ReplayBundle {
        replay_format,
        game,
        rules_rev,
        engine_build,
        rules,
        turn_timer_secs,
        rated,
        finished,
        seats,
        save,
        history,
    } = serde_json::from_slice(bundle).ok()?;
    if replay_format != REPLAY_FORMAT
        || seats.len() != records.len()
        || save.seats.len() != records.len()
    {
        return None;
    }
    let shared_by = (0..records.len())
        .find(|&i| is_human(&records[i], config, i) && records[i].account_id == Some(sharer))?;
    let bots = bot_names(records, config, shared_by);
    let visible: Vec<SharedSeat> = records
        .iter()
        .enumerate()
        .map(|(i, record)| SharedSeat {
            name: bots[i].as_deref().unwrap_or(&record.name),
            public: i == shared_by || !is_human(record, config, i),
        })
        .collect();
    let names = shared_names(&visible);

    let seats = seats
        .into_iter()
        .zip(&names)
        .enumerate()
        .map(|(i, (seat, name))| {
            let ReplaySeat {
                seat: _,
                account_id: _,
                display_name: _,
                bot_strategy,
                forfeited,
                place,
                total,
            } = seat;
            PublicSeat {
                seat: i,
                display_name: name.clone(),
                bot_strategy,
                forfeited,
                place,
                total,
            }
        })
        .collect();
    let SavedGame {
        format,
        notice: _,
        version,
        engine_rev,
        rules: save_rules,
        seed,
        seats: save_seats,
        actions,
    } = save;
    let save = SavedGame {
        format,
        notice: SAVE_NOTICE.into(),
        version,
        engine_rev,
        rules: save_rules,
        seed,
        seats: save_seats
            .into_iter()
            .zip(&names)
            .map(|(Seat { name: _, strategy }, name)| Seat {
                name: name.clone(),
                strategy,
            })
            .collect(),
        actions,
    };
    let GameHistory {
        engine_rev,
        rules: history_rules,
        seed,
        player_names: _,
        rounds,
        totals,
        winners,
    } = history;
    let history = GameHistory {
        engine_rev,
        rules: history_rules,
        seed,
        player_names: names,
        rounds,
        totals,
        winners,
    };
    Some(PublicReplay {
        replay_format,
        game,
        rules_rev,
        engine_build,
        rules,
        turn_timer_secs,
        rated,
        finished,
        shared_by,
        seats,
        save,
        history,
    })
}

/// What each bot is called in public, and `None` for people. In a game from someone's device
/// they may have named the bots after anyone, so only names that come with the game are kept.
fn bot_names(records: &[SeatRecord], config: &GameConfig, shared_by: usize) -> Vec<Option<String>> {
    let ours = |name: &str| BOT_NAMES.contains(&name) || strategy_by_name(name).is_ok();
    let mut names: Vec<Option<String>> = (0..records.len())
        .map(|i| (!is_human(&records[i], config, i)).then(|| records[i].name.clone()))
        .map(|name| name.filter(|n| ours(n)))
        .collect();
    let mut taken = vec![records[shared_by].name.clone()];
    taken.extend(names.iter().flatten().cloned());
    for i in 0..records.len() {
        if is_human(&records[i], config, i) || names[i].is_some() {
            continue;
        }
        let number = i + 1;
        let free = std::iter::once(format!("Computer {number}"))
            .chain((1..).map(|n| format!("Computer {number} ({n})")))
            .find(|name| !taken.iter().any(|t| same_name(t, name)));
        taken.extend(free.clone());
        names[i] = free;
    }
    names
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::bundle::{self, new_game};
    use five_crowns_core::strategies::strategy_by_name;

    /// Ben was away too long, so a bot has his seat and his name is on a "Bot".
    #[test]
    fn a_forfeited_seat_still_hides_its_person() {
        let (ann, ben, bot) = (Uuid::new_v4(), Uuid::new_v4(), Uuid::new_v4());
        let seat = |name: &str, strategy: Option<&str>, account_id| SeatRecord {
            name: name.into(),
            kind: if strategy.is_some() { "Bot" } else { "Human" }.into(),
            bot_strategy: strategy.map(Into::into),
            session_token: None,
            account_id,
            guest: false,
        };
        let records = [
            seat("Player 2", None, Some(ann)),
            seat("Benedict", Some("Greedy"), Some(ben)),
            seat("Mia", Some("Greedy"), Some(bot)),
            seat("Zebulon", None, None),
        ];
        let config = GameConfig {
            seed: 7.into(),
            rules: "standard".into(),
            num_players: 4,
            creator: 0,
            turn_timer_secs: None,
            hints: true,
            ledger: None,
            started_at: None,
            forfeits: vec![(1, 100)],
            human_actions: 1,
            party: None,
        };
        let mut game = new_game(&records, &config).unwrap();
        let greedy = strategy_by_name("Greedy").unwrap();
        let mut actions = vec![];
        while !game.is_over() {
            let action = game.bot_action(greedy.as_ref()).unwrap();
            game.apply(action.clone()).unwrap();
            actions.push(action);
        }
        let stored = bundle::build(&records, &config, &actions).unwrap();

        let copy = build(&stored, &records, &config, ann).unwrap();
        let names = ["Player 2", "Player 2 (1)", "Mia", "Player 4"];
        assert_eq!(copy.history.player_names, names);
        assert!(copy.save.seats.iter().map(|s| &s.name).eq(&names));
        assert!(copy.seats.iter().map(|s| &s.display_name).eq(&names));
        assert!(copy.seats[1].forfeited);
        assert_eq!(copy.shared_by, 0);
        // It plays exactly as before.
        assert_eq!(copy.save.game().unwrap().totals(), game.totals());
        let text = serde_json::to_string(&copy).unwrap();
        for secret in ["Benedict", "Zebulon", "account"] {
            assert!(!text.contains(secret), "{secret}");
        }
        for id in [ann, ben, bot] {
            assert!(!text.contains(&id.to_string()));
        }

        assert!(build(&stored, &records, &config, bot).is_none());
        assert!(build(&stored, &records[1..], &config, ann).is_none());
        let newer = String::from_utf8(stored).unwrap();
        let newer = newer.replacen("\"replay_format\":1", "\"replay_format\":2", 1);
        assert!(build(newer.as_bytes(), &records, &config, ann).is_none());
    }
}
