# syntax=docker/dockerfile:1.7
# Three stages:
#   1. wasm-build  — Rust → wasm32 via wasm-pack, into `frontend/pkg/`.
#   2. frontend    — pnpm install + Vite build.
#   3. runtime     — nginx serving the static files and proxying `/api/*`
#                    (REST + WebSocket) to the `backend` service.

FROM rust:1-bookworm AS wasm-build
RUN curl -fsSL https://rustwasm.github.io/wasm-pack/installer/init.sh | sh
WORKDIR /app

COPY Cargo.toml Cargo.lock ./
# The WASM module carries the bots' ratings.
COPY bots.json ./
COPY five-crowns-core/ five-crowns-core/
COPY five-crowns-wasm/ five-crowns-wasm/
# Stub the server so the workspace resolves without building axum here.
COPY five-crowns-server/Cargo.toml five-crowns-server/Cargo.toml
RUN mkdir -p five-crowns-server/src && echo "fn main() {}" > five-crowns-server/src/main.rs

RUN --mount=type=cache,id=five-crowns-cargo-registry,target=/usr/local/cargo/registry,sharing=locked \
    --mount=type=cache,id=five-crowns-wasm-target,target=/app/target,sharing=locked \
    wasm-pack build five-crowns-wasm --release --target web --out-dir ../frontend/pkg

FROM node:24-alpine AS frontend
ENV PNPM_HOME=/pnpm
ENV PATH=$PNPM_HOME:$PATH
RUN corepack enable
WORKDIR /app

COPY frontend/package.json frontend/pnpm-lock.yaml frontend/pnpm-workspace.yaml ./
# Vendored @danteb/accounts-client tarball (see frontend/scripts/vendor-accounts.mjs).
COPY frontend/vendor/ vendor/
RUN --mount=type=cache,target=/pnpm/store \
    pnpm install --frozen-lockfile

COPY frontend/ .
COPY --from=wasm-build /app/frontend/pkg/ ./pkg/
RUN pnpm build

# nginx's maintained *stable* branch: even minor versions only.
FROM nginx:1.30-alpine AS runtime
RUN rm -rf /usr/share/nginx/html/*
COPY --from=frontend /app/dist/ /usr/share/nginx/html/
COPY docker/nginx.conf /etc/nginx/conf.d/default.conf

EXPOSE 80

HEALTHCHECK --interval=30s --timeout=3s --start-period=5s --retries=3 \
    CMD wget -q -O /dev/null http://127.0.0.1/ || exit 1

CMD ["nginx", "-g", "daemon off;"]
