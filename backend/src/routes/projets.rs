use std::collections::HashMap;

use axum::{
    extract::{Path, State},
    http::StatusCode,
    routing::{get, put},
    Json, Router,
};
use chrono::Utc;
use rust_decimal::Decimal;

use crate::{
    auth::{AppState, AuthUser},
    error::{AppError, AppResult},
    models::{
        CreatePhaseInput, CreateProjetRequest, PhaseProjet, Projet, ProjetWithPhases,
        UpdatePhaseRequest, UpdateProjetRequest,
    },
};

const VALID_TYPES: &[&str] = &["Villa", "Immeuble", "Lotissement", "Équipement"];
const VALID_PROJECT_STATUSES: &[&str] = &["En cours", "En pause", "Livré", "Archivé"];
const VALID_PHASE_STATUSES: &[&str] = &["En attente", "En cours", "Validée"];

pub fn router() -> Router<AppState> {
    Router::new()
        .route("/projets", get(list_projets).post(create_projet))
        .route(
            "/projets/:code",
            get(get_projet).put(update_projet).delete(delete_projet),
        )
        .route("/phases/:id", put(update_phase))
}

fn default_standard_phases(montant_honoraires_ht: Decimal) -> Vec<CreatePhaseInput> {
    let specs: &[(&str, i8, i64)] = &[
        ("ESQ", 1, 10),
        ("APS", 2, 20),
        ("APD", 3, 25),
        ("PE", 4, 20),
        ("DCE", 5, 10),
        ("Chantier", 6, 15),
    ];

    let divisor = Decimal::from(900);
    let min_hours = Decimal::from(20);

    specs
        .iter()
        .map(|(code, ordre, pct)| {
            let pct_dec = Decimal::from(*pct);
            let hon_phase = (montant_honoraires_ht * pct_dec) / Decimal::from(100);
            let est_hours = (hon_phase / divisor).round();
            let budget = if est_hours < min_hours {
                min_hours
            } else {
                est_hours
            };
            CreatePhaseInput {
                code_phase: (*code).to_string(),
                ordre_phase: *ordre,
                pourcentage_honoraires: pct_dec,
                budget_heures: budget,
            }
        })
        .collect()
}

async fn verify_ona_architect(
    tx: &mut sqlx::Transaction<'_, sqlx::MySql>,
    matricule_architecte: &str,
) -> AppResult<()> {
    let ordre: Option<Option<String>> = sqlx::query_scalar(
        "SELECT numOrdreArchitecte FROM COLLABORATEUR WHERE matriculeCollab = ? AND actif = TRUE",
    )
    .bind(matricule_architecte)
    .fetch_optional(&mut **tx)
    .await?;

    match ordre {
        None => Err(AppError::BusinessRule(format!(
            "RG4 : le collaborateur {matricule_architecte} est introuvable ou inactif."
        ))),
        Some(None) => Err(AppError::BusinessRule(
            "RG4 (Loi 016-89) : le signataire d'un projet doit être un architecte inscrit à l'ONA (numOrdreArchitecte obligatoire)."
                .to_string(),
        )),
        Some(Some(ref s)) if s.trim().is_empty() => Err(AppError::BusinessRule(
            "RG4 (Loi 016-89) : le numéro d'inscription ONA de l'architecte signataire est vide."
                .to_string(),
        )),
        Some(Some(_)) => Ok(()),
    }
}

