use std::collections::HashMap;

use axum::{
    extract::{Path, Query, State},
    http::StatusCode,
    routing::{delete, get, put},
    Json, Router,
};
use rust_decimal::Decimal;
use serde::Deserialize;

use crate::{
    auth::{AppState, AuthUser},
    error::{AppError, AppResult},
    models::{
        CreateFactureRequest, CreateReglementRequest, Facture, FactureWithReglements, Reglement,
        UpdateFactureRequest,
    },
};

const VALID_TYPES_FACTURE: &[&str] = &["Acompte", "Situation", "Solde"];
const VALID_MODES_PAIEMENT: &[&str] = &["Virement", "Chèque", "Effet", "Espèces"];

#[derive(Deserialize)]
struct FactureKeyQuery {
    #[serde(rename = "numFacture")]
    num_facture: String,
}

#[derive(Deserialize)]
struct ReglementKeyQuery {
    #[serde(rename = "numReglement")]
    num_reglement: String,
}

pub fn router() -> Router<AppState> {
    Router::new()
        .route("/factures", get(list_factures).post(create_facture))
        // Routes query-param slash-safe (ex: FAC/2026/001)
        .route(
            "/factures/item",
            put(update_facture_q).delete(delete_facture_q),
        )
        .route("/factures/:num", delete(delete_facture))
        .route("/reglements", get(list_reglements).post(create_reglement))
        .route("/reglements/item", delete(delete_reglement_q))
        .route("/reglements/:num", delete(delete_reglement))
}

/// Calcul financier exact en virgule fixe (rust_decimal) :
/// Net à Payer TTC = arrondi(HT + HT * TVA/100 - Retenue, 2 décimales)
pub fn compute_montant_ttc(
    montant_ht: Decimal,
    taux_tva: Decimal,
    montant_retenue: Decimal,
) -> AppResult<Decimal> {
    if montant_ht <= Decimal::ZERO {
        return Err(AppError::BusinessRule(
            "Le montant HT doit être strictement positif.".to_string(),
        ));
    }
    if taux_tva < Decimal::ZERO || taux_tva > Decimal::from(100) {
        return Err(AppError::BusinessRule(
            "Le taux de TVA doit être compris entre 0% et 100%.".to_string(),
        ));
    }
    if montant_retenue < Decimal::ZERO {
        return Err(AppError::BusinessRule(
            "La retenue de garantie ne peut pas être négative.".to_string(),
        ));
    }

    let tva = ((montant_ht * taux_tva) / Decimal::from(100)).round_dp(2);
    let brut_ttc = montant_ht + tva;
    if montant_retenue > brut_ttc {
        return Err(AppError::BusinessRule(
            "La retenue de garantie ne peut pas dépasser le montant TTC brut.".to_string(),
        ));
    }
    Ok((brut_ttc - montant_retenue).round_dp(2))
}

pub fn compute_payment_status(montant_ttc: Decimal, total_paid: Decimal) -> &'static str {
    if total_paid <= Decimal::ZERO {
        "Impayée"
    } else if total_paid >= montant_ttc {
        "Payée"
    } else {
        "Partielle"
    }
}

/// Calcule le plafond contractuel HT d'une phase : arrondi(honorairesProjetHT * %phase / 100, 2)
pub fn compute_phase_cap_ht(project_ht: Decimal, phase_pct: Decimal) -> Decimal {
    ((project_ht * phase_pct) / Decimal::from(100)).round_dp(2)
}

async fn sync_facture_status(
    tx: &mut sqlx::Transaction<'_, sqlx::MySql>,
    num_facture: &str,
    montant_ttc: Decimal,
) -> AppResult<&'static str> {
    let total_paid: Decimal = sqlx::query_scalar(
        "SELECT COALESCE(SUM(montantRegle), 0.00) FROM REGLEMENT WHERE numFacture = ?",
    )
    .bind(num_facture)
    .fetch_one(&mut **tx)
    .await?;

    let status = compute_payment_status(montant_ttc, total_paid);
    sqlx::query("UPDATE FACTURE SET statutPaiement = ? WHERE numFacture = ?")
        .bind(status)
        .bind(num_facture)
        .execute(&mut **tx)
        .await?;

    Ok(status)
}

