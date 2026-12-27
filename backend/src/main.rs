mod auth;
mod config;
mod error;
mod models;
mod routes;

use std::{net::SocketAddr, sync::Arc, time::Duration};

use axum::{
    http::{header, HeaderValue, Method},
    Router,
};
use sqlx::{mysql::MySqlPoolOptions, MySqlPool};
use tower_http::{
    cors::{AllowOrigin, CorsLayer},
    trace::TraceLayer,
};
use tracing_subscriber::{layer::SubscriberExt, util::SubscriberInitExt};

use crate::{
    auth::{finalize_bootstrap_passwords, AppState, LoginRateLimiter},
    config::Config,
};

async fn connect_with_retry(database_url: &str, max_attempts: u32) -> Result<MySqlPool, sqlx::Error> {
    let mut last_err = None;
    for attempt in 1..=max_attempts {
        match MySqlPoolOptions::new()
            .max_connections(10)
            .acquire_timeout(Duration::from_secs(5))
            .connect(database_url)
            .await
        {
            Ok(pool) => return Ok(pool),
            Err(err) => {
                tracing::warn!(
                    "Connexion MySQL tentative {attempt}/{max_attempts} échouée ({err}). Nouvelle tentative dans 2s..."
                );
                last_err = Some(err);
                tokio::time::sleep(Duration::from_secs(2)).await;
            }
        }
    }
    Err(last_err.expect("max_attempts >= 1"))
}

fn parse_cors_origins(raw: &str) -> Vec<HeaderValue> {
    let parsed: Vec<HeaderValue> = raw
        .split(',')
        .map(str::trim)
        .filter(|s| !s.is_empty())
        .filter_map(|s| s.parse::<HeaderValue>().ok())
        .collect();

    if parsed.is_empty() {
        vec![
            HeaderValue::from_static("http://localhost:5173"),
            HeaderValue::from_static("http://127.0.0.1:5173"),
        ]
    } else {
        parsed
    }
}

#[tokio::main]
async fn main() -> Result<(), Box<dyn std::error::Error>> {
    // Charge .env à la racine du projet ou dans backend/
    let _ = dotenvy::dotenv();
    let _ = dotenvy::from_filename("../.env");

    tracing_subscriber::registry()
        .with(
            tracing_subscriber::EnvFilter::try_from_default_env()
                .unwrap_or_else(|_| "mga_pilotage_backend=debug,tower_http=info".into()),
        )
        .with(tracing_subscriber::fmt::layer())
        .init();

    let config = Config::from_env().expect("Configuration invalide");

    tracing::info!("Connexion au serveur MySQL...");
    let db = connect_with_retry(&config.database_url, 15).await?;

    // Convertit tout compte bootstrap en hash Argon2id salé au premier démarrage
    finalize_bootstrap_passwords(&db).await?;

    let origins = parse_cors_origins(&config.cors_origin);
    let cors = CorsLayer::new()
        .allow_origin(AllowOrigin::list(origins))
        .allow_methods([
            Method::GET,
            Method::POST,
            Method::PUT,
            Method::PATCH,
            Method::DELETE,
            Method::OPTIONS,
        ])
        .allow_headers([header::AUTHORIZATION, header::CONTENT_TYPE]);

    let addr: SocketAddr = format!("{}:{}", config.server_host, config.server_port).parse()?;
    let state = AppState {
        db,
        config: Arc::new(config),
        login_limiter: LoginRateLimiter::new(10, 300),
    };

    let app = Router::new()
        .nest("/api", routes::api_router())
        .with_state(state)
        .layer(cors)
        .layer(TraceLayer::new_for_http());

    tracing::info!("MGA Pilotage API démarrée sur http://{addr}");
    let listener = tokio::net::TcpListener::bind(addr).await?;
    axum::serve(listener, app).await?;
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn parses_multiple_comma_separated_cors_origins() {
        let origins = parse_cors_origins("http://localhost:5173, http://127.0.0.1:5173");
        assert_eq!(origins.len(), 2);
        assert_eq!(origins[0], "http://localhost:5173");
        assert_eq!(origins[1], "http://127.0.0.1:5173");
    }
}
