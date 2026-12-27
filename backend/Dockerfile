# Stage 1 — Compilation du binaire Rust en mode release
FROM rust:1-slim-bookworm AS builder

WORKDIR /app

# Mise en cache des dépendances Cargo
COPY Cargo.toml Cargo.lock ./
RUN mkdir -p src && echo "fn main() {}" > src/main.rs \
    && cargo build --release \
    && rm -rf src

# Compilation du code applicatif réel
COPY src ./src
RUN rm -f target/release/mga-pilotage-backend target/release/deps/mga_pilotage_backend* \
    && cargo build --release

# Stage 2 — Image runtime minimale
FROM debian:bookworm-slim

RUN apt-get update \
    && apt-get install -y --no-install-recommends ca-certificates curl \
    && rm -rf /var/lib/apt/lists/*

COPY --from=builder /app/target/release/mga-pilotage-backend /usr/local/bin/mga-pilotage-backend

EXPOSE 8080

CMD ["mga-pilotage-backend"]
