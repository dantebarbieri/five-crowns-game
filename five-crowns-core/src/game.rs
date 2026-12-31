//! The game engine: one state machine for play, simulation, replay and online
//! rooms.

use chacha20::ChaCha12Rng;
use rand::RngExt;
use rand::prelude::SliceRandom;
use serde::{Deserialize, Serialize};

use crate::card::Card;
use crate::error::{GameError, Result};
use crate::history::{DrawRecord, GameHistory, PlayerResult, RoundHistory, TurnRecord};
use crate::meld::Meld;
use crate::rules::{Rules, rules_by_id};
use crate::seed::GameSeed;
use crate::solver::deadwood_after_discard;
use crate::strategy::{DrawSource, Drawn, LaidHand, PublicTurn, Strategy, StrategyView};
use crate::what_if::{WhatIf, what_ifs};

/// Revision of the engine's observable behavior. Bump it whenever an old action
/// log would replay to a different state.
pub const ENGINE_REV: u32 = 1;

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(tag = "type", rename_all = "snake_case")]
pub enum PlayerAction {
    DrawFromDeck,
    DrawFromPile {
        pile: usize,
    },
    Discard {
        card: Card,
    },
    /// Lay the whole hand down in melds, then discard.
    GoOut {
        discard: Card,
        melds: Vec<Vec<Card>>,
    },
    /// The last turn after someone went out: lay down what melds, discard, and
    /// score the rest.
    LayDown {
        discard: Card,
        melds: Vec<Vec<Card>>,
    },
    ContinueToNextRound,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum Phase {
    Draw,
    Discard,
    RoundOver,
    GameOver,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
struct Round {
    index: usize,
    wild_rank: u8,
    dealer: usize,
    /// Next card to draw is last.
    deck: Vec<Card>,
    hands: Vec<Vec<Card>>,
    piles: Vec<Vec<Card>>,
    /// Copies each player must hold, from what everyone has seen. A lower bound:
    /// the hidden cards may hold more of the same face.
    known: Vec<Vec<Card>>,
    laid: Vec<LaidHand>,
    drawn: Option<Drawn>,
    drawn_record: Option<DrawRecord>,
    public_turns: Vec<PublicTurn>,
    /// Turns left before scoring, once someone goes out or the lap limit hits.
    turns_left: Option<usize>,
    history: RoundHistory,
}

/// Complete state, including hidden cards: for integrity checks and finished
/// replays only.
#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
pub struct GameSnapshot {
    pub engine_rev: u32,
    pub rules: String,
    pub seed: GameSeed,
    pub action_count: u64,
    pub phase: Phase,
    pub current_player: usize,
    pub round: usize,
    pub dealer: usize,
    pub wild_rank: u8,
    pub deck: Vec<Card>,
    pub hands: Vec<Vec<Card>>,
    pub piles: Vec<Vec<Card>>,
    pub drawn: Option<Drawn>,
    pub turns_left: Option<usize>,
    pub totals: Vec<u32>,
}

/// The game as one player (or a spectator) may see it.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct GameView {
    pub rules: String,
    pub viewer: Option<usize>,
    pub player_names: Vec<String>,
    pub phase: Phase,
    pub current_player: usize,
    pub round: usize,
    pub num_rounds: usize,
    pub wild_rank: u8,
    pub dealer: usize,
    /// The viewer's own hand, including a card just drawn.
    pub hand: Option<Vec<Card>>,
    pub hand_sizes: Vec<usize>,
    pub deck_remaining: usize,
    /// Full discard piles, top card last.
    pub piles: Vec<Vec<Card>>,
    /// Which player's discards go to each pile. `None` for the shared pile.
    pub pile_owners: Vec<Option<usize>>,
    /// Nonempty piles the current player may draw from; empty outside `Draw`.
    pub drawable_piles: Vec<usize>,
    pub can_draw_from_deck: bool,
    pub drawn: Option<DrawnView>,
    /// Only told to the player concerned.
    pub can_go_out: Option<bool>,
    pub known_cards: Vec<Vec<Card>>,
    pub laid: Vec<LaidHand>,
    pub turns: Vec<PublicTurn>,
    pub went_out: Option<usize>,
    pub final_turn: bool,
    pub totals: Vec<u32>,
    /// Points per finished round, per player.
    pub round_points: Vec<Vec<u32>>,
    /// Who went out in each finished round. `None` if the lap limit closed it.
    pub round_went_out: Vec<Option<usize>>,
    /// Everyone's hands from the round just scored.
    pub results: Option<Vec<PlayerResult>>,
    /// For everyone who drew from a discard pile last, once the round is over.
    #[serde(default, skip_serializing_if = "Vec::is_empty")]
    pub what_ifs: Vec<WhatIf>,
    pub closed_by_lap_limit: bool,
    pub winners: Vec<usize>,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct DrawnView {
    pub source: DrawSource,
    /// Hidden from everyone else when it came from the deck.
    pub card: Option<Card>,
}

pub struct Game {
    rules: Box<dyn Rules>,
    /// Shuffles only. Bot decisions use [`GameSeed::decision`].
    rng: ChaCha12Rng,
    seed: GameSeed,
    player_names: Vec<String>,
    action_count: u64,
    phase: Phase,
    current: usize,
    totals: Vec<u32>,
    round: Round,
    finished: Vec<RoundHistory>,
}

impl Game {
    pub fn new(
        rules: Box<dyn Rules>,
        player_names: Vec<String>,
        seed: impl Into<GameSeed>,
    ) -> Result<Self> {
        let players = player_names.len();
        if !(rules.min_players()..=rules.max_players()).contains(&players) {
            return Err(GameError::PlayerCount {
                got: players,
                min: rules.min_players(),
                max: rules.max_players(),
            });
        }
        let seed = seed.into();
        let mut rng = seed.shuffler();
        let dealer = rng.random_range(0..players);
        let round = deal(rules.as_ref(), &mut rng, players, 0, dealer)?;
        Ok(Game {
            current: (dealer + 1) % players,
            totals: vec![0; players],
            phase: Phase::Draw,
            action_count: 0,
            finished: Vec::new(),
            rules,
            rng,
            seed,
            player_names,
            round,
        })
    }

    /// Rebuild a game from its action log. Strategies are never consulted.
    pub fn replay(
        rules: Box<dyn Rules>,
        player_names: Vec<String>,
        seed: impl Into<GameSeed>,
        actions: impl IntoIterator<Item = PlayerAction>,
    ) -> Result<Self> {
        let mut game = Self::new(rules, player_names, seed)?;
        for action in actions {
            game.apply(action)?;
        }
        Ok(game)
    }

    pub fn num_players(&self) -> usize {
        self.player_names.len()
    }

    pub fn rules(&self) -> &dyn Rules {
        self.rules.as_ref()
    }

    pub fn seed(&self) -> GameSeed {
        self.seed
    }

    pub fn action_count(&self) -> u64 {
        self.action_count
    }

    pub fn phase(&self) -> Phase {
        self.phase
    }

    pub fn is_over(&self) -> bool {
        self.phase == Phase::GameOver
    }

    pub fn totals(&self) -> &[u32] {
        &self.totals
    }

    /// Who must act, or `None` between rounds and after the game.
    pub fn current_player(&self) -> Option<usize> {
        matches!(self.phase, Phase::Draw | Phase::Discard).then_some(self.current)
    }

    /// Apply a move by the current player. An error leaves the game unchanged.
    pub fn apply(&mut self, action: PlayerAction) -> Result<()> {
        match (self.phase, action) {
            (Phase::GameOver, _) => return Err(GameError::GameOver),
            (Phase::RoundOver, PlayerAction::ContinueToNextRound) => self.next_round()?,
            (Phase::RoundOver, _) => return Err(GameError::WrongPhase("the round is over")),
            (_, PlayerAction::ContinueToNextRound) => {
                return Err(GameError::WrongPhase("the round is still going"));
            }
            (Phase::Draw, PlayerAction::DrawFromDeck) => self.draw_from_deck()?,
            (Phase::Draw, PlayerAction::DrawFromPile { pile }) => self.draw_from_pile(pile)?,
            (Phase::Draw, _) => return Err(GameError::WrongPhase("draw a card first")),
            (Phase::Discard, PlayerAction::Discard { card }) => {
                if self.round.turns_left.is_some() {
                    return Err(GameError::WrongPhase(
                        "this is your last turn, so lay down your melds as you discard",
                    ));
                }
                self.end_turn(card, None)?;
            }
            (Phase::Discard, PlayerAction::GoOut { discard, melds }) => {
                if self.round.turns_left.is_some() {
                    return Err(GameError::WrongPhase("the round is already ending"));
                }
                let laid = self.check_melds(discard, &melds)?;
                if !laid.1.is_empty() {
                    return Err(GameError::CannotGoOut);
                }
                self.end_turn(discard, Some(laid))?;
            }
            (Phase::Discard, PlayerAction::LayDown { discard, melds }) => {
                if self.round.turns_left.is_none() {
                    return Err(GameError::WrongPhase(
                        "keep your melds in your hand until you or someone else goes out",
                    ));
                }
                let laid = self.check_melds(discard, &melds)?;
                self.end_turn(discard, Some(laid))?;
            }
            (Phase::Discard, _) => return Err(GameError::WrongPhase("discard a card")),
        }
        self.action_count += 1;
        Ok(())
    }

    fn drawable_piles(&self) -> Vec<usize> {
        self.rules
            .drawable_piles(self.current, self.num_players())
            .into_iter()
            .filter(|&pile| !self.round.piles[pile].is_empty())
            .collect()
    }

    fn can_draw_from_deck(&self) -> bool {
        let kept = self.rules.cards_kept_on_pile();
        !self.round.deck.is_empty() || self.round.piles.iter().any(|p| p.len() > kept)
    }

    fn draw_from_deck(&mut self) -> Result<()> {
        if !self.can_draw_from_deck() {
            return Err(GameError::DeckEmpty);
        }
        let mut reshuffled = None;
        if self.round.deck.is_empty() {
            let kept = self.rules.cards_kept_on_pile();
            for pile in &mut self.round.piles {
                let buried = pile.len().saturating_sub(kept);
                self.round.deck.extend(pile.drain(..buried));
            }
            self.round.deck.shuffle(&mut self.rng);
            reshuffled = Some(self.round.deck.iter().rev().copied().collect());
        }
        let card = self.round.deck.pop().ok_or(GameError::DeckEmpty)?;
        self.take(
            card,
            DrawSource::Deck,
            DrawRecord::Deck { card, reshuffled },
        );
        Ok(())
    }

    fn draw_from_pile(&mut self, pile: usize) -> Result<()> {
        let allowed = self.rules.drawable_piles(self.current, self.num_players());
        if !allowed.contains(&pile) {
            return Err(GameError::PileNotDrawable(pile));
        }
        let card = self.round.piles[pile]
            .pop()
            .ok_or(GameError::PileEmpty(pile))?;
        self.round.known[self.current].push(card);
        self.take(
            card,
            DrawSource::Pile { pile },
            DrawRecord::Pile { pile, card },
        );
        Ok(())
    }

    fn take(&mut self, card: Card, source: DrawSource, record: DrawRecord) {
        self.round.hands[self.current].push(card);
        self.round.drawn = Some(Drawn { card, source });
        self.round.drawn_record = Some(record);
        self.phase = Phase::Discard;
    }

    /// Validate melds against the current hand less the discard. Returns the
    /// melds and the cards left over.
    fn check_melds(&self, discard: Card, melds: &[Vec<Card>]) -> Result<(Vec<Meld>, Vec<Card>)> {
        let mut rest = self.round.hands[self.current].clone();
        remove_card(&mut rest, discard)?;
        let mut laid = Vec::with_capacity(melds.len());
        for cards in melds {
            for &card in cards {
                remove_card(&mut rest, card)?;
            }
            laid.push(
                Meld::from_cards(cards, self.round.wild_rank)
                    .ok_or_else(|| GameError::InvalidMeld(format!("{cards:?}")))?,
            );
        }
        Ok((laid, rest))
    }

    fn end_turn(&mut self, discard: Card, laid: Option<(Vec<Meld>, Vec<Card>)>) -> Result<()> {
        let player = self.current;
        remove_card(&mut self.round.hands[player], discard)?;
        forget_card(&mut self.round.known[player], discard);
        let pile = self.rules.discard_target(player);
        self.round.piles[pile].push(discard);

        let drawn = self.round.drawn.take();
        let draw = self.round.drawn_record.take();
        let (Some(drawn), Some(draw)) = (drawn, draw) else {
            unreachable!("the discard phase always follows a draw");
        };
        self.round.public_turns.push(PublicTurn {
            player,
            source: drawn.source,
            drawn: matches!(drawn.source, DrawSource::Pile { .. }).then_some(drawn.card),
            discard,
            discard_pile: pile,
        });

        let went_out = laid.is_some() && self.round.turns_left.is_none();
        self.round.history.turns.push(TurnRecord {
            player,
            draw,
            discard,
            discard_pile: pile,
            melds: laid.as_ref().map(|(melds, _)| melds.clone()),
            went_out,
        });
        if let Some((melds, leftover)) = laid {
            let mut shown: Vec<Card> = melds.iter().flat_map(|m| m.cards.clone()).collect();
            // Never look at `leftover` here: nobody else can see it.
            let mut still_hidden = std::mem::take(&mut self.round.known[player]);
            for &card in &shown {
                forget_card(&mut still_hidden, card);
            }
            shown.append(&mut still_hidden);
            self.round.known[player] = shown;
            self.round.history.results[player] = PlayerResult {
                points: leftover
                    .iter()
                    .map(|&c| self.rules.card_points(c, self.round.index) as u32)
                    .sum(),
                melds: melds.clone(),
                leftover: leftover.clone(),
            };
            self.round.laid.push(LaidHand {
                player,
                melds,
                leftover_count: leftover.len(),
            });
        }

        let players = self.num_players();
        self.round.turns_left = match self.round.turns_left {
            Some(left) => Some(left - 1),
            None if went_out => {
                self.round.history.went_out = Some(player);
                Some(players - 1)
            }
            None if self.round.public_turns.len() >= self.rules.max_laps_per_round() * players => {
                self.round.history.closed_by_lap_limit = true;
                Some(players)
            }
            None => None,
        };
        if self.round.turns_left == Some(0) {
            self.end_round();
        } else {
            self.current = (player + 1) % players;
            self.phase = Phase::Draw;
        }
        Ok(())
    }

    fn end_round(&mut self) {
        for (total, result) in self.totals.iter_mut().zip(&self.round.history.results) {
            *total += result.points;
        }
        self.round.history.totals = self.totals.clone();
        self.finished.push(self.round.history.clone());
        self.phase = if self.finished.len() == self.rules.num_rounds() {
            Phase::GameOver
        } else {
            Phase::RoundOver
        };
    }

    fn next_round(&mut self) -> Result<()> {
        let players = self.num_players();
        let dealer = (self.round.dealer + 1) % players;
        self.round = deal(
            self.rules.as_ref(),
            &mut self.rng,
            players,
            self.round.index + 1,
            dealer,
        )?;
        self.current = (dealer + 1) % players;
        self.phase = Phase::Draw;
        Ok(())
    }

    /// Run a closure on what `player` may know when deciding.
    pub fn with_strategy_view<T>(
        &self,
        player: usize,
        f: impl FnOnce(&StrategyView<'_>) -> T,
    ) -> T {
        let players = self.num_players();
        let drawable = self.drawable_piles();
        let target = self.rules.discard_target(player);
        // The next discard stays on top until someone discards onto that pile.
        let mut reaches = Vec::with_capacity(players);
        for next in (1..players).map(|step| (player + step) % players) {
            if self.round.laid.iter().any(|l| l.player == next) {
                break;
            }
            if self.rules.drawable_piles(next, players).contains(&target) {
                reaches.push(next);
            }
            if self.rules.discard_target(next) == target {
                break;
            }
        }
        f(&StrategyView {
            player,
            num_players: players,
            dealer: self.round.dealer,
            round: self.round.index,
            num_rounds: self.rules.num_rounds(),
            wild_rank: self.round.wild_rank,
            hand: &self.round.hands[player],
            drawn: self.round.drawn.filter(|_| player == self.current),
            piles: &self.round.piles,
            drawable: &drawable,
            can_draw_from_deck: self.can_draw_from_deck(),
            deck_remaining: self.round.deck.len(),
            discard_reaches: &reaches,
            known_cards: &self.round.known,
            turns: &self.round.public_turns,
            totals: &self.totals,
            went_out: self.round.history.went_out,
            final_turn: self.round.turns_left.is_some(),
        })
    }

    /// The move a strategy makes now. Depends only on the seed, the number of
    /// actions so far and the seat, so a resumed game plays on identically.
    pub fn bot_action(&self, strategy: &dyn Strategy) -> Result<PlayerAction> {
        if !strategy.supports(self.rules.id()) {
            return Err(GameError::UnsupportedStrategy {
                strategy: strategy.name().to_string(),
                rules: self.rules.name().to_string(),
            });
        }
        let Some(player) = self.current_player() else {
            return match self.phase {
                Phase::RoundOver => Ok(PlayerAction::ContinueToNextRound),
                _ => Err(GameError::GameOver),
            };
        };
        let mut rng = self.seed.decision(self.action_count, player);
        self.with_strategy_view(player, |view| {
            if self.phase == Phase::Draw {
                return Ok(match strategy.choose_draw(view, &mut rng) {
                    DrawSource::Deck => PlayerAction::DrawFromDeck,
                    DrawSource::Pile { pile } => PlayerAction::DrawFromPile { pile },
                });
            }
            let discard = strategy.choose_discard(view, &mut rng);
            let mut kept = view.hand.to_vec();
            remove_card(&mut kept, discard)?;
            let layout = strategy.arrange(&kept, view);
            let melds = || layout.melds.iter().map(|m| m.cards.clone()).collect();
            Ok(if view.final_turn {
                PlayerAction::LayDown {
                    discard,
                    melds: melds(),
                }
            } else if layout.leftover.is_empty() {
                PlayerAction::GoOut {
                    discard,
                    melds: melds(),
                }
            } else {
                PlayerAction::Discard { card: discard }
            })
        })
    }

    /// Play one strategy per seat until the game is over.
    pub fn play_out(&mut self, strategies: &[Box<dyn Strategy>]) -> Result<()> {
        while !self.is_over() {
            let seat = self.current_player().unwrap_or(0);
            let action = self.bot_action(strategies[seat].as_ref())?;
            self.apply(action)?;
        }
        Ok(())
    }

    /// What `viewer` may see, or a spectator's view for `None`.
    pub fn view(&self, viewer: Option<usize>) -> GameView {
        let round = &self.round;
        let players = self.num_players();
        let scored = matches!(self.phase, Phase::RoundOver | Phase::GameOver);
        let drawing = self.phase == Phase::Draw;
        let shared = self.rules.num_discard_piles(players) == 1;
        GameView {
            rules: self.rules.id().to_string(),
            viewer,
            player_names: self.player_names.clone(),
            phase: self.phase,
            current_player: self.current,
            round: round.index,
            num_rounds: self.rules.num_rounds(),
            wild_rank: round.wild_rank,
            dealer: round.dealer,
            hand: viewer.and_then(|v| round.hands.get(v).cloned()),
            hand_sizes: round.hands.iter().map(Vec::len).collect(),
            deck_remaining: round.deck.len(),
            piles: round.piles.clone(),
            pile_owners: (0..round.piles.len())
                .map(|pile| (!shared).then_some(pile))
                .collect(),
            drawable_piles: if drawing {
                self.drawable_piles()
            } else {
                Vec::new()
            },
            can_draw_from_deck: drawing && self.can_draw_from_deck(),
            drawn: round.drawn.map(|drawn| DrawnView {
                source: drawn.source,
                card: (viewer == Some(self.current) || drawn.source != DrawSource::Deck)
                    .then_some(drawn.card),
            }),
            can_go_out: (self.phase == Phase::Discard
                && viewer == Some(self.current)
                && round.turns_left.is_none())
            .then(|| deadwood_after_discard(&round.hands[self.current], round.wild_rank) == 0),
            known_cards: round.known.clone(),
            laid: round.laid.clone(),
            turns: round.public_turns.clone(),
            went_out: round.history.went_out,
            final_turn: round.turns_left.is_some(),
            totals: self.totals.clone(),
            round_points: self
                .finished
                .iter()
                .map(|r| r.results.iter().map(|p| p.points).collect())
                .collect(),
            round_went_out: self.finished.iter().map(|r| r.went_out).collect(),
            results: scored.then(|| round.history.results.clone()),
            what_ifs: if scored {
                what_ifs(&round.history, self.rules.as_ref())
            } else {
                Vec::new()
            },
            closed_by_lap_limit: round.history.closed_by_lap_limit,
            winners: self.winners(),
        }
    }

    /// Reshuffle everything `viewer` cannot see: the deck and the cards others
    /// are not known to hold.
    #[cfg(any(test, feature = "test-support"))]
    pub fn scramble_hidden(&mut self, viewer: Option<usize>, seed: u64) {
        use rand::SeedableRng;
        let round = &mut self.round;
        let hidden_draw = round
            .drawn
            .filter(|d| d.source == DrawSource::Deck && viewer != Some(self.current));
        let mut pool = std::mem::take(&mut round.deck);
        let deck_len = pool.len();
        let mut fixed = Vec::new();
        for (player, hand) in round.hands.iter_mut().enumerate() {
            if viewer == Some(player) {
                fixed.push((hand.clone(), 0));
                continue;
            }
            let mut hidden = std::mem::take(hand);
            for &card in &round.known[player] {
                remove_card(&mut hidden, card).expect("a known card is in the hand");
            }
            fixed.push((round.known[player].clone(), hidden.len()));
            pool.append(&mut hidden);
        }
        pool.shuffle(&mut ChaCha12Rng::seed_from_u64(seed));
        round.deck = pool.split_off(pool.len() - deck_len);
        for (hand, (mut known, hidden)) in round.hands.iter_mut().zip(fixed) {
            known.extend(pool.drain(..hidden));
            *hand = known;
        }
        if let Some(mut drawn) = hidden_draw {
            drawn.card = *round.hands[self.current].last().unwrap();
            round.drawn = Some(drawn);
        }
    }

    pub fn winners(&self) -> Vec<usize> {
        if self.is_over() {
            self.rules.winners(&self.totals)
        } else {
            Vec::new()
        }
    }

    pub fn snapshot(&self) -> GameSnapshot {
        GameSnapshot {
            engine_rev: ENGINE_REV,
            rules: self.rules.id().to_string(),
            seed: self.seed,
            action_count: self.action_count,
            phase: self.phase,
            current_player: self.current,
            round: self.round.index,
            dealer: self.round.dealer,
            wild_rank: self.round.wild_rank,
            deck: self.round.deck.clone(),
            hands: self.round.hands.clone(),
            piles: self.round.piles.clone(),
            drawn: self.round.drawn,
            turns_left: self.round.turns_left,
            totals: self.totals.clone(),
        }
    }

    /// Everything played so far. Finished rounds only, until the game ends.
    pub fn history(&self) -> GameHistory {
        GameHistory {
            engine_rev: ENGINE_REV,
            rules: self.rules.id().to_string(),
            seed: self.seed,
            player_names: self.player_names.clone(),
            rounds: self.finished.clone(),
            totals: self.totals.clone(),
            winners: self.winners(),
        }
    }
}

impl GameHistory {
    /// The action log this history describes, for replaying through [`Game`].
    pub fn actions(&self) -> Vec<PlayerAction> {
        let mut actions = Vec::new();
        for (i, round) in self.rounds.iter().enumerate() {
            if i > 0 {
                actions.push(PlayerAction::ContinueToNextRound);
            }
            for turn in &round.turns {
                actions.push(match turn.draw {
                    DrawRecord::Deck { .. } => PlayerAction::DrawFromDeck,
                    DrawRecord::Pile { pile, .. } => PlayerAction::DrawFromPile { pile },
                });
                let discard = turn.discard;
                actions.push(match &turn.melds {
                    None => PlayerAction::Discard { card: discard },
                    Some(melds) => {
                        let melds = melds.iter().map(|m| m.cards.clone()).collect();
                        if turn.went_out {
                            PlayerAction::GoOut { discard, melds }
                        } else {
                            PlayerAction::LayDown { discard, melds }
                        }
                    }
                });
            }
        }
        actions
    }

    /// Replay from the seed and check that every card and score comes out the
    /// same.
    pub fn verify(&self) -> Result<bool> {
        let game = Game::replay(
            rules_by_id(&self.rules)?,
            self.player_names.clone(),
            self.seed,
            self.actions(),
        )?;
        Ok(game.history() == *self)
    }
}

fn remove_card(hand: &mut Vec<Card>, card: Card) -> Result<()> {
    let at = hand
        .iter()
        .position(|&c| c == card)
        .ok_or_else(|| GameError::CardNotInHand(card.to_string()))?;
    hand.remove(at);
    Ok(())
}

/// Everyone saw a copy of `card` leave a hand. If it was not the copy they knew
/// about they cannot tell, so one copy fewer is known.
fn forget_card(known: &mut Vec<Card>, card: Card) {
    if let Some(at) = known.iter().position(|&c| c == card) {
        known.remove(at);
    }
}

fn deal(
    rules: &dyn Rules,
    rng: &mut ChaCha12Rng,
    players: usize,
    index: usize,
    dealer: usize,
) -> Result<Round> {
    let mut deck = rules.build_deck();
    deck.shuffle(rng);
    let order: Vec<Card> = deck.iter().rev().copied().collect();

    // One card at a time, clockwise from the dealer's left.
    let mut hands = vec![Vec::with_capacity(rules.hand_size(index) + 1); players];
    for _ in 0..rules.hand_size(index) {
        for seat in 1..=players {
            let card = deck.pop().ok_or(GameError::DeckEmpty)?;
            hands[(dealer + seat) % players].push(card);
        }
    }
    let mut piles = vec![Vec::new(); rules.num_discard_piles(players)];
    let mut opening_discard = None;
    if let Some(pile) = rules.opening_pile() {
        let card = deck.pop().ok_or(GameError::DeckEmpty)?;
        piles[pile].push(card);
        opening_discard = Some(card);
    }
    let wild_rank = rules.wild_rank(index);
    Ok(Round {
        index,
        wild_rank,
        dealer,
        deck,
        piles,
        known: vec![Vec::new(); players],
        laid: Vec::new(),
        drawn: None,
        drawn_record: None,
        public_turns: Vec::new(),
        turns_left: None,
        history: RoundHistory {
            round: index,
            wild_rank,
            dealer,
            deck: order,
            dealt_hands: hands.clone(),
            opening_discard,
            turns: Vec::new(),
            went_out: None,
            closed_by_lap_limit: false,
            results: vec![
                PlayerResult {
                    melds: Vec::new(),
                    leftover: Vec::new(),
                    points: 0,
                };
                players
            ],
            totals: Vec::new(),
        },
        hands,
    })
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::card::parse_cards;
    use crate::rules::RULES_IDS;
    use crate::strategies::strategies_for;

    #[test]
    fn views_do_not_depend_on_hidden_cards() {
        for rules in RULES_IDS {
            let bots: Vec<_> = strategies_for(rules).into_iter().skip(3).take(4).collect();
            let names: Vec<String> = bots.iter().map(|b| b.name().to_string()).collect();
            let mut game = Game::new(rules_by_id(rules).unwrap(), names.clone(), 13).unwrap();
            let mut log = Vec::new();
            let mut checked = 0;
            while !game.is_over() {
                let seat = game.current_player().unwrap_or(0);
                if game.current_player().is_some() && log.len() % 7 == 0 {
                    for viewer in [None, Some(0), Some(1), Some(2), Some(3)] {
                        let mut twin = Game::replay(
                            rules_by_id(rules).unwrap(),
                            names.clone(),
                            13,
                            log.clone(),
                        )
                        .unwrap();
                        twin.scramble_hidden(viewer, log.len() as u64);
                        assert_ne!(twin.snapshot(), game.snapshot());
                        assert_eq!(twin.view(viewer), game.view(viewer));
                        if let Some(player) = viewer
                            && player == game.current
                        {
                            let text = |g: &Game| {
                                g.with_strategy_view(player, |v| serde_json::to_string(v).unwrap())
                            };
                            assert_eq!(text(&twin), text(&game));
                            assert_eq!(
                                twin.bot_action(bots[player].as_ref()),
                                game.bot_action(bots[player].as_ref())
                            );
                        }
                        checked += 1;
                    }
                }
                let action = game.bot_action(bots[seat].as_ref()).unwrap();
                log.push(action.clone());
                game.apply(action).unwrap();
            }
            assert!(checked > 100);
        }
    }

    /// Known cards after the first player acts, holding `hand` of which `known`
    /// came from a pile.
    fn known_after(hand: &str, known: &str, last_turn: bool, action: PlayerAction) -> Vec<Card> {
        let names = vec!["a".to_string(), "b".to_string()];
        let mut game = Game::new(rules_by_id("standard").unwrap(), names, 1).unwrap();
        let player = game.current;
        game.apply(PlayerAction::DrawFromDeck).unwrap();
        game.round.hands[player] = parse_cards(hand).unwrap();
        game.round.known[player] = parse_cards(known).unwrap();
        game.round.turns_left = last_turn.then_some(2);
        game.apply(action).unwrap();
        let mut known = game.view(None).known_cards[player].clone();
        known.sort();
        known
    }

    fn sorted(text: &str) -> Vec<Card> {
        let mut cards = parse_cards(text).unwrap();
        cards.sort();
        cards
    }

    #[test]
    fn laying_down_one_copy_of_a_known_card_counts_it_once() {
        let lay = |melds: &[&str]| PlayerAction::LayDown {
            discard: "KC".parse().unwrap(),
            melds: melds.iter().map(|m| parse_cards(m).unwrap()).collect(),
        };
        let after =
            |known: &str, melds: &[&str]| known_after("7H 7H 7S 7D KS KC", known, true, lay(melds));
        let meld = "7H 7S 7D";
        // Two were taken from a pile, so the other must still be there.
        assert_eq!(after("7H 7H", &[meld]), sorted("7H 7S 7D 7H"));
        // One was dealt unseen. The one laid down may be the one taken.
        assert_eq!(after("7H", &[meld]), sorted(meld));
        assert_eq!(after("", &[meld]), sorted(meld));
        // Cards that stay behind are still known.
        assert_eq!(after("7H KS", &[meld]), sorted("7H 7S 7D KS"));
        assert_eq!(after("7H 7H", &["7H 7H 7S"]), sorted("7H 7H 7S"));
        assert_eq!(after("7H 7H KS", &[]), sorted("7H 7H KS"));
    }

    #[test]
    fn discarding_one_copy_of_a_known_card_forgets_one() {
        let after = |known: &str| {
            let card = "7H".parse().unwrap();
            known_after("7H 7H 9S KC", known, false, PlayerAction::Discard { card })
        };
        assert_eq!(after("7H 7H"), sorted("7H"));
        assert_eq!(after("7H"), []);
        assert_eq!(after("9S"), sorted("9S"));
    }

    #[test]
    fn discards_reach_the_right_players() {
        let reach = |rules: &str, player: usize| {
            let names = (0..4).map(|p| p.to_string()).collect();
            let game = Game::new(rules_by_id(rules).unwrap(), names, 1).unwrap();
            game.with_strategy_view(player, |v| v.discard_reaches.to_vec())
        };
        // A shared pile is covered by the next discard; an own pile is not.
        assert_eq!(reach("standard", 1), vec![2]);
        assert_eq!(reach("aunt_janet", 1), vec![2, 3, 0]);
    }
}