async fn list_factures(
    State(state): State<AppState>,
    auth: AuthUser,
) -> AppResult<Json<Vec<FactureWithReglements>>> {
    // RBAC lecture : données financières réservées au pôle Admin/Finance et à la Direction
    auth.require_finance()?;

    let (factures, reglements) = tokio::try_join!(
        sqlx::query_as::<_, Facture>(
            "SELECT numFacture, dateEmission, typeFacture, montantHT, tauxTVA,
                    montantRetenue, montantTTC, statutPaiement, idPhase
             FROM FACTURE
             ORDER BY dateEmission DESC, numFacture DESC",
        )
        .fetch_all(&state.db),
        sqlx::query_as::<_, Reglement>(
            "SELECT numReglement, dateReglement, montantRegle, modePaiement, referenceBancaire, numFacture
             FROM REGLEMENT
             ORDER BY dateReglement DESC, numReglement DESC",
        )
        .fetch_all(&state.db)
    )?;

    let mut reg_by_fac: HashMap<String, Vec<Reglement>> = HashMap::new();
    for r in reglements {
        reg_by_fac
            .entry(r.num_facture.clone())
            .or_default()
            .push(r);
    }

    let result = factures
        .into_iter()
        .map(|facture| {
            let regs = reg_by_fac.remove(&facture.num_facture).unwrap_or_default();
            let encaisse: Decimal = regs.iter().map(|r| r.montant_regle).sum();
            let reste = (facture.montant_ttc - encaisse).max(Decimal::ZERO);
            FactureWithReglements {
                facture,
                montant_encaisse: encaisse,
                reste_a_encaisser: reste,
                reglements: regs,
            }
        })
        .collect();

    Ok(Json(result))
}

async fn create_facture(
    State(state): State<AppState>,
    auth: AuthUser,
    Json(payload): Json<CreateFactureRequest>,
) -> AppResult<(StatusCode, Json<FactureWithReglements>)> {
    auth.require_finance()?;

    let num = payload.num_facture.trim().to_uppercase();
    if num.is_empty() {
        return Err(AppError::BadRequest(
            "Le numéro de facture est obligatoire.".to_string(),
        ));
    }

    if !VALID_TYPES_FACTURE.contains(&payload.type_facture.as_str()) {
        return Err(AppError::BadRequest(format!(
            "Type de facture invalide : {}",
            payload.type_facture
        )));
    }

    let montant_ttc = compute_montant_ttc(
        payload.montant_ht,
        payload.taux_tva,
        payload.montant_retenue,
    )?;

    let mut tx = state.db.begin().await?;

    // Verrouiller la phase pour éviter la sur-facturation concurrente (RG9)
    let phase_info: Option<(String, String, Decimal, Decimal)> = sqlx::query_as(
        "SELECT ph.codePhase, ph.statutValidation, ph.pourcentageHonoraires, p.montantHonorairesHT
         FROM PHASE_PROJET ph
         JOIN PROJET p ON ph.codeProjet = p.codeProjet
         WHERE ph.idPhase = ?
         FOR UPDATE",
    )
    .bind(payload.id_phase)
    .fetch_optional(&mut *tx)
    .await?;

    let (code_phase, statut_validation, phase_pct, project_ht) = phase_info.ok_or_else(|| {
        AppError::BusinessRule(format!(
            "RG9 : phase technique #{} introuvable.",
            payload.id_phase
        ))
    })?;

    if statut_validation != "Validée" {
        return Err(AppError::BusinessRule(format!(
            "RG9 : impossible d'émettre une facture sur la phase {code_phase} tant qu'elle n'est pas au statut 'Validée' (actuellement '{statut_validation}')."
        )));
    }

    let already_billed_ht: Decimal = sqlx::query_scalar(
        "SELECT COALESCE(SUM(montantHT), 0.00) FROM FACTURE WHERE idPhase = ?",
    )
    .bind(payload.id_phase)
    .fetch_one(&mut *tx)
    .await?;

    let cap_ht = compute_phase_cap_ht(project_ht, phase_pct);
    if already_billed_ht + payload.montant_ht > cap_ht {
        let remaining_ht = (cap_ht - already_billed_ht).max(Decimal::ZERO);
        return Err(AppError::BusinessRule(format!(
            "RG9 (anti sur-facturation) : le montant HT saisi ({} MAD) dépasse le solde facturable de la phase {code_phase} ({remaining_ht} MAD HT sur un plafond contractuel de {cap_ht} MAD HT).",
            payload.montant_ht
        )));
    }

    sqlx::query(
        "INSERT INTO FACTURE (
            numFacture, dateEmission, typeFacture, montantHT, tauxTVA,
            montantRetenue, montantTTC, statutPaiement, idPhase
         ) VALUES (?, ?, ?, ?, ?, ?, ?, 'Impayée', ?)",
    )
    .bind(&num)
    .bind(payload.date_emission)
    .bind(&payload.type_facture)
    .bind(payload.montant_ht)
    .bind(payload.taux_tva)
    .bind(payload.montant_retenue)
    .bind(montant_ttc)
    .bind(payload.id_phase)
    .execute(&mut *tx)
    .await?;

    tx.commit().await?;

    let created = Facture {
        num_facture: num,
        date_emission: payload.date_emission,
        type_facture: payload.type_facture,
        montant_ht: payload.montant_ht,
        taux_tva: payload.taux_tva,
        montant_retenue: payload.montant_retenue,
        montant_ttc,
        statut_paiement: "Impayée".to_string(),
        id_phase: payload.id_phase,
    };

    Ok((
        StatusCode::CREATED,
        Json(FactureWithReglements {
            facture: created,
            montant_encaisse: Decimal::ZERO,
            reste_a_encaisser: montant_ttc,
            reglements: Vec::new(),
        }),
    ))
}

