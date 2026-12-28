use std::fmt;

#[derive(Debug, Clone, PartialEq, Eq)]
pub enum GameError {
    PlayerCount { got: usize, min: usize, max: usize },
    NameCount { players: usize, names: usize },
    WrongPhase(&'static str),
    PileNotDrawable(usize),
    PileEmpty(usize),
    DeckEmpty,
    CardNotInHand(String),
    InvalidMeld(String),
    CannotGoOut,
    GameOver,
    InvalidSave(String),
    UnknownRules(String),
    UnknownStrategy(String),
    UnsupportedStrategy { strategy: String, rules: String },
}

impl fmt::Display for GameError {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        match self {
            Self::PlayerCount { got, min, max } => {
                write!(f, "{got} players: this game needs {min} to {max}")
            }
            Self::NameCount { players, names } => {
                write!(f, "{names} names given for {players} players")
            }
            Self::WrongPhase(expected) => write!(f, "that move is not possible now: {expected}"),
            Self::PileNotDrawable(pile) => {
                write!(f, "you may not draw from discard pile {}", pile + 1)
            }
            Self::PileEmpty(pile) => write!(f, "discard pile {} is empty", pile + 1),
            Self::DeckEmpty => write!(f, "there are no cards left to draw"),
            Self::CardNotInHand(card) => write!(f, "{card} is not in your hand"),
            Self::InvalidMeld(cards) => write!(f, "{cards} is not a book or a run"),
            Self::CannotGoOut => write!(
                f,
                "to go out, every card except your discard must be in a book or run"
            ),
            Self::GameOver => write!(f, "the game is over"),
            Self::InvalidSave(why) => write!(f, "this save cannot be read: {why}"),
            Self::UnknownRules(id) => write!(f, "unknown rule set: {id}"),
            Self::UnknownStrategy(name) => write!(f, "unknown strategy: {name}"),
            Self::UnsupportedStrategy { strategy, rules } => {
                write!(f, "{strategy} does not play {rules}")
            }
        }
    }
}

impl std::error::Error for GameError {}

pub type Result<T> = std::result::Result<T, GameError>;
