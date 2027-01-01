//! Fixed mixed tables, rotating the measured bot through all seats.
use five_crowns_core::{
    game::Game,
    rules::{RULES_IDS, rules_by_id},
    save::SavedGame,
    strategies::strategies_for,
};

fn main() {
    let bots: serde_json::Value = serde_json::from_str(include_str!("../../bots.json")).unwrap();
    for (rules, pool) in RULES_IDS
        .into_iter()
        .zip(["fivecrowns:ffa", "fivecrowns:janet-ffa"])
    {
        let mut train = Vec::new();
        let mut test = Vec::new();
        let players = strategies_for(rules);
        for bot in &players {
            let Some(rating) = bots["bots"]
                .as_array()
                .unwrap()
                .iter()
                .find(|b| b["strategy"] == bot.name())
                .unwrap()["ratings"][pool]["display"]
                .as_i64()
            else {
                continue;
            };
            for i in 0..120 {
                let n = 2 + i % 6;
                let seat = (i / 6) % n;
                let mut table: Vec<_> = (0..n)
                    .map(|p| (p * 3 + i / 6 + 1) % (players.len() - 1) + 1)
                    .collect();
                table[seat] = players.iter().position(|b| b.name() == bot.name()).unwrap();
                let mut game = Game::new(
                    rules_by_id(rules).unwrap(),
                    table.iter().map(|&p| players[p].name().into()).collect(),
                    i as u64 + 7000,
                )
                .unwrap();
                while !game.is_over() {
                    let p = game.current_player().unwrap_or(0);
                    game.apply(game.bot_action(players[table[p]].as_ref()).unwrap())
                        .unwrap();
                }
                let review = SavedGame::from_simulation(&game.history())
                    .review(seat)
                    .unwrap();
                if review.moves.len() >= 32
                    && review.loss() <= if rules == "standard" { 2.5 } else { 3.5 }
                {
                    let sample = (review.loss().ln_1p(), rating as f64);
                    if i < 90 {
                        train.push(sample)
                    } else {
                        test.push(sample)
                    }
                }
            }
        }
        let n = train.len() as f64;
        let x = train.iter().map(|p| p.0).sum::<f64>() / n;
        let y = train.iter().map(|p| p.1).sum::<f64>() / n;
        let slope = train.iter().map(|p| (p.0 - x) * (p.1 - y)).sum::<f64>()
            / train.iter().map(|p| (p.0 - x).powi(2)).sum::<f64>();
        let intercept = (y - slope * x).round();
        let mut errors: Vec<_> = test
            .iter()
            .map(|(x, y)| (intercept + slope.round() * x - y).abs())
            .collect();
        errors.sort_by(f64::total_cmp);
        println!(
            "{rules}: {} train, {} test, intercept {intercept}, slope {}, MAE {:.1}, p90 {:.1}",
            train.len(),
            test.len(),
            slope.round(),
            errors.iter().sum::<f64>() / errors.len() as f64,
            errors[(9 * errors.len()).div_ceil(10) - 1]
        );
    }
}
