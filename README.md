# Five Crowns

An unofficial fan version of the card game Five Crowns: on one device, online, or bots
against bots.

- **Two rule sets.** The published rules, and Aunt Janet's Rules, a house rule from Dante's
  great-aunt Janet: everyone discards onto their own pile, and you may take the top card of
  any of them.
- **Play here.** Two to seven people and bots on one device. Works offline.
- **Play online.** Share a link, fill seats with bots, and come back to your seat after a
  lost connection.
- **Learn by playing**, step through replays, and compare bots over thousands of games.

Five Crowns is a trademark of its owner, who is not involved with and does not endorse this
project. All artwork here is original.

## Layout

| Directory | |
|---|---|
| `five-crowns-core` | Rules, meld solver, bots and simulator, in Rust |
| `five-crowns-wasm` | The same engine for the browser |
| `five-crowns-server` | Online rooms over WebSocket |
| `frontend` | React app |
| `docker` | Images for the server and the site |

[docs/design.md](docs/design.md) explains the rules, decisions and measurements.

## Development

Needs Rust, [wasm-pack](https://github.com/wasm-bindgen/wasm-pack), Node 24 and pnpm.

```bash
cd frontend
pnpm install
pnpm wasm
pnpm dev                                          # http://localhost:5183
cargo run -p five-crowns-server -- --port 3101    # for online play, in another terminal
```

Checks:

```bash
cargo fmt --check && cargo clippy --all-targets -- -D warnings && cargo test
cd frontend && pnpm lint && pnpm test && pnpm build && pnpm test:e2e
bash scripts/check-american-spelling.sh
```

## Run it with Docker

```bash
docker compose up -d --build    # http://localhost:8080
```

## License

[MIT](LICENSE)
