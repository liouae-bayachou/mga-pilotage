use axum::{
    extract::{Query, State},
    http::StatusCode,
    routing::{get, patch, put},
    Json, Router,
};
use chrono::NaiveDate;
use rust_decimal::Decimal;
use serde::Deserialize;

use crate::{
    auth::{AppState, AuthUser},
    error::{AppError, AppResult},
    models::{
        CreateInterventionRequest, Intervention, UpdateInterventionRequest,
        ValidateInterventionRequest,
    },
};

#[derive(Deserialize)]
struct InterventionKeyQuery {
    #[serde(rename = "matriculeCollab")]
    matricule_collab: String,
    #[serde(rename = "idPhase")]
    id_phase: i32,
    #[serde(rename = "dateIntervention")]
    date_intervention: NaiveDate,
}

#[derive(Deserialize)]
struct InterventionFilterQuery {
    #[serde(rename = "codeProjet")]
    code_projet: Option<String>,
    #[serde(rename = "matriculeCollab")]
    matricule_collab: Option<String>,
}

pub fn router() -> Router<AppState> {
    Router::new()
        .route(
            "/interventions",
            get(list_interventions).post(create_intervention),
        )
        .route(
            "/interventions/item",
            put(update_intervention).delete(delete_intervention),
        )
        .route("/interventions/validate", patch(validate_intervention))
}

async fn list_interventions(
    State(state): State<AppState>,
    _auth: AuthUser,
    Query(filter): Query<InterventionFilterQuery>,
) -> AppResult<Json<Vec<Intervention>>> {
    let rows = match (filter.code_projet, filter.matricule_collab) {
        (Some(code_projet), Some(matricule)) => {
            sqlx::query_as::<_, Intervention>(
                "SELECT i.matriculeCollab, i.idPhase, i.dateIntervention,
                        i.natureTache, i.nbHeures, i.validationChefAgence
                 FROM INTERVENTION i
                 JOIN PHASE_PROJET ph ON i.idPhase = ph.idPhase
                 WHERE ph.codeProjet = ? AND i.matriculeCollab = ?
                 ORDER BY i.dateIntervention DESC, i.idPhase ASC",
            )
            .bind(code_projet)
            .bind(matricule)
            .fetch_all(&state.db)
            .await?
        }
        (Some(code_projet), None) => {
            sqlx::query_as::<_, Intervention>(
                "SELECT i.matriculeCollab, i.idPhase, i.dateIntervention,
                        i.natureTache, i.nbHeures, i.validationChefAgence
                 FROM INTERVENTION i
                 JOIN PHASE_PROJET ph ON i.idPhase = ph.idPhase
                 WHERE ph.codeProjet = ?
                 ORDER BY i.dateIntervention DESC, i.idPhase ASC",
            )
            .bind(code_projet)
            .fetch_all(&state.db)
            .await?
        }
        (None, Some(matricule)) => {
            sqlx::query_as::<_, Intervention>(
                "SELECT matriculeCollab, idPhase, dateIntervention,
                        natureTache, nbHeures, validationChefAgence
                 FROM INTERVENTION
                 WHERE matriculeCollab = ?
                 ORDER BY dateIntervention DESC, idPhase ASC",
            )
            .bind(matricule)
            .fetch_all(&state.db)
            .await?
        }
        (None, None) => {
            sqlx::query_as::<_, Intervention>(
                "SELECT matriculeCollab, idPhase, dateIntervention,
                        natureTache, nbHeures, validationChefAgence
                 FROM INTERVENTION
                 ORDER BY dateIntervention DESC, idPhase ASC",
            )
            .fetch_all(&state.db)
            .await?
        }
    };

    Ok(Json(rows))
}

async fn create_intervention(
    State(state): State<AppState>,
    auth: AuthUser,
    Json(payload): Json<CreateInterventionRequest>,
) -> AppResult<(StatusCode, Json<Intervention>)> {
    let target_collab = payload.matricule_collab.trim();

    // Un collaborateur non-manager ne peut imputer des heures que pour son propre matricule
    if target_collab != auth.matricule_collab && !auth.can_manage_studies() {
        return Err(AppError::Forbidden(
            "Vous ne pouvez saisir des imputations horaires que pour votre propre matricule."
                .to_string(),
        ));
    }

    if payload.nature_tache.trim().is_empty() {
        return Err(AppError::BadRequest(
            "La nature de la tâche est obligatoire.".to_string(),
        ));
    }

    if payload.nb_heures <= Decimal::ZERO || payload.nb_heures > Decimal::from(500) {
        return Err(AppError::BusinessRule(
            "RG6 : le volume horaire doit être compris entre 0 et 500 heures.".to_string(),
        ));
    }

    sqlx::query(
        "INSERT INTO INTERVENTION (
            matriculeCollab, idPhase, dateIntervention, natureTache, nbHeures, validationChefAgence
         ) VALUES (?, ?, ?, ?, ?, FALSE)",
    )
    .bind(target_collab)
    .bind(payload.id_phase)
    .bind(payload.date_intervention)
    .bind(payload.nature_tache.trim())
    .bind(payload.nb_heures)
    .execute(&state.db)
    .await?;

    Ok((
        StatusCode::CREATED,
        Json(Intervention {
            matricule_collab: target_collab.to_string(),
            id_phase: payload.id_phase,
            date_intervention: payload.date_intervention,
            nature_tache: payload.nature_tache.trim().to_string(),
            nb_heures: payload.nb_heures,
            validation_chef_agence: false,
        }),
    ))
}

