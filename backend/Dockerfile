# Stage 1 — Compilation du binaire Rust en mode release
FROM rust:1-slim-bookworm AS builder

WORKDIR /app

COPY Cargo.toml Cargo.lock ./
COPY src ./src

RUN cargo build --release

# Stage 2 — Image runtime minimale
FROM debian:bookworm-slim

RUN apt-get update \
    && apt-get install -y --no-install-recommends ca-certificates curl \
    && rm -rf /var/lib/apt/lists/*

COPY --from=builder /app/target/release/mga-pilotage-backend /usr/local/bin/mga-pilotage-backend

EXPOSE 8080

CMD ["mga-pilotage-backend"]
