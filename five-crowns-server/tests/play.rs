//! Tables, turns and timers, mostly over real sockets.

mod common;

use std::time::Duration;

use common::*;
use five_crowns_core::game::{Phase, PlayerAction};
use five_crowns_server::limits;
use five_crowns_server::lobby::Lobby;
use five_crowns_server::messages::PlayerSlotType;
use five_crowns_server::room::{Role, Room, RoomPhase, STALE, Tick};
use five_crowns_server::{AppStateInner, ws};
use serde_json::json;

fn lobby() -> Lobby {
    instant(Lobby::new(10))
}

/// Alice hosts, Bob joins; both connected, with the game not yet started.
async fn table(lobby: Lobby, rules: &str) -> (five_crowns_server::AppState, Table) {
    let state = new_state(lobby);
    let addr = serve(state.clone()).await;
    let new = json!({ "player_name": "Alice", "num_players": 2, "rules": rules });
    let (status, created) = post(addr, "/rooms", new).await;
    assert_eq!(status, 200, "{created}");
    let code = text(&created, "room_code");
    let (_, joined) = post(
        addr,
        &format!("/rooms/{}/join", code.to_lowercase()),
        json!({ "player_name": "Bob" }),
    )
    .await;
    assert_eq!(joined["player_index"], 1);
    let sessions = [
        text(&created, "session_token"),
        text(&joined, "session_token"),
    ];
    let a = Client::connect(addr, &code, &sessions[0]).await;
    let mut b = Client::connect(addr, &code, &sessions[1]).await;
    b.wait_for("RoomState").await;
    let t = Table {
        addr,
        code,
        sessions,
        a,
        b,
    };
    (state, t)
}

struct Table {
    addr: std::net::SocketAddr,
    code: String,
    sessions: [String; 2],
    a: Client,
    b: Client,
}

#[tokio::test]
async fn a_table_is_set_up_and_played() {
    for rules in RULES {
        let (state, mut t) = table(lobby(), rules).await;
        // Only the host may change things.
        t.b.send(json!({ "type": "StartGame" })).await;
        assert_eq!(t.b.wait_for("Error").await["code"], "not_host");
        t.a.send(json!({ "type": "SetTurnTimer", "secs": 5 })).await;
        assert_eq!(t.a.wait_for("Error").await["code"], "refused");
        t.a.send(json!({ "type": "StartGame" })).await;
        t.a.wait_for("GameState").await;
        t.b.wait_for("GameState").await;
        assert_eq!(t.a.game["state"]["hand"].as_array().unwrap().len(), 3);
        let piles = t.a.game["state"]["piles"].as_array().unwrap().len();
        assert_eq!(piles, if rules == "standard" { 1 } else { 2 });

        let room = state.lobby.get_room(&t.code).unwrap();
        play_to_end(&room).await;
        let g = room.lock().await;
        assert_eq!(g.phase, RoomPhase::GameOver);
        assert_eq!(g.last_replay_ref, g.local_ref);
    }
}

#[tokio::test]
async fn a_table_can_be_played_again() {
    let (state, mut t) = table(lobby(), "standard").await;
    let room = state.lobby.get_room(&t.code).unwrap();
    for _ in 0..2 {
        t.a.send(json!({ "type": "StartGame" })).await;
        t.a.wait_for("GameState").await;
        t.a.send(json!({ "type": "ReturnToLobby" })).await;
        t.a.until("a refusal", |v| v["code"] == "refused").await;
        play_to_end(&room).await;
        t.a.send(json!({ "type": "ReturnToLobby" })).await;
        t.a.until("the lobby", |v| v["state"]["phase"] == "lobby")
            .await;
    }
}