async fn list_projets(
    State(state): State<AppState>,
    _auth: AuthUser,
) -> AppResult<Json<Vec<ProjetWithPhases>>> {
    let projets = sqlx::query_as::<_, Projet>(
        "SELECT codeProjet, intituleProjet, typeProjet, dateDebut, dateFinPrevue,
                montantHonorairesHT, statutProjet, codeClient, titreFoncier, matriculeArchitecte
         FROM PROJET
         ORDER BY dateDebut DESC, codeProjet DESC",
    )
    .fetch_all(&state.db)
    .await?;

    let phases = sqlx::query_as::<_, PhaseProjet>(
        "SELECT idPhase, codePhase, ordrePhase, pourcentageHonoraires, budgetHeures,
                statutValidation, dateValidation, codeProjet
         FROM PHASE_PROJET
         ORDER BY codeProjet, ordrePhase ASC",
    )
    .fetch_all(&state.db)
    .await?;

    let mut phases_by_project: HashMap<String, Vec<PhaseProjet>> = HashMap::new();
    for ph in phases {
        phases_by_project
            .entry(ph.code_projet.clone())
            .or_default()
            .push(ph);
    }

    let result = projets
        .into_iter()
        .map(|projet| {
            let p_phases = phases_by_project
                .remove(&projet.code_projet)
                .unwrap_or_default();
            ProjetWithPhases {
                projet,
                phases: p_phases,
            }
        })
        .collect();

    Ok(Json(result))
}

async fn get_projet(
    State(state): State<AppState>,
    _auth: AuthUser,
    Path(code): Path<String>,
) -> AppResult<Json<ProjetWithPhases>> {
    let projet = sqlx::query_as::<_, Projet>(
        "SELECT codeProjet, intituleProjet, typeProjet, dateDebut, dateFinPrevue,
                montantHonorairesHT, statutProjet, codeClient, titreFoncier, matriculeArchitecte
         FROM PROJET
         WHERE codeProjet = ?",
    )
    .bind(&code)
    .fetch_one(&state.db)
    .await?;

    let phases = sqlx::query_as::<_, PhaseProjet>(
        "SELECT idPhase, codePhase, ordrePhase, pourcentageHonoraires, budgetHeures,
                statutValidation, dateValidation, codeProjet
         FROM PHASE_PROJET
         WHERE codeProjet = ?
         ORDER BY ordrePhase ASC",
    )
    .bind(&code)
    .fetch_all(&state.db)
    .await?;

    Ok(Json(ProjetWithPhases { projet, phases }))
}

async fn create_projet(
    State(state): State<AppState>,
    auth: AuthUser,
    Json(payload): Json<CreateProjetRequest>,
) -> AppResult<(StatusCode, Json<ProjetWithPhases>)> {
    auth.require_studies_manager()?;

    let code = payload.code_projet.trim().to_uppercase();
    if code.is_empty() || payload.intitule_projet.trim().is_empty() {
        return Err(AppError::BadRequest(
            "Le code projet et l'intitulé sont obligatoires.".to_string(),
        ));
    }

    if !VALID_TYPES.contains(&payload.type_projet.as_str()) {
        return Err(AppError::BadRequest(format!(
            "Type de projet invalide : {}",
            payload.type_projet
        )));
    }

    if payload.montant_honoraires_ht <= Decimal::ZERO {
        return Err(AppError::BusinessRule(
            "Le montant des honoraires HT doit être strictement positif.".to_string(),
        ));
    }

    if let Some(fin) = payload.date_fin_prevue {
        if fin < payload.date_debut {
            return Err(AppError::BusinessRule(
                "La date de fin prévue ne peut pas être antérieure à la date de début.".to_string(),
            ));
        }
    }

    let phases_input = payload
        .phases
        .unwrap_or_else(|| default_standard_phases(payload.montant_honoraires_ht));

    if phases_input.is_empty() {
        return Err(AppError::BusinessRule(
            "RG5 : tout projet doit comporter au moins une phase technique.".to_string(),
        ));
    }

    let pct_sum: Decimal = phases_input
        .iter()
        .map(|p| p.pourcentage_honoraires)
        .sum();
    if pct_sum != Decimal::from(100) {
        return Err(AppError::BusinessRule(format!(
            "RG5 : la somme des pourcentages d'honoraires des phases doit être égale à 100% (actuellement {pct_sum}%)."
        )));
    }

    let mut tx = state.db.begin().await?;

    // RG4 : vérifier que le signataire est inscrit à l'ONA
    verify_ona_architect(&mut tx, payload.matricule_architecte.trim()).await?;

    sqlx::query(
        "INSERT INTO PROJET (
            codeProjet, intituleProjet, typeProjet, dateDebut, dateFinPrevue,
            montantHonorairesHT, statutProjet, codeClient, titreFoncier, matriculeArchitecte
         ) VALUES (?, ?, ?, ?, ?, ?, 'En cours', ?, ?, ?)",
    )
    .bind(&code)
    .bind(payload.intitule_projet.trim())
    .bind(&payload.type_projet)
    .bind(payload.date_debut)
    .bind(payload.date_fin_prevue)
    .bind(payload.montant_honoraires_ht)
    .bind(payload.code_client.trim())
    .bind(payload.titre_foncier.trim())
    .bind(payload.matricule_architecte.trim())
    .execute(&mut *tx)
    .await?;

    for (idx, ph) in phases_input.iter().enumerate() {
        let initial_status = if idx == 0 { "En cours" } else { "En attente" };
        sqlx::query(
            "INSERT INTO PHASE_PROJET (
                codePhase, ordrePhase, pourcentageHonoraires, budgetHeures,
                statutValidation, dateValidation, codeProjet
             ) VALUES (?, ?, ?, ?, ?, NULL, ?)",
        )
        .bind(&ph.code_phase)
        .bind(ph.ordre_phase)
        .bind(ph.pourcentage_honoraires)
        .bind(ph.budget_heures)
        .bind(initial_status)
        .bind(&code)
        .execute(&mut *tx)
        .await?;
    }

    tx.commit().await?;

    let created = get_projet(State(state), auth, Path(code)).await?.0;
    Ok((StatusCode::CREATED, Json(created)))
}

