# syntax=docker/dockerfile:1.7
# Rust build → slim Debian runtime for `five-crowns-server`.
# `five-crowns-wasm` is stubbed so the workspace resolves without wasm-bindgen.

FROM rust:1-bookworm AS build
WORKDIR /app

COPY Cargo.toml Cargo.lock ./
COPY five-crowns-core/ five-crowns-core/
COPY five-crowns-server/ five-crowns-server/
COPY five-crowns-wasm/Cargo.toml five-crowns-wasm/Cargo.toml
RUN mkdir -p five-crowns-wasm/src && : > five-crowns-wasm/src/lib.rs

RUN --mount=type=cache,id=five-crowns-cargo-registry,target=/usr/local/cargo/registry,sharing=locked \
    --mount=type=cache,id=five-crowns-server-target,target=/app/target,sharing=locked \
    cargo build --release --locked --package five-crowns-server \
    && cp /app/target/release/five-crowns-server /usr/local/bin/five-crowns-server \
    && cp /app/target/release/game-admin /usr/local/bin/game-admin

FROM debian:bookworm-slim AS runtime
RUN apt-get update \
    && apt-get install -y --no-install-recommends ca-certificates \
    && rm -rf /var/lib/apt/lists/* \
    && install -d -o 65534 -g 65534 /data

COPY --from=build /usr/local/bin/five-crowns-server /usr/local/bin/five-crowns-server
# Deploy gates: `docker exec <svc> game-admin quiesce|release|status|drain` talk
# to the admin listener on 127.0.0.1:9090 (container-local, not exposed);
# `game-admin check-compat|export-replays` read STATE_DIR/game.db read-only.
COPY --from=build /usr/local/bin/game-admin /usr/local/bin/game-admin

ENV FIVE_CROWNS_PORT=8080 \
    FIVE_CROWNS_CORS_ORIGIN="" \
    STATE_DIR=/data \
    RUST_LOG="five_crowns_server=info,tower_http=info"

# Games in progress and finished replays. The volume must be writable by 65534.
VOLUME /data

USER 65534:65534

EXPOSE 8080

HEALTHCHECK --interval=30s --timeout=3s --start-period=5s --retries=3 \
    CMD timeout 3 bash -c 'cat < /dev/null > /dev/tcp/127.0.0.1/${FIVE_CROWNS_PORT:-8080}' || exit 1

CMD ["five-crowns-server"]