/// Permet à la Finance / Direction de corriger une facture encore 'Impayée' (0 règlement)
/// sans devoir la supprimer et casser la séquence fiscale.
async fn update_facture_q(
    State(state): State<AppState>,
    auth: AuthUser,
    Query(q): Query<FactureKeyQuery>,
    Json(payload): Json<UpdateFactureRequest>,
) -> AppResult<Json<FactureWithReglements>> {
    auth.require_finance()?;

    if !VALID_TYPES_FACTURE.contains(&payload.type_facture.as_str()) {
        return Err(AppError::BadRequest(format!(
            "Type de facture invalide : {}",
            payload.type_facture
        )));
    }

    let montant_ttc = compute_montant_ttc(
        payload.montant_ht,
        payload.taux_tva,
        payload.montant_retenue,
    )?;

    let num = q.num_facture.trim();
    let mut tx = state.db.begin().await?;

    let existing = sqlx::query_as::<_, Facture>(
        "SELECT numFacture, dateEmission, typeFacture, montantHT, tauxTVA,
                montantRetenue, montantTTC, statutPaiement, idPhase
         FROM FACTURE
         WHERE numFacture = ?
         FOR UPDATE",
    )
    .bind(num)
    .fetch_optional(&mut *tx)
    .await?
    .ok_or_else(|| AppError::NotFound(format!("Facture {num} introuvable.")))?;

    let reg_count: i64 =
        sqlx::query_scalar("SELECT COUNT(*) FROM REGLEMENT WHERE numFacture = ?")
            .bind(num)
            .fetch_one(&mut *tx)
            .await?;

    if reg_count > 0 || existing.statut_paiement != "Impayée" {
        return Err(AppError::BusinessRule(
            "Modification impossible : une facture ayant déjà reçu un règlement ne peut plus être modifiée."
                .to_string(),
        ));
    }

    let (code_phase, phase_pct, project_ht): (String, Decimal, Decimal) = sqlx::query_as(
        "SELECT ph.codePhase, ph.pourcentageHonoraires, p.montantHonorairesHT
         FROM PHASE_PROJET ph
         JOIN PROJET p ON ph.codeProjet = p.codeProjet
         WHERE ph.idPhase = ?",
    )
    .bind(existing.id_phase)
    .fetch_one(&mut *tx)
    .await?;

    let other_billed_ht: Decimal = sqlx::query_scalar(
        "SELECT COALESCE(SUM(montantHT), 0.00) FROM FACTURE WHERE idPhase = ? AND numFacture <> ?",
    )
    .bind(existing.id_phase)
    .bind(num)
    .fetch_one(&mut *tx)
    .await?;

    let cap_ht = compute_phase_cap_ht(project_ht, phase_pct);
    if other_billed_ht + payload.montant_ht > cap_ht {
        let max_allowed = (cap_ht - other_billed_ht).max(Decimal::ZERO);
        return Err(AppError::BusinessRule(format!(
            "RG9 : le montant HT ({} MAD) dépasse le plafond restant de la phase {code_phase} ({max_allowed} MAD HT).",
            payload.montant_ht
        )));
    }

    sqlx::query(
        "UPDATE FACTURE
         SET dateEmission = ?, typeFacture = ?, montantHT = ?, tauxTVA = ?,
             montantRetenue = ?, montantTTC = ?
         WHERE numFacture = ?",
    )
    .bind(payload.date_emission)
    .bind(&payload.type_facture)
    .bind(payload.montant_ht)
    .bind(payload.taux_tva)
    .bind(payload.montant_retenue)
    .bind(montant_ttc)
    .bind(num)
    .execute(&mut *tx)
    .await?;

    tx.commit().await?;

    Ok(Json(FactureWithReglements {
        facture: Facture {
            num_facture: existing.num_facture,
            date_emission: payload.date_emission,
            type_facture: payload.type_facture,
            montant_ht: payload.montant_ht,
            taux_tva: payload.taux_tva,
            montant_retenue: payload.montant_retenue,
            montant_ttc,
            statut_paiement: "Impayée".to_string(),
            id_phase: existing.id_phase,
        },
        montant_encaisse: Decimal::ZERO,
        reste_a_encaisser: montant_ttc,
        reglements: Vec::new(),
    }))
}

