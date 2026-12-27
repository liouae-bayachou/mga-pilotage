use std::collections::HashMap;

use axum::{
    extract::{Path, State},
    http::StatusCode,
    routing::{delete, get, patch, post},
    Json, Router,
};

use crate::{
    auth::{AppState, AuthUser},
    error::{AppError, AppResult},
    models::{
        AvisCommission, CreateAvisRequest, CreateDossierRequest, DossierAutorisation,
        DossierWithAvis, UpdateAvisRelanceRequest, UpdateDossierRequest,
    },
};

const VALID_TYPES_AUTORISATION: &[&str] = &[
    "Permis de construire",
    "Autorisation de lotir",
    "Permis de démolir",
    "Permis d'habiter",
];

const VALID_STATUTS_DOSSIER: &[&str] = &[
    "En instruction",
    "En cours (Réserves)",
    "Sursis à statuer",
    "Accordé",
    "Refusé",
];

const VALID_ORGANISMES: &[&str] = &[
    "Agence Urbaine",
    "Commune",
    "Protection Civile",
    "Préfecture / Wilaya",
    "ONEE",
];

const VALID_TYPES_AVIS: &[&str] = &[
    "Favorable",
    "Défavorable avec réserves",
    "Sursis à statuer",
];

const VALID_STATUTS_RELANCE: &[&str] = &["À relancer", "Relancé", "Clôturé"];

pub fn router() -> Router<AppState> {
    Router::new()
        .route("/dossiers", get(list_dossiers).post(create_dossier))
        .route(
            "/dossiers/:num",
            get(get_dossier).put(update_dossier).delete(delete_dossier),
        )
        .route("/dossiers/:num/avis", post(create_avis))
        .route("/avis/:id/relance", patch(update_avis_relance))
        .route("/avis/:id", delete(delete_avis))
}

/// Calcule le statut global cohérent d'un dossier Rokhas à partir du DERNIER avis de chaque organisme.
/// Corrige le bug du prototype où un seul avis Favorable (ex: Commune) écrasait les réserves
/// encore ouvertes d'un autre organisme (ex: Agence Urbaine).
pub fn compute_dossier_status(avis_list: &[AvisCommission]) -> &'static str {
    if avis_list.is_empty() {
        return "En instruction";
    }

    // Dernier avis par organisme (trié par datePassage, puis idAvis)
    let mut latest_by_org: HashMap<&str, &AvisCommission> = HashMap::new();
    for avis in avis_list {
        latest_by_org
            .entry(avis.organisme.as_str())
            .and_modify(|curr| {
                if (avis.date_passage, avis.id_avis) >= (curr.date_passage, curr.id_avis) {
                    *curr = avis;
                }
            })
            .or_insert(avis);
    }

    let mut has_reserves = false;
    let mut has_sursis = false;

    for latest in latest_by_org.values() {
        match latest.type_avis.as_str() {
            "Défavorable avec réserves" => has_reserves = true,
            "Sursis à statuer" => has_sursis = true,
            _ => {}
        }
    }

    if has_reserves {
        "En cours (Réserves)"
    } else if has_sursis {
        "Sursis à statuer"
    } else {
        "Accordé"
    }
}

async fn resync_dossier_status(
    tx: &mut sqlx::Transaction<'_, sqlx::MySql>,
    num_dossier: &str,
) -> AppResult<String> {
    let avis_list = sqlx::query_as::<_, AvisCommission>(
        "SELECT idAvis, organisme, datePassage, typeAvis, motifReserves,
                dateRelancePrevue, statutRelance, numDossierRokhas
         FROM AVIS_COMMISSION
         WHERE numDossierRokhas = ?
         ORDER BY datePassage ASC, idAvis ASC",
    )
    .bind(num_dossier)
    .fetch_all(&mut **tx)
    .await?;

    let computed = compute_dossier_status(&avis_list);

    sqlx::query("UPDATE DOSSIER_AUTORISATION SET statutGlobal = ? WHERE numDossierRokhas = ?")
        .bind(computed)
        .bind(num_dossier)
        .execute(&mut **tx)
        .await?;

    Ok(computed.to_string())
}

