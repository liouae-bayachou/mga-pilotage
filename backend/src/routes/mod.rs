pub mod auth;
pub mod autorisations;
pub mod facturation;
pub mod interventions;
pub mod projets;
pub mod referentiels;
pub mod summary;

use axum::{routing::get, Json, Router};

use crate::auth::AppState;

pub fn api_router() -> Router<AppState> {
    Router::new()
        .route("/health", get(health))
        .merge(auth::router())
        .merge(summary::router())
        .merge(referentiels::router())
        .merge(projets::router())
        .merge(interventions::router())
        .merge(autorisations::router())
        .merge(facturation::router())
}

async fn health() -> Json<serde_json::Value> {
    Json(serde_json::json!({
        "status": "ok",
        "service": "mga-pilotage-backend",
        "schema": "MLD-3FN-11-tables"
    }))
}