async fn update_intervention(
    State(state): State<AppState>,
    auth: AuthUser,
    Query(key): Query<InterventionKeyQuery>,
    Json(payload): Json<UpdateInterventionRequest>,
) -> AppResult<Json<Intervention>> {
    if key.matricule_collab != auth.matricule_collab && !auth.can_manage_studies() {
        return Err(AppError::Forbidden(
            "Vous ne pouvez modifier que vos propres imputations.".to_string(),
        ));
    }

    if payload.nb_heures <= Decimal::ZERO || payload.nb_heures > Decimal::from(500) {
        return Err(AppError::BusinessRule(
            "RG6 : le volume horaire doit être compris entre 0 et 500 heures.".to_string(),
        ));
    }

    let existing = sqlx::query_as::<_, Intervention>(
        "SELECT matriculeCollab, idPhase, dateIntervention, natureTache, nbHeures, validationChefAgence
         FROM INTERVENTION
         WHERE matriculeCollab = ? AND idPhase = ? AND dateIntervention = ?",
    )
    .bind(&key.matricule_collab)
    .bind(key.id_phase)
    .bind(key.date_intervention)
    .fetch_optional(&state.db)
    .await?
    .ok_or_else(|| AppError::NotFound("Imputation horaire introuvable.".to_string()))?;

    if existing.validation_chef_agence && !auth.can_manage_studies() {
        return Err(AppError::BusinessRule(
            "RG6 : une imputation déjà validée par la Chef d'Agence ne peut plus être modifiée."
                .to_string(),
        ));
    }

    sqlx::query(
        "UPDATE INTERVENTION
         SET natureTache = ?, nbHeures = ?
         WHERE matriculeCollab = ? AND idPhase = ? AND dateIntervention = ?",
    )
    .bind(payload.nature_tache.trim())
    .bind(payload.nb_heures)
    .bind(&key.matricule_collab)
    .bind(key.id_phase)
    .bind(key.date_intervention)
    .execute(&state.db)
    .await?;

    Ok(Json(Intervention {
        matricule_collab: existing.matricule_collab,
        id_phase: existing.id_phase,
        date_intervention: existing.date_intervention,
        nature_tache: payload.nature_tache.trim().to_string(),
        nb_heures: payload.nb_heures,
        validation_chef_agence: existing.validation_chef_agence,
    }))
}

async fn validate_intervention(
    State(state): State<AppState>,
    auth: AuthUser,
    Query(key): Query<InterventionKeyQuery>,
    Json(payload): Json<ValidateInterventionRequest>,
) -> AppResult<Json<Intervention>> {
    auth.require_studies_manager()?;

    let res = sqlx::query(
        "UPDATE INTERVENTION
         SET validationChefAgence = ?
         WHERE matriculeCollab = ? AND idPhase = ? AND dateIntervention = ?",
    )
    .bind(payload.validation_chef_agence)
    .bind(&key.matricule_collab)
    .bind(key.id_phase)
    .bind(key.date_intervention)
    .execute(&state.db)
    .await?;

    if res.rows_affected() == 0 {
        return Err(AppError::NotFound(
            "Imputation horaire introuvable.".to_string(),
        ));
    }

    let updated = sqlx::query_as::<_, Intervention>(
        "SELECT matriculeCollab, idPhase, dateIntervention, natureTache, nbHeures, validationChefAgence
         FROM INTERVENTION
         WHERE matriculeCollab = ? AND idPhase = ? AND dateIntervention = ?",
    )
    .bind(&key.matricule_collab)
    .bind(key.id_phase)
    .bind(key.date_intervention)
    .fetch_one(&state.db)
    .await?;

    Ok(Json(updated))
}

async fn delete_intervention(
    State(state): State<AppState>,
    auth: AuthUser,
    Query(key): Query<InterventionKeyQuery>,
) -> AppResult<StatusCode> {
    if key.matricule_collab != auth.matricule_collab && !auth.can_manage_studies() {
        return Err(AppError::Forbidden(
            "Vous ne pouvez supprimer que vos propres imputations.".to_string(),
        ));
    }

    let existing: Option<bool> = sqlx::query_scalar(
        "SELECT validationChefAgence FROM INTERVENTION
         WHERE matriculeCollab = ? AND idPhase = ? AND dateIntervention = ?",
    )
    .bind(&key.matricule_collab)
    .bind(key.id_phase)
    .bind(key.date_intervention)
    .fetch_optional(&state.db)
    .await?;

    let validated = existing.ok_or_else(|| {
        AppError::NotFound("Imputation horaire introuvable.".to_string())
    })?;

    if validated && !auth.is_direction() {
        return Err(AppError::BusinessRule(
            "RG6 : une imputation déjà validée ne peut être supprimée que par la Direction."
                .to_string(),
        ));
    }

    sqlx::query(
        "DELETE FROM INTERVENTION
         WHERE matriculeCollab = ? AND idPhase = ? AND dateIntervention = ?",
    )
    .bind(&key.matricule_collab)
    .bind(key.id_phase)
    .bind(key.date_intervention)
    .execute(&state.db)
    .await?;

    Ok(StatusCode::NO_CONTENT)
}