async fn list_dossiers(
    State(state): State<AppState>,
    _auth: AuthUser,
) -> AppResult<Json<Vec<DossierWithAvis>>> {
    let dossiers = sqlx::query_as::<_, DossierAutorisation>(
        "SELECT numDossierRokhas, typeAutorisation, dateDepot, statutGlobal, codeProjet, matriculeSuivi
         FROM DOSSIER_AUTORISATION
         ORDER BY dateDepot DESC, numDossierRokhas DESC",
    )
    .fetch_all(&state.db)
    .await?;

    let avis = sqlx::query_as::<_, AvisCommission>(
        "SELECT idAvis, organisme, datePassage, typeAvis, motifReserves,
                dateRelancePrevue, statutRelance, numDossierRokhas
         FROM AVIS_COMMISSION
         ORDER BY datePassage DESC, idAvis DESC",
    )
    .fetch_all(&state.db)
    .await?;

    let mut avis_by_dossier: HashMap<String, Vec<AvisCommission>> = HashMap::new();
    for a in avis {
        avis_by_dossier
            .entry(a.num_dossier_rokhas.clone())
            .or_default()
            .push(a);
    }

    let result = dossiers
        .into_iter()
        .map(|dossier| {
            let d_avis = avis_by_dossier
                .remove(&dossier.num_dossier_rokhas)
                .unwrap_or_default();
            DossierWithAvis {
                dossier,
                avis: d_avis,
            }
        })
        .collect();

    Ok(Json(result))
}

async fn get_dossier(
    State(state): State<AppState>,
    _auth: AuthUser,
    Path(num): Path<String>,
) -> AppResult<Json<DossierWithAvis>> {
    let dossier = sqlx::query_as::<_, DossierAutorisation>(
        "SELECT numDossierRokhas, typeAutorisation, dateDepot, statutGlobal, codeProjet, matriculeSuivi
         FROM DOSSIER_AUTORISATION
         WHERE numDossierRokhas = ?",
    )
    .bind(&num)
    .fetch_one(&state.db)
    .await?;

    let avis = sqlx::query_as::<_, AvisCommission>(
        "SELECT idAvis, organisme, datePassage, typeAvis, motifReserves,
                dateRelancePrevue, statutRelance, numDossierRokhas
         FROM AVIS_COMMISSION
         WHERE numDossierRokhas = ?
         ORDER BY datePassage DESC, idAvis DESC",
    )
    .bind(&num)
    .fetch_all(&state.db)
    .await?;

    Ok(Json(DossierWithAvis { dossier, avis }))
}

async fn create_dossier(
    State(state): State<AppState>,
    auth: AuthUser,
    Json(payload): Json<CreateDossierRequest>,
) -> AppResult<(StatusCode, Json<DossierWithAvis>)> {
    auth.require_autorisations()?;

    let num = payload.num_dossier_rokhas.trim().to_uppercase();
    if num.is_empty() {
        return Err(AppError::BadRequest(
            "Le numéro de dossier Rokhas est obligatoire.".to_string(),
        ));
    }

    if !VALID_TYPES_AUTORISATION.contains(&payload.type_autorisation.as_str()) {
        return Err(AppError::BadRequest(format!(
            "Type d'autorisation invalide : {}",
            payload.type_autorisation
        )));
    }

    sqlx::query(
        "INSERT INTO DOSSIER_AUTORISATION (
            numDossierRokhas, typeAutorisation, dateDepot, statutGlobal, codeProjet, matriculeSuivi
         ) VALUES (?, ?, ?, 'En instruction', ?, ?)",
    )
    .bind(&num)
    .bind(&payload.type_autorisation)
    .bind(payload.date_depot)
    .bind(payload.code_projet.trim())
    .bind(payload.matricule_suivi.trim())
    .execute(&state.db)
    .await?;

    let created = get_dossier(State(state), auth, Path(num)).await?.0;
    Ok((StatusCode::CREATED, Json(created)))
}

