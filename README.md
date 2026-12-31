# Five Crowns

[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](LICENSE)

Five Crowns, the card game with five suits and a wild card that changes every round, in the
browser: on one device, online with friends, or bots against bots. A Rust engine does all
the rules work and runs both on the server and, as WebAssembly, in the page.

This is an unofficial fan project.

![A game under Aunt Janet's Rules on a desktop](docs/images/table.jpg)

![Three phone screens: melds with seven players, a draw, and the end of a round](docs/images/phone.jpg)

## Features

- **Two rule sets.** The published rules, and Aunt Janet's Rules, a house rule from Dante's
  great-aunt Janet: everyone discards onto their own pile, and you may take the top card of
  any of them.
- **Play here.** Two to seven people and bots on one device. Installs as an app and works
  offline.
- **Play online.** Share a link, fill seats with bots, and come back to your seat after a
  lost connection. Nobody needs an account.
- **Ten bots** with measured ratings, from one that plays at random to one that counts
  cards. Each picker says how strong a bot is under the rules you chose.
- **Learn by playing.** The rules page is a set of small hands to solve.
- **Replays and a simulator.** Step through any finished game, or compare bots and rule sets
  over thousands of games. A seed always gives the same game.
- **Keyboard and screen reader support** for a whole game, with light and dark themes and
  reduced motion.

## How it is built

| Directory | |
|---|---|
| `five-crowns-core` | Rules, meld solver, bots and simulator, in Rust |
| `five-crowns-wasm` | The same engine for the browser |
| `five-crowns-server` | Online tables over WebSocket, with games kept in SQLite |
| `frontend` | React, TypeScript and Tailwind CSS, built with Vite |
| `docker` | Images for the server and the site |

The page never works out a legal move or a score itself. Online, a player's browser only
receives what that player may see.

- [docs/design.md](docs/design.md): rules, decisions, protocol and measurements
- [docs/calibration.md](docs/calibration.md): how strong the bots are and how that was measured

## Development

Needs Rust, [wasm-pack](https://github.com/wasm-bindgen/wasm-pack), Node 24 and pnpm.

```bash
cd frontend
pnpm install
pnpm wasm
pnpm dev                                          # http://localhost:5183/fivecrowns/
cargo run -p five-crowns-server -- --port 3101    # for online play, in another terminal
```

Checks:

```bash
cargo fmt --check && cargo clippy --workspace --all-targets -- -D warnings && cargo test
cd frontend && pnpm lint && pnpm test && pnpm build && pnpm test:e2e
bash scripts/check-american-spelling.sh
```

## Run it with Docker

```bash
docker compose up -d --build    # http://localhost:8080/fivecrowns/
```

The server keeps its games in the `/data` volume and resumes them after a restart.

The site always lives under `/fivecrowns/`, on a host it shares with other games. A proxy in front
removes that from every request, and `docker compose up` works without one.

### Shared accounts (optional)

The server can use a [game-accounts](https://github.com/dantebarbieri/game-accounts) service
for sign-in, history, matchmaking and rated games. It is off unless `ACCOUNTS_INTERNAL_URL`
is set, and a partial configuration stops the server at startup.

| Variable | |
|---|---|
| `ACCOUNTS_INTERNAL_URL` | Where the server reaches the accounts service |
| `ACCOUNTS_PUBLIC_URL` | The address of the host that the site and accounts share, without a path |
| `ACCOUNTS_GAME_ID` | `fivecrowns` |
| `ACCOUNTS_CREDENTIAL_FILE` | File holding this game's credential |

`game-admin`, inside the server image, pauses play and checks saved games before an update.
See [Deployment](docs/design.md#deployment).

## License

[MIT](LICENSE)

Five Crowns is a trademark of its owner, who is not involved with and does not endorse this
project. All artwork here is original.
