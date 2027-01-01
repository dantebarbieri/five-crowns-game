//! What travels between server and browser.
//!
//! No message ever describes a move. A deck draw is announced only through the
//! receiver's own [`GameView`], which already leaves out what they may not know.

use five_crowns_core::card::Card;
use five_crowns_core::game::{GameView, PlayerAction};
use serde::{Deserialize, Serialize};

/// Client → server. Unknown fields are refused so protocol drift shows early.
#[derive(Deserialize)]
#[serde(tag = "type", deny_unknown_fields)]
pub enum ClientMessage {
    /// Must be the first frame. `token` is an accounts token, needed when the
    /// seat belongs to an account.
    Hello {
        session: String,
        #[serde(default)]
        token: Option<String>,
    },
    Ping,
    /// `player_type` is `"Empty"` or `"Bot:<strategy>"`.
    ConfigureSlot {
        slot: usize,
        player_type: String,
    },
    SetNumPlayers {
        num_players: usize,
    },
    SetRules {
        rules: String,
    },
    SetHints {
        on: bool,
    },
    SetTurnTimer {
        secs: Option<u64>,
    },
    KickPlayer {
        slot: usize,
    },
    PromoteHost {
        slot: usize,
    },
    StartGame,
    ReturnToLobby,
    /// Sit in an empty or bot seat. Lobby only.
    TakeSlot {
        slot: usize,
    },
    BecomeSpectator,
    /// `seq` is the `seq` of the game state the player saw when they decided.
    /// A move for any other state is refused, so a duplicate does nothing.
    Action {
        seq: u64,
        action: PlayerAction,
    },
    /// Done reading the scores of `round`.
    Ready {
        round: usize,
    },
    /// Remember how the player has sorted and grouped their hand.
    Arrange {
        round: usize,
        arrangement: Arrangement,
    },
}

/// A player's private layout of their hand.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct Arrangement {
    pub groups: Vec<Vec<Card>>,
    pub loose: Vec<Card>,
}

/// Server → client.
#[derive(Debug, Clone, Serialize)]
#[serde(tag = "type")]
pub enum ServerMessage {
    RoomState {
        /// The receiver's seat; `None` for a spectator.
        you: Option<usize>,
        state: RoomLobbyState,
    },
    GameState {
        state: Box<GameView>,
        /// Actions so far. Sent back with the next action.
        seq: u64,
        /// Until the current step (or the pause between rounds) is cut short.
        #[serde(skip_serializing_if = "Option::is_none")]
        deadline_ms: Option<u64>,
        /// Seats ready for the next round.
        ready: Vec<usize>,
        /// The receiver's own arrangement, sent once per connection.
        #[serde(skip_serializing_if = "Option::is_none")]
        arrangement: Option<Arrangement>,
    },
    /// The receiver is out of the room; the socket closes next.
    Kicked {
        reason: String,
    },
    Error {
        code: String,
        message: String,
    },
    /// The server is quiesced for a deploy and saved nothing. Resend after
    /// `retry_after_ms`.
    Paused {
        retry_after_ms: u64,
    },
    Pong,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
#[serde(tag = "kind")]
pub enum PlayerSlotType {
    Human,
    Bot { strategy: String },
    Empty,
}

#[derive(Debug, Clone, Serialize)]
pub struct LobbyPlayer {
    pub slot: usize,
    pub name: String,
    pub player_type: PlayerSlotType,
    pub connected: bool,
    /// A bot is playing this absent person's turns until they return.
    pub away: bool,
    /// The bot that plays while they are away.
    #[serde(skip_serializing_if = "Option::is_none")]
    pub stand_in: Option<&'static str>,
    /// Lost the seat to a bot after leaving a rated game.
    pub forfeited: bool,
}

#[derive(Debug, Clone, Serialize)]
pub struct LobbySpectator {
    pub name: String,
    pub connected: bool,
}

#[derive(Debug, Clone, Serialize)]
pub struct RoomLobbyState {
    pub room_code: String,
    pub phase: String,
    pub players: Vec<LobbyPlayer>,
    pub spectators: Vec<LobbySpectator>,
    pub num_players: usize,
    pub rules: String,
    pub creator: usize,
    pub hints: bool,
    /// Rated games play without hints.
    pub hints_locked: bool,
    pub turn_timer_secs: Option<u64>,
    /// Key of the last finished game, for `GET /api/replays/{ref}`. Left out for
    /// someone who may not see it.
    #[serde(skip_serializing_if = "Option::is_none")]
    pub last_replay_ref: Option<String>,
    /// Only the seated receiver's own decisions, after the game ends.
    #[serde(skip_serializing_if = "Option::is_none")]
    pub review: Option<Box<five_crowns_core::review::Review>>,
    /// How the current or last game reports to accounts.
    #[serde(skip_serializing_if = "Option::is_none")]
    pub ledger: Option<crate::store::LedgerMode>,
    /// Matchmaking room: "waiting", "starting" or "playing".
    #[serde(skip_serializing_if = "Option::is_none")]
    pub queue: Option<String>,
    /// The party link that opened the room, for getting back into it.
    #[serde(skip_serializing_if = "Option::is_none")]
    pub party: Option<uuid::Uuid>,
}

#[derive(Deserialize)]
pub struct CreateRoomRequest {
    #[serde(default)]
    pub player_name: String,
    pub num_players: usize,
    pub rules: String,
}

/// Name for joining or watching.
#[derive(Deserialize)]
pub struct JoinRoomRequest {
    #[serde(default)]
    pub player_name: String,
}

/// Opening a party link.
#[derive(Deserialize)]
pub struct PartyRequest {
    #[serde(default)]
    pub player_name: String,
    /// The place this browser already holds at the party's table, if any.
    #[serde(default)]
    pub session_token: Option<String>,
}

#[derive(Serialize)]
pub struct PartyResponse {
    #[serde(flatten)]
    pub seat: SeatResponse,
    /// The caller opened the table and hosts it.
    pub created: bool,
}

#[derive(Serialize)]
pub struct SeatResponse {
    pub room_code: String,
    pub session_token: String,
    /// `None` for a spectator.
    #[serde(skip_serializing_if = "Option::is_none")]
    pub player_index: Option<usize>,
}

#[derive(Debug, Serialize)]
pub struct RoomInfoResponse {
    pub room_code: String,
    pub num_players: usize,
    pub rules: String,
    pub players_joined: usize,
    /// Joining would find a seat.
    pub joinable: bool,
    pub phase: String,
}

#[derive(Debug, Serialize)]
pub struct MetaResponse {
    pub engine_rev: u32,
    pub rules: Vec<RulesMeta>,
    /// Present only when accounts are enabled.
    #[serde(skip_serializing_if = "Option::is_none")]
    pub accounts: Option<AccountsMeta>,
}

#[derive(Debug, Serialize)]
pub struct RulesMeta {
    pub id: String,
    pub name: String,
    pub strategies: Vec<String>,
}

#[derive(Debug, Serialize)]
pub struct AccountsMeta {
    /// Who issues the tokens. Browsers find accounts at `/accounts` on their own host.
    pub public_url: String,
    pub rules_version: String,
    pub pools: Vec<PoolMeta>,
}

/// The queues of one rule set. `rules` is also the matchmaking variant.
#[derive(Debug, Serialize)]
pub struct PoolMeta {
    pub rules: String,
    pub rated: String,
    pub casual: String,
}

/// A room where the signed-in account holds a seat (`GET /api/me/rooms`).
#[derive(Serialize)]
pub struct MyRoom {
    pub room_code: String,
    pub phase: String,
    pub rules: String,
    pub player_index: usize,
    pub session_token: String,
}