#[tokio::test]
async fn duplicate_and_stale_moves_do_nothing() {
    let (state, mut t) = table(lobby(), "standard").await;
    t.a.send(json!({ "type": "StartGame" })).await;
    let room = state.lobby.get_room(&t.code).unwrap();
    t.a.wait_for("GameState").await;
    until_turn(&room, 0, Phase::Draw).await;
    let seq = room.lock().await.game.as_ref().unwrap().action_count();
    let draw = json!({ "type": "Action", "seq": seq, "action": { "type": "draw_from_deck" } });
    // A double click: both arrive, one counts.
    t.a.send(draw.clone()).await;
    t.a.send(draw.clone()).await;
    t.a.until("a refusal", |v| v["code"] == STALE).await;
    let count = |g: &five_crowns_server::room::Room| g.game.as_ref().unwrap().action_count();
    assert_eq!(count(&*room.lock().await), seq + 1);

    // The same draw resent a turn later, when drawing is legal again.
    until_turn(&room, 0, Phase::Discard).await;
    step(&room).await;
    until_turn(&room, 0, Phase::Draw).await;
    let before = count(&*room.lock().await);
    t.a.send(draw).await;
    t.a.until("a refusal", |v| v["code"] == STALE).await;
    assert_eq!(count(&*room.lock().await), before);

    // An illegal move, and somebody else's turn.
    let mut g = room.lock().await;
    let go = PlayerAction::ContinueToNextRound;
    assert!(g.act(0, before, go).is_err());
    let draw = PlayerAction::DrawFromDeck;
    assert_eq!(g.act(1, before, draw).unwrap_err(), "It is not your turn");
    assert_eq!(count(&g), before);
}

#[tokio::test]
async fn an_arrangement_survives_a_dropped_connection_and_is_private() {
    let (state, mut t) = table(lobby(), "standard").await;
    t.a.send(json!({ "type": "StartGame" })).await;
    let hand = t.b.wait_for("GameState").await["state"]["hand"].clone();
    let hand = hand.as_array().unwrap();
    // Out of turn, in an order of Bob's own.
    let kept = json!({ "groups": [[hand[2], hand[0]]], "loose": [hand[1]] });
    t.b.send(json!({ "type": "Arrange", "round": 0, "arrangement": kept }))
        .await;
    t.b.send(json!({ "type": "Ping" })).await;
    t.b.wait_for("Pong").await;

    let mut again = Client::connect(t.addr, &t.code, &t.sessions[1]).await;
    assert_eq!(again.wait_for("GameState").await["arrangement"], kept);
    assert_eq!(t.b.closed().await, ws::CLOSE_REPLACED);
    let mut alice = Client::connect(t.addr, &t.code, &t.sessions[0]).await;
    assert!(
        alice
            .wait_for("GameState")
            .await
            .get("arrangement")
            .is_none()
    );

    // It does not outlive the round, and junk is refused.
    let room = state.lobby.get_room(&t.code).unwrap();
    while room.lock().await.game.as_ref().unwrap().view(None).round == 0 {
        step(&room).await;
    }
    let mut again = Client::connect(t.addr, &t.code, &t.sessions[1]).await;
    let first = again.wait_for("GameState").await;
    assert!(first.get("arrangement").is_none());
    let junk = json!({ "groups": vec![vec![hand[0].clone(); 4]; 4], "loose": [] });
    again
        .send(json!({ "type": "Arrange", "round": 1, "arrangement": junk }))
        .await;
    again.wait_for("Error").await;
}

#[tokio::test]
async fn hints_can_be_turned_off() {
    let (state, mut t) = table(lobby(), "standard").await;
    t.a.send(json!({ "type": "SetHints", "on": false })).await;
    t.a.until("hints off", |v| v["state"]["hints"] == false)
        .await;
    t.a.send(json!({ "type": "StartGame" })).await;
    t.a.wait_for("GameState").await;
    let room = state.lobby.get_room(&t.code).unwrap();
    until_turn(&room, 0, Phase::Discard).await;
    let g = room.lock().await;
    assert!(g.game.as_ref().unwrap().view(Some(0)).can_go_out.is_some());
    let sent = serde_json::to_value(g.game_message(Role::Seat(0), false)).unwrap();
    assert!(sent["state"]["can_go_out"].is_null());
    drop(g);
    // Fixed once the game is on.
    t.a.send(json!({ "type": "SetHints", "on": true })).await;
    t.a.wait_for("Error").await;
}