async fn delete_facture_impl(state: AppState, auth: AuthUser, num: String) -> AppResult<StatusCode> {
    auth.require_direction()?;

    let reg_count: i64 =
        sqlx::query_scalar("SELECT COUNT(*) FROM REGLEMENT WHERE numFacture = ?")
            .bind(&num)
            .fetch_one(&state.db)
            .await?;

    if reg_count > 0 {
        return Err(AppError::Conflict(
            "Suppression impossible : cette facture possède déjà des règlements enregistrés."
                .to_string(),
        ));
    }

    let res = sqlx::query("DELETE FROM FACTURE WHERE numFacture = ?")
        .bind(&num)
        .execute(&state.db)
        .await?;

    if res.rows_affected() == 0 {
        return Err(AppError::NotFound(format!("Facture {num} introuvable.")));
    }
    Ok(StatusCode::NO_CONTENT)
}

async fn delete_facture(
    State(state): State<AppState>,
    auth: AuthUser,
    Path(num): Path<String>,
) -> AppResult<StatusCode> {
    delete_facture_impl(state, auth, num).await
}

async fn delete_facture_q(
    State(state): State<AppState>,
    auth: AuthUser,
    Query(q): Query<FactureKeyQuery>,
) -> AppResult<StatusCode> {
    delete_facture_impl(state, auth, q.num_facture.trim().to_string()).await
}

async fn list_reglements(
    State(state): State<AppState>,
    auth: AuthUser,
) -> AppResult<Json<Vec<Reglement>>> {
    auth.require_finance()?;

    let rows = sqlx::query_as::<_, Reglement>(
        "SELECT numReglement, dateReglement, montantRegle, modePaiement, referenceBancaire, numFacture
         FROM REGLEMENT
         ORDER BY dateReglement DESC, numReglement DESC",
    )
    .fetch_all(&state.db)
    .await?;
    Ok(Json(rows))
}

