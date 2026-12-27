use axum::{
    http::StatusCode,
    response::{IntoResponse, Response},
    Json,
};
use serde::Serialize;
use thiserror::Error;

#[derive(Debug, Error)]
pub enum AppError {
    #[error("Requête invalide : {0}")]
    BadRequest(String),

    #[error("Non authentifié : {0}")]
    Unauthorized(String),

    #[error("Accès refusé : {0}")]
    Forbidden(String),

    #[error("Ressource introuvable : {0}")]
    NotFound(String),

    #[error("Conflit d'intégrité : {0}")]
    Conflict(String),

    #[error("Règle de gestion violée : {0}")]
    BusinessRule(String),

    #[error("Erreur base de données : {0}")]
    Database(#[from] sqlx::Error),

    #[error("Erreur interne : {0}")]
    Internal(String),
}

#[derive(Serialize)]
struct ErrorBody {
    error: String,
    code: &'static str,
}

impl IntoResponse for AppError {
    fn into_response(self) -> Response {
        let (status, code, message) = match self {
            AppError::BadRequest(msg) => (StatusCode::BAD_REQUEST, "BAD_REQUEST", msg),
            AppError::Unauthorized(msg) => (StatusCode::UNAUTHORIZED, "UNAUTHORIZED", msg),
            AppError::Forbidden(msg) => (StatusCode::FORBIDDEN, "FORBIDDEN", msg),
            AppError::NotFound(msg) => (StatusCode::NOT_FOUND, "NOT_FOUND", msg),
            AppError::Conflict(msg) => (StatusCode::CONFLICT, "CONFLICT", msg),
            AppError::BusinessRule(msg) => {
                (StatusCode::UNPROCESSABLE_ENTITY, "BUSINESS_RULE", msg)
            }
            AppError::Database(err) => map_sqlx_error(err),
            AppError::Internal(msg) => {
                tracing::error!("Internal error: {msg}");
                (
                    StatusCode::INTERNAL_SERVER_ERROR,
                    "INTERNAL_ERROR",
                    "Une erreur interne est survenue.".to_string(),
                )
            }
        };

        (
            status,
            Json(ErrorBody {
                error: message,
                code,
            }),
        )
            .into_response()
    }
}

fn map_sqlx_error(err: sqlx::Error) -> (StatusCode, &'static str, String) {
    match &err {
        sqlx::Error::RowNotFound => (
            StatusCode::NOT_FOUND,
            "NOT_FOUND",
            "Enregistrement introuvable.".to_string(),
        ),
        sqlx::Error::Database(db_err) => {
            let sql_code = db_err.code().unwrap_or_default();
            let raw_msg = db_err.message();

            // Trigger personnalisé RG4 (SQLSTATE 45000)
            if sql_code == "45000" {
                return (
                    StatusCode::UNPROCESSABLE_ENTITY,
                    "BUSINESS_RULE",
                    raw_msg.to_string(),
                );
            }

            // Duplicate entry (MySQL 1062 / SQLSTATE 23000)
            if db_err.is_unique_violation() || raw_msg.contains("Duplicate entry") {
                return (
                    StatusCode::CONFLICT,
                    "DUPLICATE_ENTRY",
                    "Cet identifiant ou cette valeur unique existe déjà dans la base.".to_string(),
                );
            }

            // Foreign key constraint violation (MySQL 1451 delete restricted / 1452 missing parent)
            if db_err.is_foreign_key_violation() {
                if raw_msg.contains("Cannot delete or update a parent row") {
                    return (
                        StatusCode::CONFLICT,
                        "FOREIGN_KEY_RESTRICT",
                        "Suppression impossible : cet enregistrement est référencé par d'autres données liées.".to_string(),
                    );
                }
                return (
                    StatusCode::UNPROCESSABLE_ENTITY,
                    "FOREIGN_KEY_MISSING",
                    "Référence étrangère invalide : l'enregistrement parent spécifié n'existe pas."
                        .to_string(),
                );
            }

            // CHECK constraint violation (MySQL 3819)
            if db_err.is_check_violation() || raw_msg.contains("Check constraint") {
                return (
                    StatusCode::UNPROCESSABLE_ENTITY,
                    "CHECK_VIOLATION",
                    format!("Contrainte de domaine non respectée : {raw_msg}"),
                );
            }

            tracing::error!("Database error [{sql_code}]: {raw_msg}");
            (
                StatusCode::INTERNAL_SERVER_ERROR,
                "DATABASE_ERROR",
                "Erreur de base de données lors de l'opération.".to_string(),
            )
        }
        other => {
            tracing::error!("SQLx error: {other}");
            (
                StatusCode::INTERNAL_SERVER_ERROR,
                "DATABASE_ERROR",
                "Erreur de communication avec MySQL.".to_string(),
            )
        }
    }
}

pub type AppResult<T> = Result<T, AppError>;