async fn update_projet(
    State(state): State<AppState>,
    auth: AuthUser,
    Path(code): Path<String>,
    Json(payload): Json<UpdateProjetRequest>,
) -> AppResult<Json<ProjetWithPhases>> {
    auth.require_studies_manager()?;

    if !VALID_TYPES.contains(&payload.type_projet.as_str()) {
        return Err(AppError::BadRequest(format!(
            "Type de projet invalide : {}",
            payload.type_projet
        )));
    }

    if !VALID_PROJECT_STATUSES.contains(&payload.statut_projet.as_str()) {
        return Err(AppError::BadRequest(format!(
            "Statut de projet invalide : {}",
            payload.statut_projet
        )));
    }

    if payload.montant_honoraires_ht <= Decimal::ZERO {
        return Err(AppError::BusinessRule(
            "Le montant des honoraires HT doit être strictement positif.".to_string(),
        ));
    }

    if let Some(fin) = payload.date_fin_prevue {
        if fin < payload.date_debut {
            return Err(AppError::BusinessRule(
                "La date de fin prévue ne peut pas être antérieure à la date de début.".to_string(),
            ));
        }
    }

    let mut tx = state.db.begin().await?;
    verify_ona_architect(&mut tx, payload.matricule_architecte.trim()).await?;

    let res = sqlx::query(
        "UPDATE PROJET
         SET intituleProjet = ?, typeProjet = ?, dateDebut = ?, dateFinPrevue = ?,
             montantHonorairesHT = ?, statutProjet = ?, codeClient = ?,
             titreFoncier = ?, matriculeArchitecte = ?
         WHERE codeProjet = ?",
    )
    .bind(payload.intitule_projet.trim())
    .bind(&payload.type_projet)
    .bind(payload.date_debut)
    .bind(payload.date_fin_prevue)
    .bind(payload.montant_honoraires_ht)
    .bind(&payload.statut_projet)
    .bind(payload.code_client.trim())
    .bind(payload.titre_foncier.trim())
    .bind(payload.matricule_architecte.trim())
    .bind(&code)
    .execute(&mut *tx)
    .await?;

    if res.rows_affected() == 0 {
        return Err(AppError::NotFound(format!("Projet {code} introuvable.")));
    }

    tx.commit().await?;
    get_projet(State(state), auth, Path(code)).await
}

