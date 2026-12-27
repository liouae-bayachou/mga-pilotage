use axum::{extract::State, routing::get, Json, Router};
use rust_decimal::Decimal;

use crate::{
    auth::{AppState, AuthUser},
    error::AppResult,
    models::{OverviewResponse, TableCounts},
};

pub fn router() -> Router<AppState> {
    Router::new().route("/overview", get(get_overview))
}

async fn get_overview(
    State(state): State<AppState>,
    _auth: AuthUser,
) -> AppResult<Json<OverviewResponse>> {
    let counts = TableCounts {
        departement: sqlx::query_scalar("SELECT COUNT(*) FROM DEPARTEMENT")
            .fetch_one(&state.db)
            .await?,
        collaborateur: sqlx::query_scalar("SELECT COUNT(*) FROM COLLABORATEUR")
            .fetch_one(&state.db)
            .await?,
        client: sqlx::query_scalar("SELECT COUNT(*) FROM CLIENT")
            .fetch_one(&state.db)
            .await?,
        terrain: sqlx::query_scalar("SELECT COUNT(*) FROM TERRAIN")
            .fetch_one(&state.db)
            .await?,
        projet: sqlx::query_scalar("SELECT COUNT(*) FROM PROJET")
            .fetch_one(&state.db)
            .await?,
        phase_projet: sqlx::query_scalar("SELECT COUNT(*) FROM PHASE_PROJET")
            .fetch_one(&state.db)
            .await?,
        intervention: sqlx::query_scalar("SELECT COUNT(*) FROM INTERVENTION")
            .fetch_one(&state.db)
            .await?,
        dossier_autorisation: sqlx::query_scalar("SELECT COUNT(*) FROM DOSSIER_AUTORISATION")
            .fetch_one(&state.db)
            .await?,
        avis_commission: sqlx::query_scalar("SELECT COUNT(*) FROM AVIS_COMMISSION")
            .fetch_one(&state.db)
            .await?,
        facture: sqlx::query_scalar("SELECT COUNT(*) FROM FACTURE")
            .fetch_one(&state.db)
            .await?,
        reglement: sqlx::query_scalar("SELECT COUNT(*) FROM REGLEMENT")
            .fetch_one(&state.db)
            .await?,
    };

    let portefeuille_honoraires_ht: Decimal = sqlx::query_scalar(
        "SELECT COALESCE(SUM(montantHonorairesHT), 0.00) FROM PROJET WHERE statutProjet <> 'Archivé'",
    )
    .fetch_one(&state.db)
    .await?;

    // Calculs séparés (sans jointure FACTURE x REGLEMENT) -> zéro fan-out !
    let total_facture_ttc: Decimal =
        sqlx::query_scalar("SELECT COALESCE(SUM(montantTTC), 0.00) FROM FACTURE")
            .fetch_one(&state.db)
            .await?;

    let total_encaisse: Decimal =
        sqlx::query_scalar("SELECT COALESCE(SUM(montantRegle), 0.00) FROM REGLEMENT")
            .fetch_one(&state.db)
            .await?;

    let reste_a_encaisser = (total_facture_ttc - total_encaisse).max(Decimal::ZERO);

    let total_heures_imputees: Decimal =
        sqlx::query_scalar("SELECT COALESCE(SUM(nbHeures), 0.00) FROM INTERVENTION")
            .fetch_one(&state.db)
            .await?;

    let interventions_en_attente: i64 = sqlx::query_scalar(
        "SELECT COUNT(*) FROM INTERVENTION WHERE validationChefAgence = FALSE",
    )
    .fetch_one(&state.db)
    .await?;

    let phases_validees_non_facturees: i64 = sqlx::query_scalar(
        "SELECT COUNT(*) FROM PHASE_PROJET ph
         WHERE ph.statutValidation = 'Validée'
           AND NOT EXISTS (SELECT 1 FROM FACTURE f WHERE f.idPhase = ph.idPhase)",
    )
    .fetch_one(&state.db)
    .await?;

    let dossiers_rokhas_en_cours: i64 = sqlx::query_scalar(
        "SELECT COUNT(*) FROM DOSSIER_AUTORISATION WHERE statutGlobal NOT IN ('Accordé', 'Refusé')",
    )
    .fetch_one(&state.db)
    .await?;

    Ok(Json(OverviewResponse {
        counts,
        portefeuille_honoraires_ht,
        total_facture_ttc,
        total_encaisse,
        reste_a_encaisser,
        total_heures_imputees,
        interventions_en_attente,
        phases_validees_non_facturees,
        dossiers_rokhas_en_cours,
    }))
}
