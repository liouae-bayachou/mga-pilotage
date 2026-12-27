mod auth;
mod config;
mod error;
mod models;
mod routes;

use std::{net::SocketAddr, sync::Arc};

use axum::{
    http::{header, HeaderValue, Method},
    Router,
};
use sqlx::mysql::MySqlPoolOptions;
use tower_http::{cors::CorsLayer, trace::TraceLayer};
use tracing_subscriber::{layer::SubscriberExt, util::SubscriberInitExt};

use crate::{
    auth::{finalize_bootstrap_passwords, AppState, LoginRateLimiter},
    config::Config,
};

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
    let db = MySqlPoolOptions::new()
        .max_connections(10)
        .connect(&config.database_url)
        .await?;

    // Convertit tout compte bootstrap en hash Argon2id salé au premier démarrage
    finalize_bootstrap_passwords(&db).await?;

    let cors_origin = config
        .cors_origin
        .parse::<HeaderValue>()
        .unwrap_or_else(|_| HeaderValue::from_static("http://localhost:5173"));

    let cors = CorsLayer::new()
        .allow_origin(cors_origin)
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
