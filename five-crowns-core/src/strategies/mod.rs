pub mod actuary;
pub mod collectors;
pub mod common;
pub mod greedy;
pub mod purist;
pub mod simple;
pub mod sprinter;
pub mod warden;

pub use actuary::Actuary;
pub use collectors::{Booker, Runner};
pub use greedy::Greedy;
pub use purist::Purist;
pub use simple::{Dumper, Hoarder, Random};
pub use sprinter::Sprinter;
pub use warden::Warden;

use crate::error::{GameError, Result};
use crate::strategy::Strategy;

/// Every strategy, roughly from weakest to strongest.
pub fn all_strategies() -> Vec<Box<dyn Strategy>> {
    vec![
        Box::new(Random),
        Box::new(Dumper),
        Box::new(Hoarder),
        Box::new(Booker),
        Box::new(Runner),
        Box::new(Greedy),
        Box::new(Warden),
        Box::new(Sprinter),
        Box::new(Purist::default()),
        Box::new(Actuary::default()),
    ]
}

/// The strategies that may be offered under a rule set. Bot pickers, the
/// simulator and calibration all start from this list.
pub fn strategies_for(rules_id: &str) -> Vec<Box<dyn Strategy>> {
    all_strategies()
        .into_iter()
        .filter(|s| s.supports(rules_id))
        .collect()
}

pub fn strategy_by_name(name: &str) -> Result<Box<dyn Strategy>> {
    all_strategies()
        .into_iter()
        .find(|s| s.name() == name)
        .ok_or_else(|| GameError::UnknownStrategy(name.to_string()))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn names_are_unique_and_descriptions_complete() {
        let mut names: Vec<&str> = Vec::new();
        for strategy in all_strategies() {
            assert!(!names.contains(&strategy.name()));
            names.push(strategy.name());
            let text = strategy.describe();
            assert_eq!(text.name, strategy.name());
            assert!(!text.summary.is_empty() && !text.drawing.is_empty());
            assert!(!text.discarding.is_empty());
            assert!(!text.strengths.is_empty() && !text.weaknesses.is_empty());
            assert_eq!(
                strategy_by_name(strategy.name()).unwrap().name(),
                strategy.name()
            );
        }
    }

    #[test]
    fn purist_is_only_offered_for_aunt_janet() {
        let offered = |rules: &str| {
            strategies_for(rules)
                .iter()
                .any(|s| s.name() == Purist::NAME)
        };
        assert!(!offered("standard"));
        assert!(offered("aunt_janet"));
    }
}