async fn create_reglement(
    State(state): State<AppState>,
    auth: AuthUser,
    Json(payload): Json<CreateReglementRequest>,
) -> AppResult<(StatusCode, Json<Reglement>)> {
    auth.require_finance()?;

    let num_reg = payload.num_reglement.trim().to_uppercase();
    if num_reg.is_empty() {
        return Err(AppError::BadRequest(
            "Le numéro de règlement est obligatoire.".to_string(),
        ));
    }

    if !VALID_MODES_PAIEMENT.contains(&payload.mode_paiement.as_str()) {
        return Err(AppError::BadRequest(format!(
            "Mode de paiement invalide : {}",
            payload.mode_paiement
        )));
    }

    if payload.montant_regle <= Decimal::ZERO {
        return Err(AppError::BusinessRule(
            "RG10 : le montant réglé doit être strictement positif.".to_string(),
        ));
    }

    let mut tx = state.db.begin().await?;

    let montant_ttc: Option<Decimal> = sqlx::query_scalar(
        "SELECT montantTTC FROM FACTURE WHERE numFacture = ? FOR UPDATE",
    )
    .bind(payload.num_facture.trim())
    .fetch_optional(&mut *tx)
    .await?;

    let montant_ttc = montant_ttc.ok_or_else(|| {
        AppError::NotFound(format!("Facture {} introuvable.", payload.num_facture))
    })?;

    let already_paid: Decimal = sqlx::query_scalar(
        "SELECT COALESCE(SUM(montantRegle), 0.00) FROM REGLEMENT WHERE numFacture = ?",
    )
    .bind(payload.num_facture.trim())
    .fetch_one(&mut *tx)
    .await?;

    let remaining = montant_ttc - already_paid;
    if payload.montant_regle > remaining {
        return Err(AppError::BusinessRule(format!(
            "RG10 : le montant saisi ({} MAD) dépasse le reste à encaisser de la facture ({} MAD).",
            payload.montant_regle, remaining
        )));
    }

    let ref_bancaire = payload
        .reference_bancaire
        .as_deref()
        .map(str::trim)
        .filter(|s| !s.is_empty())
        .map(str::to_string);

    sqlx::query(
        "INSERT INTO REGLEMENT (
            numReglement, dateReglement, montantRegle, modePaiement, referenceBancaire, numFacture
         ) VALUES (?, ?, ?, ?, ?, ?)",
    )
    .bind(&num_reg)
    .bind(payload.date_reglement)
    .bind(payload.montant_regle)
    .bind(&payload.mode_paiement)
    .bind(&ref_bancaire)
    .bind(payload.num_facture.trim())
    .execute(&mut *tx)
    .await?;

    sync_facture_status(&mut tx, payload.num_facture.trim(), montant_ttc).await?;
    tx.commit().await?;

    Ok((
        StatusCode::CREATED,
        Json(Reglement {
            num_reglement: num_reg,
            date_reglement: payload.date_reglement,
            montant_regle: payload.montant_regle,
            mode_paiement: payload.mode_paiement,
            reference_bancaire: ref_bancaire,
            num_facture: payload.num_facture.trim().to_string(),
        }),
    ))
}

async fn delete_reglement_impl(
    state: AppState,
    auth: AuthUser,
    num: String,
) -> AppResult<StatusCode> {
    auth.require_direction()?;

    let mut tx = state.db.begin().await?;

    let num_facture: Option<String> = sqlx::query_scalar(
        "SELECT numFacture FROM REGLEMENT WHERE numReglement = ?",
    )
    .bind(&num)
    .fetch_optional(&mut *tx)
    .await?;

    let num_facture = num_facture
        .ok_or_else(|| AppError::NotFound(format!("Règlement {num} introuvable.")))?;

    let montant_ttc: Decimal = sqlx::query_scalar(
        "SELECT montantTTC FROM FACTURE WHERE numFacture = ? FOR UPDATE",
    )
    .bind(&num_facture)
    .fetch_one(&mut *tx)
    .await?;

    sqlx::query("DELETE FROM REGLEMENT WHERE numReglement = ?")
        .bind(&num)
        .execute(&mut *tx)
        .await?;

    sync_facture_status(&mut tx, &num_facture, montant_ttc).await?;
    tx.commit().await?;

    Ok(StatusCode::NO_CONTENT)
}

async fn delete_reglement(
    State(state): State<AppState>,
    auth: AuthUser,
    Path(num): Path<String>,
) -> AppResult<StatusCode> {
    delete_reglement_impl(state, auth, num).await
}

async fn delete_reglement_q(
    State(state): State<AppState>,
    auth: AuthUser,
    Query(q): Query<ReglementKeyQuery>,
) -> AppResult<StatusCode> {
    delete_reglement_impl(state, auth, q.num_reglement.trim().to_string()).await
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::str::FromStr;

    fn d(s: &str) -> Decimal {
        Decimal::from_str(s).unwrap()
    }

    #[test]
    fn computes_exact_ttc_with_tva_and_retenue() {
        let ttc = compute_montant_ttc(d("156000.00"), d("20.00"), d("15600.00")).unwrap();
        assert_eq!(ttc, d("171600.00"));
    }

    #[test]
    fn rejects_retenue_exceeding_brut_ttc() {
        assert!(compute_montant_ttc(d("10000.00"), d("20.00"), d("15000.00")).is_err());
    }

    #[test]
    fn computes_exact_phase_contractual_cap() {
        assert_eq!(compute_phase_cap_ht(d("240000.00"), d("25.00")), d("60000.00"));
    }

    #[test]
    fn payment_status_transitions() {
        assert_eq!(compute_payment_status(d("1000.00"), d("0.00")), "Impayée");
        assert_eq!(compute_payment_status(d("1000.00"), d("400.00")), "Partielle");
        assert_eq!(compute_payment_status(d("1000.00"), d("1000.00")), "Payée");
    }
}
