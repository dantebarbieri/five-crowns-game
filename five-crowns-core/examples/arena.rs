//! Bot tables for tuning and reports, on six threads.
//!
//! ```text
//! arena field <rules> <players> <games>          random lineups of every bot
//! arena duel <rules> <players> <games> <A> <B>   A in one seat, B in the rest
//! arena pair <rules> <players> <games> <A> <B>   the same, minus the same deals with B in A's seat
//! arena same <players> <games> <bot>             one bot everywhere, both rule sets
//! ```
//!
//! Seats are shuffled in every game. Intervals are 95%, from the normal
//! approximation over games.

use std::collections::BTreeMap;
use std::sync::atomic::{AtomicUsize, Ordering};

use chacha20::ChaCha12Rng;
use five_crowns_core::simulator::{GameStats, SeatStats, play_game};
use five_crowns_core::strategies::{Actuary, strategies_for, strategy_by_name};
use five_crowns_core::strategy::Strategy;
use rand::prelude::SliceRandom;
use rand::{RngExt, SeedableRng};

const THREADS: usize = 6;

/// A bot name, or `key=value,...` for a trial Actuary.
fn bot(name: &str) -> Box<dyn Strategy> {
    if !name.contains('=') {
        return strategy_by_name(name).unwrap_or_else(|e| panic!("{e}"));
    }
    let mut trial = Actuary::default();
    let w = &mut trial.weights;
    for setting in name.split(',') {
        let (key, value) = setting.split_once('=').unwrap();
        let x: f64 = value.parse().unwrap();
        match key {
            "now" => w.now = x,
            "finish" => w.finish = x,
            "caution" => w.caution = x,
            "margin" => w.margin = x,
            "width" => w.width = x as usize,
            _ => panic!("no such setting: {key}"),
        }
    }
    Box::new(trial)
}

type Lineup<'a> = dyn Fn(&mut ChaCha12Rng) -> Vec<String> + Sync + 'a;

fn play(
    rules: &str,
    games: usize,
    seed: u64,
    lineup: &Lineup<'_>,
) -> Vec<(Vec<String>, GameStats)> {
    play_seated(rules, games, seed, &|i| {
        lineup(&mut ChaCha12Rng::seed_from_u64(
            seed.wrapping_add(i as u64) ^ 0xa5a5,
        ))
    })
}

fn play_seated(
    rules: &str,
    games: usize,
    seed: u64,
    lineup: &(dyn Fn(usize) -> Vec<String> + Sync),
) -> Vec<(Vec<String>, GameStats)> {
    let next = AtomicUsize::new(0);
    let mut results: Vec<(usize, Vec<String>, GameStats)> = std::thread::scope(|scope| {
        let workers: Vec<_> = (0..THREADS)
            .map(|_| {
                scope.spawn(|| {
                    let mut out = Vec::new();
                    loop {
                        let i = next.fetch_add(1, Ordering::Relaxed);
                        if i >= games {
                            return out;
                        }
                        let seed = seed.wrapping_add(i as u64);
                        let names = lineup(i);
                        let bots: Vec<_> = names.iter().map(|n| bot(n)).collect();
                        let history = play_game(rules, &bots, seed).unwrap();
                        out.push((i, names, GameStats::from_history(&history)));
                    }
                })
            })
            .collect();
        workers
            .into_iter()
            .flat_map(|w| w.join().unwrap())
            .collect()
    });
    results.sort_by_key(|r| r.0);
    results.into_iter().map(|(_, n, s)| (n, s)).collect()
}

fn mean_ci(values: &[f64]) -> (f64, f64) {
    let n = values.len() as f64;
    let mean = values.iter().sum::<f64>() / n;
    let var = values.iter().map(|v| (v - mean).powi(2)).sum::<f64>() / (n - 1.0).max(1.0);
    (mean, 1.96 * (var / n).sqrt())
}

#[derive(Default)]
struct Row {
    wins: Vec<f64>,
    scores: Vec<f64>,
    total: SeatStats,
}