async fn delete_projet(
    State(state): State<AppState>,
    auth: AuthUser,
    Path(code): Path<String>,
) -> AppResult<StatusCode> {
    auth.require_direction()?;

    let mut tx = state.db.begin().await?;

    // Vérifier qu'aucune facture, intervention ou dossier Rokhas n'est rattaché avant suppression
    let has_interventions: i64 = sqlx::query_scalar(
        "SELECT COUNT(*) FROM INTERVENTION i
         JOIN PHASE_PROJET ph ON i.idPhase = ph.idPhase
         WHERE ph.codeProjet = ?",
    )
    .bind(&code)
    .fetch_one(&mut *tx)
    .await?;

    let has_factures: i64 = sqlx::query_scalar(
        "SELECT COUNT(*) FROM FACTURE f
         JOIN PHASE_PROJET ph ON f.idPhase = ph.idPhase
         WHERE ph.codeProjet = ?",
    )
    .bind(&code)
    .fetch_one(&mut *tx)
    .await?;

    let has_dossiers: i64 = sqlx::query_scalar(
        "SELECT COUNT(*) FROM DOSSIER_AUTORISATION WHERE codeProjet = ?",
    )
    .bind(&code)
    .fetch_one(&mut *tx)
    .await?;

    if has_interventions > 0 || has_factures > 0 || has_dossiers > 0 {
        return Err(AppError::Conflict(
            "Suppression refusée : ce projet possède déjà des imputations horaires, factures ou dossiers Rokhas. Passez son statut à 'Archivé' à la place."
                .to_string(),
        ));
    }

    sqlx::query("DELETE FROM PHASE_PROJET WHERE codeProjet = ?")
        .bind(&code)
        .execute(&mut *tx)
        .await?;

    let res = sqlx::query("DELETE FROM PROJET WHERE codeProjet = ?")
        .bind(&code)
        .execute(&mut *tx)
        .await?;

    if res.rows_affected() == 0 {
        return Err(AppError::NotFound(format!("Projet {code} introuvable.")));
    }

    tx.commit().await?;
    Ok(StatusCode::NO_CONTENT)
}

