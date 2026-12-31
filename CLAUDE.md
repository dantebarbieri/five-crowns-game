# CLAUDE.md

Guidance for coding agents working in this repository.

## Overview

An unofficial Five Crowns: a Rust engine used by the server and, through WebAssembly, by a
React app. Read [docs/design.md](docs/design.md) before changing rules, bots, the protocol
or the layout; it records what was decided and why. Update it when a decision changes.

```
five-crowns-core/     engine, meld solver, bots, simulator
five-crowns-wasm/     JSON strings in and out, no game logic
five-crowns-server/   axum + WebSocket rooms, SQLite store, optional shared accounts
frontend/             React + TypeScript + Tailwind CSS (Vite), pnpm only
calibration/          measured bot ratings, one file per rule set
bots.json             bot names, descriptions and ratings
```

## Commands

```bash
cargo fmt --check
cargo clippy --workspace --all-targets -- -D warnings
cargo test                                   # add a name to run one test

cd frontend
pnpm wasm                                    # after any change in core, wasm or bots.json
pnpm lint && pnpm test && pnpm build
pnpm test:e2e                                # Playwright; starts its own server on 3101 and site on 5183
pnpm dev                                     # with `cargo run -p five-crowns-server -- --port 3101`

bash scripts/check-frontend.sh http://localhost:8080   # a running nginx with docker/nginx.conf
bash scripts/check-american-spelling.sh      # sees tracked files only: `git add` new ones first
cargo run --release -p five-crowns-core --example arena -- pair standard 4 3000 Sprinter Actuary
```

## Rules of the code

- **Game logic lives in `five-crowns-core`.** The page asks the engine for legal moves, melds
  and scores. It may arrange cards, never judge them.
- **Never ask which rule set is in play.** Ask `Rules` what it allows. A new rule set is a new
  implementation, not a condition in `Game`.
- **Hidden cards stay hidden.** A view holds only what its viewer may know. Bots get the same
  view as people. The tests reshuffle every hidden card and compare; keep them passing. Do not
  log cards or seat tokens.
- **Randomness comes from the game's seed.** Raise `ENGINE_REV` when an old action log would
  replay differently. Saved online games and calibrations depend on it.
- **Bots:** offer only `strategies_for(rules)`. After changing a bot, `ENGINE_REV` or the
  server's version, recalibrate as in [docs/calibration.md](docs/calibration.md); a test fails
  until you do. Judge a stronger bot with `arena pair`, not by a few games.
- **Exit codes of `game-admin` are a contract** with deploy scripts: 0 fine, 1 failed, 2 usage
  error or no server listening.
- **Motion never blocks play.** Card pictures move once and stop. Nothing may animate at rest,
  and reduced motion turns it off.
- **Accounts code** is pinned to one commit in `Cargo.toml`. After changing it, run
  `frontend/scripts/vendor-accounts.mjs`, which builds the browser's part from the same commit.
- **The host is shared with other games.** Everything lives under `/fivecrowns/`. The router adds
  that to its own links; every other address starts with `BASE` from `lib/paths.ts`. Names in
  storage start with `five-crowns.`, and caches with `fivecrowns-`.
- **Nobody needs an account for a casual game.** Someone signed out plays by name and is never made
  a guest unasked. Someone who is known never becomes a name because accounts are out of reach.
- **`/party/`, `/shared/` and `/api/` never come from the service worker**, and the token of a
  shared replay never gets into a log.

## Style

- American English, plain words, no em dashes in text people read.
- Conventional Commits, lowercase after the colon, no final period.
- Comments explain what the code cannot. Match what is around them.