fn table(results: &[(Vec<String>, GameStats)]) {
    let mut rows: BTreeMap<&str, Row> = BTreeMap::new();
    for (names, game) in results {
        for (seat, name) in names.iter().enumerate() {
            let row = rows.entry(name).or_default();
            let s = &game.seats[seat];
            row.wins.push(100.0 * game.win_share(seat));
            row.scores.push(s.score as f64);
            row.total.turns += s.turns;
            row.total.deck_draws += s.deck_draws;
            row.total.previous_pile_draws += s.previous_pile_draws;
            row.total.other_pile_draws += s.other_pile_draws;
            row.total.own_pile_draws += s.own_pile_draws;
            row.total.went_out += s.went_out;
            row.total.reshuffles += s.reshuffles;
        }
    }
    let mut rows: Vec<_> = rows.into_iter().collect();
    rows.sort_by(|a, b| mean_ci(&a.1.scores).0.total_cmp(&mean_ci(&b.1.scores).0));
    println!(
        "{:<22} {:>6} {:>13} {:>15} {:>7} {:>6} {:>6} {:>6} {:>5} {:>10}",
        "bot",
        "games",
        "win %",
        "score",
        "out/gm",
        "deck%",
        "prev%",
        "other%",
        "own%",
        "reshuf/kgm"
    );
    for (name, row) in rows {
        let (win, win_ci) = mean_ci(&row.wins);
        let (score, score_ci) = mean_ci(&row.scores);
        let pct = |n: u32| 100.0 * n as f64 / row.total.turns as f64;
        let games = row.wins.len() as f64;
        println!(
            "{name:<22} {games:>6} {win:>6.1} ±{win_ci:>5.1} {score:>8.1} ±{score_ci:>5.1} {:>7.2} {:>6.1} {:>6.1} {:>6.1} {:>5.2} {:>10.1}",
            row.total.went_out as f64 / games,
            pct(row.total.deck_draws),
            pct(row.total.previous_pile_draws),
            pct(row.total.other_pile_draws),
            pct(row.total.own_pile_draws),
            1000.0 * row.total.reshuffles as f64 / games,
        );
    }
    let players = results[0].0.len() as f64;
    let turns: Vec<f64> = results
        .iter()
        .map(|(_, g)| g.round_turns.iter().sum::<u32>() as f64)
        .collect();
    let (mean, ci) = mean_ci(&turns);
    let longest = results
        .iter()
        .flat_map(|(_, g)| &g.round_turns)
        .max()
        .unwrap();
    let capped: u32 = results
        .iter()
        .map(|(_, g)| g.rounds_closed_by_lap_limit)
        .sum();
    let reshuffled = results
        .iter()
        .filter(|(_, g)| g.seats.iter().any(|s| s.reshuffles > 0))
        .count();
    println!(
        "turns/game {mean:.1} ±{ci:.1}, turns/round {:.2}, laps/round {:.2}, longest round {:.1} laps, \
         {capped} rounds hit the lap limit, {reshuffled}/{} games reshuffled",
        mean / 11.0,
        mean / 11.0 / players,
        *longest as f64 / players,
        results.len(),
    );
    let by_round: Vec<String> = (0..11)
        .map(|r| {
            let sum: u32 = results.iter().map(|(_, g)| g.round_turns[r]).sum();
            format!("{:.1}", sum as f64 / results.len() as f64 / players)
        })
        .collect();
    println!("laps by round (3s to kings): {}", by_round.join(" "));
    let out_by_round: Vec<String> = (0..11)
        .map(|r| {
            let laps: Vec<f64> = results
                .iter()
                .filter_map(|(_, g)| g.round_out_turns[r])
                .map(|t| t as f64 / players)
                .collect();
            format!("{:.2}", mean_ci(&laps).0)
        })
        .collect();
    println!("laps until someone goes out: {}", out_by_round.join(" "));
    let (mut all, mut others) = (Vec::new(), Vec::new());
    let mut points_by_round = [0.0; 11];
    for (_, game) in results {
        let sum: u32 = game.round_points.iter().flatten().sum();
        all.push(sum as f64 / 11.0 / players);
        others.push(sum as f64 / 11.0 / (players - 1.0));
        for (total, points) in points_by_round.iter_mut().zip(&game.round_points) {
            *total += points.iter().sum::<u32>() as f64 / players / results.len() as f64;
        }
    }
    let ((all, all_ci), (others, others_ci)) = (mean_ci(&all), mean_ci(&others));
    println!(
        "points per player per round: {all:.2} ±{all_ci:.2}, without whoever went out {others:.2} ±{others_ci:.2}"
    );
    let points: Vec<String> = points_by_round.iter().map(|p| format!("{p:.1}")).collect();
    println!("points per player by round: {}\n", points.join(" "));
}