#[tokio::test]
async fn a_turn_that_runs_out_draws_and_discards_the_drawn_card() {
    let lobby = lobby();
    let (code, _) = start_game(&lobby, "standard", &["Greedy"]).await;
    let room = lobby.get_room(&code).unwrap();
    until_turn(&room, 0, Phase::Draw).await;
    // Greedy may have gone out already.
    while room
        .lock()
        .await
        .game
        .as_ref()
        .unwrap()
        .view(None)
        .final_turn
    {
        step(&room).await;
        until_turn(&room, 0, Phase::Draw).await;
    }
    let mut g = room.lock().await;
    g.players[0].conn = Some(1);
    // Sorted, since the card drawn may be a second copy of one in the hand.
    let hand = |g: &Room| {
        let mut hand = g.game.as_ref().unwrap().view(Some(0)).hand.unwrap();
        hand.sort();
        hand
    };
    let held = hand(&g);
    assert!(matches!(g.tick(), Ok(Tick::Wait(_))), "not yet");
    g.step_start -= Duration::from_secs(61);
    let (before, by_hand) = (g.action_log.len(), g.human_actions);
    assert_eq!(g.tick(), Ok(Tick::Acted));
    let done = &g.action_log[before..];
    assert_eq!(done.len(), 2, "one turn, not the next as well");
    assert_eq!(done[0], PlayerAction::DrawFromDeck);
    assert!(matches!(done[1], PlayerAction::Discard { .. }));
    assert_eq!(hand(&g), held);
    assert!(!g.players[0].away, "still here, only slow");
    assert_eq!(g.human_actions, by_hand);
}

#[tokio::test]
async fn a_last_turn_that_runs_out_lays_down_the_best_melds() {
    use five_crowns_core::solver::best_turn;
    let mut laid = 0;
    for _ in 0..20 {
        let lobby = lobby();
        let (code, _) = start_game(&lobby, "standard", &["Greedy"]).await;
        let room = lobby.get_room(&code).unwrap();
        while step(&room).await {
            let mut g = room.lock().await;
            let view = g.game.as_ref().unwrap().view(Some(0));
            if g.current_player() != Some(0) || !view.final_turn || view.phase != Phase::Discard {
                continue;
            }
            g.step_start -= Duration::from_secs(100);
            let (_, best) = best_turn(&view.hand.unwrap(), view.wild_rank).unwrap();
            assert_eq!(g.tick(), Ok(Tick::Acted));
            let game = g.game.as_ref().unwrap();
            let points = game.view(None).round_points.last().unwrap()[0];
            assert_eq!(points, u32::from(best.points));
            laid += 1;
            break;
        }
    }
    assert!(laid > 5);
}

#[tokio::test]
async fn an_absent_player_hands_over_to_a_bot_and_takes_back_over() {
    let lobby = lobby();
    let (code, session) = start_game(&lobby, "standard", &["Greedy"]).await;
    let room = lobby.get_room(&code).unwrap();
    until_turn(&room, 0, Phase::Draw).await;
    let mut g = room.lock().await;
    g.step_start -= Duration::from_secs(61);
    assert_eq!(g.tick(), Ok(Tick::Acted));
    assert!(g.players[0].away);
    assert_eq!(g.lobby_state().players[0].stand_in, Some("Greedy"));
    // From here the game plays itself, across rounds, without anyone.
    while g.game.as_ref().unwrap().view(None).round < 2 {
        assert_eq!(g.tick(), Ok(Tick::Acted));
    }
    let role = g.role_of(&session).unwrap();
    g.connect(role);
    assert!(!g.players[0].away);
    assert_eq!(g.lobby_state().players[0].stand_in, None);
    drop(g);
    until_turn(&room, 0, Phase::Draw).await;
    assert!(matches!(room.lock().await.tick(), Ok(Tick::Wait(_))));
}

#[tokio::test]
async fn without_a_timer_an_absent_player_still_cannot_stall_the_table() {
    let lobby = lobby();
    let (code, _) = start_game(&lobby, "aunt_janet", &["Greedy"]).await;
    let room = lobby.get_room(&code).unwrap();
    until_turn(&room, 0, Phase::Draw).await;
    let mut g = room.lock().await;
    g.turn_timer_secs = None;
    let long_ago = std::time::Instant::now() - Duration::from_secs(121);
    g.step_start = long_ago;
    g.players[0].conn = Some(1);
    g.players[0].disconnected_at = None;
    assert_eq!(g.tick(), Ok(Tick::Wait(Duration::MAX)), "they are thinking");
    g.players[0].conn = None;
    g.players[0].disconnected_at = Some(std::time::Instant::now());
    assert!(matches!(g.tick(), Ok(Tick::Wait(_))), "just dropped");
    g.players[0].disconnected_at = Some(long_ago);
    assert_eq!(g.tick(), Ok(Tick::Acted));
    assert!(g.players[0].away);
}