/// Met à jour une phase en appliquant strictement l'ordre séquentiel RG5 et la protection RG9.
async fn update_phase(
    State(state): State<AppState>,
    auth: AuthUser,
    Path(id_phase): Path<i32>,
    Json(payload): Json<UpdatePhaseRequest>,
) -> AppResult<Json<PhaseProjet>> {
    auth.require_studies_manager()?;

    if !VALID_PHASE_STATUSES.contains(&payload.statut_validation.as_str()) {
        return Err(AppError::BadRequest(format!(
            "Statut de validation invalide : {}",
            payload.statut_validation
        )));
    }

    if payload.budget_heures <= Decimal::ZERO {
        return Err(AppError::BusinessRule(
            "Le budget d'heures de la phase doit être strictement positif.".to_string(),
        ));
    }

    let mut tx = state.db.begin().await?;

    let current = sqlx::query_as::<_, PhaseProjet>(
        "SELECT idPhase, codePhase, ordrePhase, pourcentageHonoraires, budgetHeures,
                statutValidation, dateValidation, codeProjet
         FROM PHASE_PROJET
         WHERE idPhase = ?
         FOR UPDATE",
    )
    .bind(id_phase)
    .fetch_optional(&mut *tx)
    .await?
    .ok_or_else(|| AppError::NotFound(format!("Phase #{id_phase} introuvable.")))?;

    let all_phases = sqlx::query_as::<_, PhaseProjet>(
        "SELECT idPhase, codePhase, ordrePhase, pourcentageHonoraires, budgetHeures,
                statutValidation, dateValidation, codeProjet
         FROM PHASE_PROJET
         WHERE codeProjet = ?
         ORDER BY ordrePhase ASC",
    )
    .bind(&current.code_projet)
    .fetch_all(&mut *tx)
    .await?;

    // RG5 : garde séquentielle lors de la validation ou du passage en cours
    if payload.statut_validation == "Validée" {
        if let Some(unvalidated_prev) = all_phases
            .iter()
            .find(|p| p.ordre_phase < current.ordre_phase && p.statut_validation != "Validée")
        {
            return Err(AppError::BusinessRule(format!(
                "RG5 (ordre séquentiel) : impossible de valider la phase {} tant que la phase précédente {} n'est pas validée.",
                current.code_phase, unvalidated_prev.code_phase
            )));
        }
    }

    // Empêcher la dé-validation si la phase est déjà facturée (RG9) ou si une phase suivante est validée (RG5)
    if current.statut_validation == "Validée" && payload.statut_validation != "Validée" {
        let billed_count: i64 =
            sqlx::query_scalar("SELECT COUNT(*) FROM FACTURE WHERE idPhase = ?")
                .bind(id_phase)
                .fetch_one(&mut *tx)
                .await?;
        if billed_count > 0 {
            return Err(AppError::BusinessRule(
                "RG9 : impossible d'annuler la validation d'une phase ayant déjà généré une facture."
                    .to_string(),
            ));
        }

        if let Some(validated_next) = all_phases
            .iter()
            .find(|p| p.ordre_phase > current.ordre_phase && p.statut_validation == "Validée")
        {
            return Err(AppError::BusinessRule(format!(
                "RG5 : impossible de dé-valider {} car la phase suivante {} est déjà validée.",
                current.code_phase, validated_next.code_phase
            )));
        }
    }

    let next_pct = payload
        .pourcentage_honoraires
        .unwrap_or(current.pourcentage_honoraires);
    if next_pct <= Decimal::ZERO || next_pct > Decimal::from(100) {
        return Err(AppError::BusinessRule(
            "Le pourcentage d'honoraires d'une phase doit être compris entre 0 et 100%.".to_string(),
        ));
    }

    let next_date_val = if payload.statut_validation == "Validée" {
        Some(
            payload
                .date_validation
                .or(current.date_validation)
                .unwrap_or_else(|| Utc::now().date_naive()),
        )
    } else {
        None
    };

    sqlx::query(
        "UPDATE PHASE_PROJET
         SET budgetHeures = ?, pourcentageHonoraires = ?, statutValidation = ?, dateValidation = ?
         WHERE idPhase = ?",
    )
    .bind(payload.budget_heures)
    .bind(next_pct)
    .bind(&payload.statut_validation)
    .bind(next_date_val)
    .bind(id_phase)
    .execute(&mut *tx)
    .await?;

    // Avancement automatique : quand une phase est validée, la suivante passe de 'En attente' à 'En cours'
    if payload.statut_validation == "Validée" {
        if let Some(next_phase) = all_phases
            .iter()
            .find(|p| p.ordre_phase == current.ordre_phase + 1 && p.statut_validation == "En attente")
        {
            sqlx::query(
                "UPDATE PHASE_PROJET SET statutValidation = 'En cours' WHERE idPhase = ?",
            )
            .bind(next_phase.id_phase)
            .execute(&mut *tx)
            .await?;
        }
    }

    let updated = sqlx::query_as::<_, PhaseProjet>(
        "SELECT idPhase, codePhase, ordrePhase, pourcentageHonoraires, budgetHeures,
                statutValidation, dateValidation, codeProjet
         FROM PHASE_PROJET
         WHERE idPhase = ?",
    )
    .bind(id_phase)
    .fetch_one(&mut *tx)
    .await?;

    tx.commit().await?;
    Ok(Json(updated))
}
