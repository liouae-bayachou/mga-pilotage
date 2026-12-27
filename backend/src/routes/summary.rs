use axum::{extract::State, routing::get, Json, Router};
use rust_decimal::Decimal;
use sqlx::FromRow;

use crate::{
    auth::{AppState, AuthUser},
    error::AppResult,
    models::{OverviewResponse, TableCounts},
};

pub fn router() -> Router<AppState> {
    Router::new().route("/overview", get(get_overview))
}

#[derive(FromRow)]
struct CountsRow {
    departement: i64,
    collaborateur: i64,
    client: i64,
    terrain: i64,
    projet: i64,
    phase_projet: i64,
    intervention: i64,
    dossier_autorisation: i64,
    avis_commission: i64,
    facture: i64,
    reglement: i64,
}

#[derive(FromRow)]
struct TotalsRow {
    portefeuille_ht: Decimal,
    total_facture_ttc: Decimal,
    total_encaisse: Decimal,
    total_heures: Decimal,
    interventions_en_attente: i64,
    phases_non_facturees: i64,
    dossiers_en_cours: i64,
}

async fn get_overview(
    State(state): State<AppState>,
    auth: AuthUser,
) -> AppResult<Json<OverviewResponse>> {
    // 2 requêtes regroupées exécutées en parallèle (au lieu de 19 séquentielles)
    let (counts_row, totals_row) = tokio::try_join!(
        sqlx::query_as::<_, CountsRow>(
            "SELECT
                (SELECT COUNT(*) FROM DEPARTEMENT) AS departement,
                (SELECT COUNT(*) FROM COLLABORATEUR) AS collaborateur,
                (SELECT COUNT(*) FROM CLIENT) AS client,
                (SELECT COUNT(*) FROM TERRAIN) AS terrain,
                (SELECT COUNT(*) FROM PROJET) AS projet,
                (SELECT COUNT(*) FROM PHASE_PROJET) AS phase_projet,
                (SELECT COUNT(*) FROM INTERVENTION) AS intervention,
                (SELECT COUNT(*) FROM DOSSIER_AUTORISATION) AS dossier_autorisation,
                (SELECT COUNT(*) FROM AVIS_COMMISSION) AS avis_commission,
                (SELECT COUNT(*) FROM FACTURE) AS facture,
                (SELECT COUNT(*) FROM REGLEMENT) AS reglement",
        )
        .fetch_one(&state.db),
        sqlx::query_as::<_, TotalsRow>(
            "SELECT
                (SELECT COALESCE(SUM(montantHonorairesHT), 0.00) FROM PROJET WHERE statutProjet <> 'Archivé') AS portefeuille_ht,
                (SELECT COALESCE(SUM(montantTTC), 0.00) FROM FACTURE) AS total_facture_ttc,
                (SELECT COALESCE(SUM(montantRegle), 0.00) FROM REGLEMENT) AS total_encaisse,
                (SELECT COALESCE(SUM(nbHeures), 0.00) FROM INTERVENTION) AS total_heures,
                (SELECT COUNT(*) FROM INTERVENTION WHERE validationChefAgence = FALSE) AS interventions_en_attente,
                (SELECT COUNT(*) FROM PHASE_PROJET ph WHERE ph.statutValidation = 'Validée' AND NOT EXISTS (SELECT 1 FROM FACTURE f WHERE f.idPhase = ph.idPhase)) AS phases_non_facturees,
                (SELECT COUNT(*) FROM DOSSIER_AUTORISATION WHERE statutGlobal NOT IN ('Accordé', 'Refusé')) AS dossiers_en_cours",
        )
        .fetch_one(&state.db)
    )?;

    let counts = TableCounts {
        departement: counts_row.departement,
        collaborateur: counts_row.collaborateur,
        client: counts_row.client,
        terrain: counts_row.terrain,
        projet: counts_row.projet,
        phase_projet: counts_row.phase_projet,
        intervention: counts_row.intervention,
        dossier_autorisation: counts_row.dossier_autorisation,
        avis_commission: counts_row.avis_commission,
        facture: counts_row.facture,
        reglement: counts_row.reglement,
    };

    // RBAC lecture : masquer les agrégats financiers globaux aux rôles non-Direction / non-Finance
    let can_see_finance = auth.is_direction() || auth.can_manage_finance();
    let (portefeuille_honoraires_ht, total_facture_ttc, total_encaisse, reste_a_encaisser) =
        if can_see_finance {
            let reste = (totals_row.total_facture_ttc - totals_row.total_encaisse).max(Decimal::ZERO);
            (
                Some(totals_row.portefeuille_ht),
                Some(totals_row.total_facture_ttc),
                Some(totals_row.total_encaisse),
                Some(reste),
            )
        } else {
            (None, None, None, None)
        };

    Ok(Json(OverviewResponse {
        counts,
        portefeuille_honoraires_ht,
        total_facture_ttc,
        total_encaisse,
        reste_a_encaisser,
        total_heures_imputees: totals_row.total_heures,
        interventions_en_attente: totals_row.interventions_en_attente,
        phases_validees_non_facturees: totals_row.phases_non_facturees,
        dossiers_rokhas_en_cours: totals_row.dossiers_en_cours,
    }))
}