#[tokio::test]
async fn the_next_round_waits_only_for_people_who_are_here() {
    let mut lobby = lobby();
    lobby.timing.round_break = Duration::from_secs(60);
    let (state, mut t) = table(lobby, "standard").await;
    t.a.send(json!({ "type": "StartGame" })).await;
    t.a.wait_for("GameState").await;
    let room = state.lobby.get_room(&t.code).unwrap();
    until_round_over(&room).await;
    let round = |g: &five_crowns_server::room::Room| g.game.as_ref().unwrap().view(None).round;
    t.a.send(json!({ "type": "Ready", "round": 0 })).await;
    t.b.until("Alice ready", |v| v["ready"] == json!([0])).await;
    tokio::time::sleep(Duration::from_millis(100)).await;
    assert_eq!(round(&*room.lock().await), 0, "Bob is still reading");
    t.b.send(json!({ "type": "Ready", "round": 0 })).await;
    t.b.until("round two", |v| v["state"]["round"] == 1).await;

    // Bob leaves; Alice alone decides. A late "ready" for round one is ignored.
    until_round_over(&room).await;
    t.a.send(json!({ "type": "Ready", "round": 0 })).await;
    drop(t.b);
    tokio::time::sleep(Duration::from_millis(100)).await;
    assert_eq!(round(&*room.lock().await), 1);
    t.a.send(json!({ "type": "Ready", "round": 1 })).await;
    t.a.until("round three", |v| v["state"]["round"] == 2).await;

    // Nobody answers: the pause ends by itself.
    until_round_over(&room).await;
    let mut g = room.lock().await;
    assert!(matches!(g.tick(), Ok(Tick::Wait(_))));
    g.step_start -= Duration::from_secs(61);
    assert_eq!(g.tick(), Ok(Tick::Acted));
    assert_eq!(round(&g), 3);
}

async fn until_round_over(room: &five_crowns_server::room::SharedRoom) {
    while room.lock().await.current_player().is_some() {
        step(room).await;
    }
}

#[tokio::test]
async fn sockets_must_say_who_they_are() {
    let (state, mut t) = table(lobby(), "standard").await;
    for (hello, close) in [
        (
            json!({ "type": "Hello", "session": "nope" }),
            ws::CLOSE_GONE,
        ),
        (json!({ "type": "StartGame" }), ws::CLOSE_POLICY),
    ] {
        let mut c = Client::open(t.addr, &t.code).await;
        c.send(hello).await;
        assert_eq!(c.closed().await, close);
        assert!(c.log.is_empty());
    }
    // A session only opens its own table.
    let (_, other) = post(
        t.addr,
        "/rooms",
        json!({ "player_name": "Eve", "num_players": 2, "rules": "standard" }),
    )
    .await;
    let mut c = Client::connect(t.addr, &t.code, &text(&other, "session_token")).await;
    assert_eq!(c.closed().await, ws::CLOSE_GONE);
    // A removed player is told so.
    t.a.send(json!({ "type": "KickPlayer", "slot": 1 })).await;
    t.b.wait_for("Kicked").await;
    assert_eq!(t.b.closed().await, ws::CLOSE_GONE);
    assert_eq!(state.lobby.sessions.len(), 2);
}

#[tokio::test]
async fn floods_and_large_messages_are_cut_off() {
    let state = std::sync::Arc::new(AppStateInner::new(lobby()));
    let addr = serve(state.clone()).await;
    let new = json!({ "player_name": "Alice", "num_players": 2, "rules": "standard" });
    let (_, created) = post(addr, "/rooms", new.clone()).await;
    let (code, session) = (text(&created, "room_code"), text(&created, "session_token"));
    let mut c = Client::connect(addr, &code, &session).await;
    for _ in 0..=limits::MAX_MESSAGES {
        c.send(json!({ "type": "Ping" })).await;
    }
    assert_eq!(c.closed().await, ws::CLOSE_POLICY);
    let mut c = Client::connect(addr, &code, &session).await;
    c.wait_for("RoomState").await;
    c.send(json!({ "type": "Ping", "x": "x".repeat(limits::MAX_WS_MESSAGE) }))
        .await;
    c.closed().await;

    let long = json!({ "player_name": "x".repeat(limits::MAX_BODY), "num_players": 2, "rules": "standard" });
    assert_eq!(post(addr, "/rooms", long).await.0, 413);
    let mut statuses = Vec::new();
    for _ in 0..limits::MAX_CREATES {
        statuses.push(post(addr, "/rooms", new.clone()).await.0);
    }
    assert_eq!(statuses[8], 200);
    assert_eq!(statuses[9], 400, "ten tables is this server's limit");
    assert_eq!(statuses.last(), Some(&429));
}