async fn update_dossier(
    State(state): State<AppState>,
    auth: AuthUser,
    Path(num): Path<String>,
    Json(payload): Json<UpdateDossierRequest>,
) -> AppResult<Json<DossierWithAvis>> {
    auth.require_autorisations()?;

    if !VALID_TYPES_AUTORISATION.contains(&payload.type_autorisation.as_str()) {
        return Err(AppError::BadRequest(format!(
            "Type d'autorisation invalide : {}",
            payload.type_autorisation
        )));
    }

    if !VALID_STATUTS_DOSSIER.contains(&payload.statut_global.as_str()) {
        return Err(AppError::BadRequest(format!(
            "Statut global invalide : {}",
            payload.statut_global
        )));
    }

    let res = sqlx::query(
        "UPDATE DOSSIER_AUTORISATION
         SET typeAutorisation = ?, dateDepot = ?, statutGlobal = ?, matriculeSuivi = ?
         WHERE numDossierRokhas = ?",
    )
    .bind(&payload.type_autorisation)
    .bind(payload.date_depot)
    .bind(&payload.statut_global)
    .bind(payload.matricule_suivi.trim())
    .bind(&num)
    .execute(&state.db)
    .await?;

    if res.rows_affected() == 0 {
        return Err(AppError::NotFound(format!(
            "Dossier Rokhas {num} introuvable."
        )));
    }

    get_dossier(State(state), auth, Path(num)).await
}

async fn delete_dossier(
    State(state): State<AppState>,
    auth: AuthUser,
    Path(num): Path<String>,
) -> AppResult<StatusCode> {
    auth.require_direction()?;

    let res = sqlx::query("DELETE FROM DOSSIER_AUTORISATION WHERE numDossierRokhas = ?")
        .bind(&num)
        .execute(&state.db)
        .await?;

    if res.rows_affected() == 0 {
        return Err(AppError::NotFound(format!(
            "Dossier Rokhas {num} introuvable."
        )));
    }
    Ok(StatusCode::NO_CONTENT)
}

async fn create_avis(
    State(state): State<AppState>,
    auth: AuthUser,
    Path(num): Path<String>,
    Json(payload): Json<CreateAvisRequest>,
) -> AppResult<(StatusCode, Json<DossierWithAvis>)> {
    auth.require_autorisations()?;

    if !VALID_ORGANISMES.contains(&payload.organisme.as_str()) {
        return Err(AppError::BadRequest(format!(
            "Organisme de commission invalide : {}",
            payload.organisme
        )));
    }

    if !VALID_TYPES_AVIS.contains(&payload.type_avis.as_str()) {
        return Err(AppError::BadRequest(format!(
            "Décision de commission invalide : {}",
            payload.type_avis
        )));
    }

    let motif = payload
        .motif_reserves
        .as_deref()
        .map(str::trim)
        .filter(|s| !s.is_empty())
        .map(str::to_string);

    if payload.type_avis != "Favorable" && motif.is_none() {
        return Err(AppError::BusinessRule(
            "RG8 : le motif des réserves ou du sursis doit être précisé pour un avis non favorable."
                .to_string(),
        ));
    }

    let (statut_relance, date_relance) = if payload.type_avis == "Favorable" {
        ("Clôturé", None)
    } else {
        ("À relancer", payload.date_relance_prevue)
    };

    let mut tx = state.db.begin().await?;

    // Vérifier que le dossier existe
    let exists: Option<String> = sqlx::query_scalar(
        "SELECT numDossierRokhas FROM DOSSIER_AUTORISATION WHERE numDossierRokhas = ? FOR UPDATE",
    )
    .bind(&num)
    .fetch_optional(&mut *tx)
    .await?;

    if exists.is_none() {
        return Err(AppError::NotFound(format!(
            "Dossier Rokhas {num} introuvable."
        )));
    }

    // Si un nouvel avis Favorable arrive pour un organisme, clôturer les anciennes relances de ce même organisme sur ce dossier
    if payload.type_avis == "Favorable" {
        sqlx::query(
            "UPDATE AVIS_COMMISSION
             SET statutRelance = 'Clôturé'
             WHERE numDossierRokhas = ? AND organisme = ? AND statutRelance <> 'Clôturé'",
        )
        .bind(&num)
        .bind(&payload.organisme)
        .execute(&mut *tx)
        .await?;
    }

    sqlx::query(
        "INSERT INTO AVIS_COMMISSION (
            organisme, datePassage, typeAvis, motifReserves,
            dateRelancePrevue, statutRelance, numDossierRokhas
         ) VALUES (?, ?, ?, ?, ?, ?, ?)",
    )
    .bind(&payload.organisme)
    .bind(payload.date_passage)
    .bind(&payload.type_avis)
    .bind(&motif)
    .bind(date_relance)
    .bind(statut_relance)
    .bind(&num)
    .execute(&mut *tx)
    .await?;

    // Recalcul exact du statut global multi-organismes
    resync_dossier_status(&mut tx, &num).await?;
    tx.commit().await?;

    let updated = get_dossier(State(state), auth, Path(num)).await?.0;
    Ok((StatusCode::CREATED, Json(updated)))
}

