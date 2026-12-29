//! Guards the committed bot ratings. If this fails after a change to the engine,
//! a bot or the server's version, rerun `five-crowns-calibrate` as described in
//! docs/calibration.md and commit the new files.

use five_crowns_core::game::ENGINE_REV;
use five_crowns_core::strategies::strategies_for;
use five_crowns_server::store::engine_build;
use game_ratings::calibrate::{CalibrationFile, import_json};
use serde_json::Value;

const FILES: [(&str, &str, &str); 2] = [
    (
        "standard",
        "fivecrowns:ffa",
        include_str!("../../calibration/standard.json"),
    ),
    (
        "aunt_janet",
        "fivecrowns:janet-ffa",
        include_str!("../../calibration/aunt_janet.json"),
    ),
];
const BOTS: &str = include_str!("../../bots.json");

fn import(text: &str) -> CalibrationFile {
    import_json(text, &engine_build(), &ENGINE_REV.to_string())
        .expect("a calibration file is stale or fails an import check")
}

#[test]
fn committed_calibrations_can_be_imported_for_this_build() {
    for (rules, pool, text) in FILES {
        let file = import(text);
        assert_eq!(file.pool, pool);
        assert_eq!(file.spec.parameters[file.spec.anchor].id, "Greedy");
        let mut measured: Vec<_> = file.win_rates.iter().map(|w| &w.parameter_id).collect();
        let mut offered: Vec<_> = strategies_for(rules).iter().map(|s| s.name()).collect();
        measured.sort();
        offered.sort();
        assert_eq!(measured, offered);
    }
}

#[test]
fn a_calibration_for_another_build_or_rules_version_is_refused() {
    let text = FILES[0].2;
    assert!(import_json(text, "five-crowns-server/9.9.9", &ENGINE_REV.to_string()).is_err());
    assert!(import_json(text, &engine_build(), &(ENGINE_REV + 1).to_string()).is_err());
}

#[test]
fn bot_manifest_ratings_match_the_calibrations() {
    let manifest: Value = serde_json::from_str(BOTS).unwrap();
    let mut rated = 0;
    for (_, pool, text) in FILES {
        let file = import(text);
        for e in &file.fit.estimates {
            let bots = manifest["bots"].as_array().unwrap();
            let bot = bots.iter().find(|b| b["strategy"] == e.id.as_str());
            let r = &bot.expect("every rated bot is in bots.json")["ratings"][pool];
            assert!(
                (r["mu"].as_f64().unwrap() - e.latent).abs() < 1e-3,
                "{}",
                e.id
            );
            assert!((r["sigma"].as_f64().unwrap() - e.fixed_uncertainty).abs() < 1e-3);
            let display = (1500.0 + 40.0 * (e.latent - 25.0)).round();
            assert_eq!(r["display"].as_f64().unwrap(), display);
            rated += 1;
        }
    }
    let ratings = |b: &Value| b["ratings"].as_object().map_or(0, |r| r.len());
    let listed: usize = manifest["bots"]
        .as_array()
        .unwrap()
        .iter()
        .map(ratings)
        .sum();
    assert_eq!(
        listed, rated,
        "bots.json rates a bot that was not calibrated"
    );
}