#[tokio::test]
async fn seats_move_and_bots_follow_the_rules() {
    let lobby = lobby();
    let (code, token, _) = lobby.create_room(" Alice ", 3, "standard", None).unwrap();
    assert!(lobby.create_room("x", 8, "standard", None).is_err());
    assert!(lobby.create_room("x", 1, "standard", None).is_err());
    assert!(lobby.create_room("x", 3, "house", None).is_err());
    let room = lobby.get_room(&code).unwrap();
    {
        let mut g = room.lock().await;
        assert_eq!(g.players[0].name, "Alice");
        assert!(g.configure_slot(1, "Bot:Purist").is_err());
        g.set_rules("aunt_janet").unwrap();
        g.configure_slot(1, "Bot:Purist").unwrap();
        assert!(g.set_rules("standard").is_err(), "Purist would be stranded");
        assert!(g.start_game(None).is_err(), "an empty seat");
        g.take_slot(Role::Seat(0), 2).unwrap();
        assert_eq!(
            (g.creator, g.role_of(token.as_str())),
            (2, Some(Role::Seat(2)))
        );
        g.set_num_players(2).unwrap();
        assert_eq!(g.creator, 1, "the empty seat went, not the host's");
        assert!(g.configure_slot(1, "Empty").is_err());
    }
    // A joiner may replace a bot, and can step out to watch and back in.
    let (bob, seat) = lobby.join_room(&code, "Bob", None).await.unwrap();
    assert_eq!(seat, 0);
    assert!(lobby.join_room(&code, "Cy", None).await.is_err());
    let mut g = room.lock().await;
    g.become_spectator(0).unwrap();
    assert_eq!(g.role_of(bob.as_str()), Some(Role::Spectator(0)));
    assert_eq!(g.players[0].slot_type, PlayerSlotType::Empty);
    g.take_slot(Role::Spectator(0), 0).unwrap();
    assert_eq!(g.role_of(bob.as_str()), Some(Role::Seat(0)));
}

#[tokio::test]
async fn bots_make_way_for_the_names_of_people() {
    let lobby = lobby();
    let (code, _, _) = lobby.create_room("LEO", 5, "standard", None).unwrap();
    let room = lobby.get_room(&code).unwrap();
    let names = |g: &five_crowns_server::room::Room| -> Vec<String> {
        g.players.iter().map(|p| p.name.clone()).collect()
    };
    {
        let mut g = room.lock().await;
        for slot in 1..4 {
            g.configure_slot(slot, "Bot:Random").unwrap();
        }
        assert_eq!(names(&g), ["LEO", "Mia", "Zoe", "Max", ""]);
        g.configure_slot(1, "Empty").unwrap();
        g.configure_slot(2, "Bot:Greedy").unwrap();
        assert_eq!(names(&g), ["LEO", "", "Zoe", "Max", ""]);
    }
    lobby.join_room(&code, "zoe", None).await.unwrap();
    assert_eq!(names(&*room.lock().await), ["LEO", "zoe", "Mia", "Max", ""]);
    // Someone who was watching sits down.
    lobby.spectate_room(&code, "Max", None).await.unwrap();
    let mut g = room.lock().await;
    g.take_slot(Role::Spectator(0), 4).unwrap();
    assert_eq!(names(&g), ["LEO", "zoe", "Mia", "Eva", "Max"]);
}

#[tokio::test]
async fn hosts_pass_on_and_empty_tables_are_cleared() {
    let lobby = lobby();
    let (code, _, _) = lobby.create_room("Alice", 2, "standard", None).unwrap();
    lobby.join_room(&code, "Bob", None).await.unwrap();
    let room = lobby.get_room(&code).unwrap();
    {
        let mut g = room.lock().await;
        g.connect(Role::Seat(1));
        g.players[0].disconnected_at = Some(std::time::Instant::now() - Duration::from_secs(61));
    }
    lobby.housekeeping().await;
    {
        let mut g = room.lock().await;
        assert_eq!(g.creator, 1);
        assert_eq!(g.players[0].slot_type, PlayerSlotType::Empty);
        g.players[1].conn = None;
    }
    assert_eq!(lobby.sessions.len(), 1);
    lobby.cleanup_stale_rooms(Duration::ZERO, Duration::ZERO);
    assert!(lobby.rooms.is_empty() && lobby.sessions.is_empty());
}