async fn update_avis_relance(
    State(state): State<AppState>,
    auth: AuthUser,
    Path(id_avis): Path<i32>,
    Json(payload): Json<UpdateAvisRelanceRequest>,
) -> AppResult<Json<AvisCommission>> {
    auth.require_autorisations()?;

    if !VALID_STATUTS_RELANCE.contains(&payload.statut_relance.as_str()) {
        return Err(AppError::BadRequest(format!(
            "Statut de relance invalide : {}",
            payload.statut_relance
        )));
    }

    let motif = payload
        .motif_reserves
        .as_deref()
        .map(str::trim)
        .filter(|s| !s.is_empty())
        .map(str::to_string);

    let res = sqlx::query(
        "UPDATE AVIS_COMMISSION
         SET statutRelance = ?, dateRelancePrevue = ?, motifReserves = COALESCE(?, motifReserves)
         WHERE idAvis = ?",
    )
    .bind(&payload.statut_relance)
    .bind(payload.date_relance_prevue)
    .bind(&motif)
    .bind(id_avis)
    .execute(&state.db)
    .await?;

    if res.rows_affected() == 0 {
        return Err(AppError::NotFound(format!("Avis #{id_avis} introuvable.")));
    }

    let updated = sqlx::query_as::<_, AvisCommission>(
        "SELECT idAvis, organisme, datePassage, typeAvis, motifReserves,
                dateRelancePrevue, statutRelance, numDossierRokhas
         FROM AVIS_COMMISSION
         WHERE idAvis = ?",
    )
    .bind(id_avis)
    .fetch_one(&state.db)
    .await?;

    Ok(Json(updated))
}

async fn delete_avis(
    State(state): State<AppState>,
    auth: AuthUser,
    Path(id_avis): Path<i32>,
) -> AppResult<StatusCode> {
    auth.require_autorisations()?;

    let mut tx = state.db.begin().await?;

    let num_dossier: Option<String> = sqlx::query_scalar(
        "SELECT numDossierRokhas FROM AVIS_COMMISSION WHERE idAvis = ?",
    )
    .bind(id_avis)
    .fetch_optional(&mut *tx)
    .await?;

    let num_dossier = num_dossier
        .ok_or_else(|| AppError::NotFound(format!("Avis #{id_avis} introuvable.")))?;

    sqlx::query("DELETE FROM AVIS_COMMISSION WHERE idAvis = ?")
        .bind(id_avis)
        .execute(&mut *tx)
        .await?;

    resync_dossier_status(&mut tx, &num_dossier).await?;
    tx.commit().await?;

    Ok(StatusCode::NO_CONTENT)
}

#[cfg(test)]
mod tests {
    use super::*;
    use chrono::NaiveDate;

    fn mk_avis(id: i32, org: &str, day: u32, decision: &str) -> AvisCommission {
        AvisCommission {
            id_avis: id,
            organisme: org.to_string(),
            date_passage: NaiveDate::from_ymd_opt(2026, 6, day).unwrap(),
            type_avis: decision.to_string(),
            motif_reserves: None,
            date_relance_prevue: None,
            statut_relance: "Clôturé".to_string(),
            num_dossier_rokhas: "RKX-TEST".to_string(),
        }
    }

    #[test]
    fn favorable_commune_does_not_override_unresolved_agence_urbaine() {
        let avis = vec![
            mk_avis(1, "Agence Urbaine", 10, "Défavorable avec réserves"),
            mk_avis(2, "Commune", 15, "Favorable"),
        ];
        assert_eq!(compute_dossier_status(&avis), "En cours (Réserves)");
    }

    #[test]
    fn dossier_becomes_accorde_only_when_every_organism_latest_is_favorable() {
        let avis = vec![
            mk_avis(1, "Agence Urbaine", 10, "Défavorable avec réserves"),
            mk_avis(2, "Commune", 15, "Favorable"),
            mk_avis(3, "Agence Urbaine", 20, "Favorable"),
        ];
        assert_eq!(compute_dossier_status(&avis), "Accordé");
    }
}
