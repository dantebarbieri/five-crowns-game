//! Which bots may sit where.

use five_crowns_core::rules::rules_by_id;
use five_crowns_core::strategies::{strategies_for, strategy_by_name};
use five_crowns_core::strategy::Strategy;

/// A strategy by name, refused if it does not play these rules.
pub fn for_rules(name: &str, rules: &str) -> Result<Box<dyn Strategy>, String> {
    let strategy = strategy_by_name(name).map_err(|e| e.to_string())?;
    if strategy.supports(rules) {
        return Ok(strategy);
    }
    let rules = rules_by_id(rules).map_err(|e| e.to_string())?;
    Err(format!("{name} does not play {}", rules.name()))
}

pub fn names(rules: &str) -> Vec<String> {
    strategies_for(rules)
        .iter()
        .map(|s| s.name().to_string())
        .collect()
}