fn main() {
    let args: Vec<String> = std::env::args().skip(1).collect();
    let args: Vec<&str> = args.iter().map(String::as_str).collect();
    match args[..] {
        ["field", rules, players, games] => {
            let (players, games) = (players.parse().unwrap(), games.parse().unwrap());
            let names: Vec<String> = strategies_for(rules)
                .iter()
                .map(|s| s.name().to_string())
                .collect();
            println!("field: {rules}, {players} players, {games} games");
            table(&play(rules, games, 1_000_000, &|rng| {
                let mut names = names.clone();
                names.shuffle(rng);
                names.truncate(players);
                names
            }));
        }
        ["duel", rules, players, games, a, b] => {
            let (players, games): (usize, usize) =
                (players.parse().unwrap(), games.parse().unwrap());
            println!(
                "duel: {rules}, one {a} against {} {b}, {games} games",
                players - 1
            );
            let results = play(rules, games, 2_000_000, &|rng| {
                let mut names = vec![b.to_string(); players];
                names[rng.random_range(0..players)] = a.to_string();
                names
            });
            table(&results);
            let gaps: Vec<f64> = results
                .iter()
                .map(|(names, game)| {
                    let seat = names.iter().position(|n| n == a).unwrap();
                    let own = game.seats[seat].score as f64;
                    let sum: f64 = game.seats.iter().map(|s| s.score as f64).sum();
                    own - (sum - own) / (players - 1) as f64
                })
                .collect();
            let (gap, ci) = mean_ci(&gaps);
            println!("{a} minus average {b}: {gap:+.1} ±{ci:.1} points per game\n");
        }
        ["pair", rules, players, games, a, b] => {
            let (players, games): (usize, usize) =
                (players.parse().unwrap(), games.parse().unwrap());
            let seat_of = |i: usize| i % players;
            let run = |name: &str| {
                play_seated(rules, games, 2_000_000, &|i| {
                    let mut names = vec![b.to_string(); players];
                    names[seat_of(i)] = name.to_string();
                    names
                })
            };
            let (with, without) = (run(a), run(b));
            let gap = |game: &GameStats, seat: usize| {
                let own = game.seats[seat].score as f64;
                let sum: f64 = game.seats.iter().map(|s| s.score as f64).sum();
                own - (sum - own) / (players - 1) as f64
            };
            let gaps: Vec<f64> = (0..games)
                .map(|i| gap(&with[i].1, seat_of(i)) - gap(&without[i].1, seat_of(i)))
                .collect();
            let wins: Vec<f64> = (0..games)
                .map(|i| {
                    100.0 * (with[i].1.win_share(seat_of(i)) - without[i].1.win_share(seat_of(i)))
                })
                .collect();
            let ((gap, gap_ci), (win, win_ci)) = (mean_ci(&gaps), mean_ci(&wins));
            println!(
                "{rules} {players} {a}: {gap:+.2} ±{gap_ci:.2} points a game, {win:+.2} ±{win_ci:.2} wins in 100"
            );
        }
        ["same", players, games, name] => {
            let (players, games) = (players.parse().unwrap(), games.parse().unwrap());
            for rules in ["standard", "aunt_janet"] {
                println!("same: {rules}, {players} x {name}, {games} games");
                table(&play(rules, games, 3_000_000, &|_| {
                    vec![name.to_string(); players]
                }));
            }
        }
        _ => eprintln!("usage: arena field|duel|same ... (see the top of this file)"),
    }
}
