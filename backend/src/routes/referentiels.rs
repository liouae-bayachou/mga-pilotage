use axum::{
    extract::{Path, Query, State},
    http::StatusCode,
    routing::{get, put},
    Json, Router,
};
use rust_decimal::Decimal;
use serde::Deserialize;

use crate::{
    auth::{hash_password, AppState, AuthUser},
    error::{AppError, AppResult},
    models::{
        Client, Collaborateur, CreateCollaborateurRequest, Departement, Terrain,
        UpdateClientRequest, UpdateCollaborateurRequest, UpdateDepartementRequest,
        UpdateTerrainRequest, UpsertDepartementRequest,
    },
};

const VALID_ROLES: &[&str] = &[
    "Architecte",
    "Direction",
    "Projeteur",
    "Dessinateur",
    "Autorisations",
    "Administratif",
];

const VALID_CLIENT_TYPES: &[&str] = &["Particulier", "Promoteur", "Organisme Public"];

#[derive(Deserialize)]
struct TerrainQuery {
    #[serde(rename = "titreFoncier")]
    titre_foncier: String,
}

pub fn router() -> Router<AppState> {
    Router::new()
        // Départements (RG3)
        .route("/departements", get(list_departements).post(create_departement))
        .route(
            "/departements/:code",
            put(update_departement).delete(delete_departement),
        )
        // Collaborateurs (RG3, RG4)
        .route("/collaborateurs", get(list_collaborateurs).post(create_collaborateur))
        .route(
            "/collaborateurs/:matricule",
            put(update_collaborateur).delete(delete_collaborateur),
        )
        // Clients (RG1)
        .route("/clients", get(list_clients).post(create_client))
        .route("/clients/:code", put(update_client).delete(delete_client))
        // Terrains (RG2) — query param pour gérer les '/' des Titres Fonciers (ex: TF-48210/R)
        .route("/terrains", get(list_terrains).post(create_terrain))
        .route(
            "/terrains/item",
            put(update_terrain).delete(delete_terrain),
        )
}

// ============================================================================
// DEPARTEMENT
// ============================================================================
async fn list_departements(
    State(state): State<AppState>,
    _auth: AuthUser,
) -> AppResult<Json<Vec<Departement>>> {
    let rows = sqlx::query_as::<_, Departement>(
        "SELECT codeDept, nomDept, responsablePole FROM DEPARTEMENT ORDER BY codeDept",
    )
    .fetch_all(&state.db)
    .await?;
    Ok(Json(rows))
}

async fn create_departement(
    State(state): State<AppState>,
    auth: AuthUser,
    Json(payload): Json<UpsertDepartementRequest>,
) -> AppResult<(StatusCode, Json<Departement>)> {
    auth.require_direction()?;
    let code = payload.code_dept.trim().to_uppercase();
    if code.is_empty() || payload.nom_dept.trim().is_empty() {
        return Err(AppError::BadRequest(
            "Le code et le nom du département sont obligatoires.".to_string(),
        ));
    }

    sqlx::query(
        "INSERT INTO DEPARTEMENT (codeDept, nomDept, responsablePole) VALUES (?, ?, ?)",
    )
    .bind(&code)
    .bind(payload.nom_dept.trim())
    .bind(payload.responsable_pole.trim())
    .execute(&state.db)
    .await?;

    Ok((
        StatusCode::CREATED,
        Json(Departement {
            code_dept: code,
            nom_dept: payload.nom_dept.trim().to_string(),
            responsable_pole: payload.responsable_pole.trim().to_string(),
        }),
    ))
}

async fn update_departement(
    State(state): State<AppState>,
    auth: AuthUser,
    Path(code): Path<String>,
    Json(payload): Json<UpdateDepartementRequest>,
) -> AppResult<Json<Departement>> {
    auth.require_direction()?;
    let res = sqlx::query(
        "UPDATE DEPARTEMENT SET nomDept = ?, responsablePole = ? WHERE codeDept = ?",
    )
    .bind(payload.nom_dept.trim())
    .bind(payload.responsable_pole.trim())
    .bind(&code)
    .execute(&state.db)
    .await?;

    if res.rows_affected() == 0 {
        return Err(AppError::NotFound(format!("Département {code} introuvable.")));
    }

    Ok(Json(Departement {
        code_dept: code,
        nom_dept: payload.nom_dept.trim().to_string(),
        responsable_pole: payload.responsable_pole.trim().to_string(),
    }))
}

async fn delete_departement(
    State(state): State<AppState>,
    auth: AuthUser,
    Path(code): Path<String>,
) -> AppResult<StatusCode> {
    auth.require_direction()?;
    let res = sqlx::query("DELETE FROM DEPARTEMENT WHERE codeDept = ?")
        .bind(&code)
        .execute(&state.db)
        .await?;

    if res.rows_affected() == 0 {
        return Err(AppError::NotFound(format!("Département {code} introuvable.")));
    }
    Ok(StatusCode::NO_CONTENT)
}

// ============================================================================
// COLLABORATEUR (RG3, RG4)
// ============================================================================
async fn list_collaborateurs(
    State(state): State<AppState>,
    _auth: AuthUser,
) -> AppResult<Json<Vec<Collaborateur>>> {
    let rows = sqlx::query_as::<_, Collaborateur>(
        "SELECT matriculeCollab, nomCollab, prenomCollab, fonction, categorieRole,
                numOrdreArchitecte, tauxHoraireCout, emailPro, actif,
                codeDept, matriculeResponsable
         FROM COLLABORATEUR
         ORDER BY matriculeCollab",
    )
    .fetch_all(&state.db)
    .await?;
    Ok(Json(rows))
}

async fn create_collaborateur(
    State(state): State<AppState>,
    auth: AuthUser,
    Json(payload): Json<CreateCollaborateurRequest>,
) -> AppResult<(StatusCode, Json<Collaborateur>)> {
    auth.require_direction()?;

    let matricule = payload.matricule_collab.trim().to_uppercase();
    if matricule.is_empty()
        || payload.nom_collab.trim().is_empty()
        || payload.prenom_collab.trim().is_empty()
        || payload.email_pro.trim().is_empty()
    {
        return Err(AppError::BadRequest(
            "Matricule, nom, prénom et email professionnel sont obligatoires.".to_string(),
        ));
    }

    if !VALID_ROLES.contains(&payload.categorie_role.as_str()) {
        return Err(AppError::BadRequest(format!(
            "Catégorie de rôle invalide : {}",
            payload.categorie_role
        )));
    }

    if payload.taux_horaire_cout <= Decimal::ZERO {
        return Err(AppError::BusinessRule(
            "Le taux horaire coût doit être strictement positif.".to_string(),
        ));
    }

    let resp = payload
        .matricule_responsable
        .as_deref()
        .map(str::trim)
        .filter(|s| !s.is_empty())
        .map(str::to_string);

    if resp.as_deref() == Some(matricule.as_str()) {
        return Err(AppError::BusinessRule(
            "RG3 : un collaborateur ne peut pas être son propre responsable hiérarchique."
                .to_string(),
        ));
    }

    let ordre = payload
        .num_ordre_architecte
        .as_deref()
        .map(str::trim)
        .filter(|s| !s.is_empty())
        .map(str::to_string);

    let pwd_hash = hash_password(&payload.password)?;

    sqlx::query(
        "INSERT INTO COLLABORATEUR (
            matriculeCollab, nomCollab, prenomCollab, fonction, categorieRole,
            numOrdreArchitecte, tauxHoraireCout, emailPro, passwordHash, actif,
            codeDept, matriculeResponsable
         ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, TRUE, ?, ?)",
    )
    .bind(&matricule)
    .bind(payload.nom_collab.trim())
    .bind(payload.prenom_collab.trim())
    .bind(payload.fonction.trim())
    .bind(&payload.categorie_role)
    .bind(&ordre)
    .bind(payload.taux_horaire_cout)
    .bind(payload.email_pro.trim().to_lowercase())
    .bind(&pwd_hash)
    .bind(payload.code_dept.trim())
    .bind(&resp)
    .execute(&state.db)
    .await?;

    let created = fetch_collaborateur(&state, &matricule).await?;
    Ok((StatusCode::CREATED, Json(created)))
}

async fn update_collaborateur(
    State(state): State<AppState>,
    auth: AuthUser,
    Path(matricule): Path<String>,
    Json(payload): Json<UpdateCollaborateurRequest>,
) -> AppResult<Json<Collaborateur>> {
    auth.require_direction()?;

    if !VALID_ROLES.contains(&payload.categorie_role.as_str()) {
        return Err(AppError::BadRequest(format!(
            "Catégorie de rôle invalide : {}",
            payload.categorie_role
        )));
    }

    if payload.taux_horaire_cout <= Decimal::ZERO {
        return Err(AppError::BusinessRule(
            "Le taux horaire coût doit être strictement positif.".to_string(),
        ));
    }

    let resp = payload
        .matricule_responsable
        .as_deref()
        .map(str::trim)
        .filter(|s| !s.is_empty())
        .map(str::to_string);

    if resp.as_deref() == Some(matricule.as_str()) {
        return Err(AppError::BusinessRule(
            "RG3 : un collaborateur ne peut pas être son propre responsable hiérarchique."
                .to_string(),
        ));
    }

    let ordre = payload
        .num_ordre_architecte
        .as_deref()
        .map(str::trim)
        .filter(|s| !s.is_empty())
        .map(str::to_string);

    // RG4 : impossible de retirer le n° ONA d'un architecte qui signe déjà des projets
    if ordre.is_none() {
        let signed_count: i64 = sqlx::query_scalar(
            "SELECT COUNT(*) FROM PROJET WHERE matriculeArchitecte = ?",
        )
        .bind(&matricule)
        .fetch_one(&state.db)
        .await?;

        if signed_count > 0 {
            return Err(AppError::BusinessRule(
                "RG4 : impossible de retirer le numéro ONA d'un architecte signataire de projets existants."
                    .to_string(),
            ));
        }
    }

    if let Some(ref raw_pwd) = payload.password {
        if !raw_pwd.is_empty() {
            let hashed = hash_password(raw_pwd)?;
            sqlx::query("UPDATE COLLABORATEUR SET passwordHash = ? WHERE matriculeCollab = ?")
                .bind(hashed)
                .bind(&matricule)
                .execute(&state.db)
                .await?;
        }
    }

    let res = sqlx::query(
        "UPDATE COLLABORATEUR
         SET nomCollab = ?, prenomCollab = ?, fonction = ?, categorieRole = ?,
             numOrdreArchitecte = ?, tauxHoraireCout = ?, emailPro = ?, actif = ?,
             codeDept = ?, matriculeResponsable = ?
         WHERE matriculeCollab = ?",
    )
    .bind(payload.nom_collab.trim())
    .bind(payload.prenom_collab.trim())
    .bind(payload.fonction.trim())
    .bind(&payload.categorie_role)
    .bind(&ordre)
    .bind(payload.taux_horaire_cout)
    .bind(payload.email_pro.trim().to_lowercase())
    .bind(payload.actif)
    .bind(payload.code_dept.trim())
    .bind(&resp)
    .bind(&matricule)
    .execute(&state.db)
    .await?;

    if res.rows_affected() == 0 {
        return Err(AppError::NotFound(format!(
            "Collaborateur {matricule} introuvable."
        )));
    }

    Ok(Json(fetch_collaborateur(&state, &matricule).await?))
}

async fn delete_collaborateur(
    State(state): State<AppState>,
    auth: AuthUser,
    Path(matricule): Path<String>,
) -> AppResult<StatusCode> {
    auth.require_direction()?;
    if auth.matricule_collab == matricule {
        return Err(AppError::BusinessRule(
            "Vous ne pouvez pas supprimer votre propre compte connecté.".to_string(),
        ));
    }

    let res = sqlx::query("DELETE FROM COLLABORATEUR WHERE matriculeCollab = ?")
        .bind(&matricule)
        .execute(&state.db)
        .await?;

    if res.rows_affected() == 0 {
        return Err(AppError::NotFound(format!(
            "Collaborateur {matricule} introuvable."
        )));
    }
    Ok(StatusCode::NO_CONTENT)
}

async fn fetch_collaborateur(state: &AppState, matricule: &str) -> AppResult<Collaborateur> {
    let row = sqlx::query_as::<_, Collaborateur>(
        "SELECT matriculeCollab, nomCollab, prenomCollab, fonction, categorieRole,
                numOrdreArchitecte, tauxHoraireCout, emailPro, actif,
                codeDept, matriculeResponsable
         FROM COLLABORATEUR
         WHERE matriculeCollab = ?",
    )
    .bind(matricule)
    .fetch_one(&state.db)
    .await?;
    Ok(row)
}

// ============================================================================
// CLIENT (RG1)
// ============================================================================
async fn list_clients(
    State(state): State<AppState>,
    _auth: AuthUser,
) -> AppResult<Json<Vec<Client>>> {
    let rows = sqlx::query_as::<_, Client>(
        "SELECT codeClient, nomRaisonSociale, typeClient, iceOuCin, telephone, adresseClient
         FROM CLIENT
         ORDER BY codeClient",
    )
    .fetch_all(&state.db)
    .await?;
    Ok(Json(rows))
}

async fn create_client(
    State(state): State<AppState>,
    _auth: AuthUser,
    Json(payload): Json<Client>,
) -> AppResult<(StatusCode, Json<Client>)> {
    let code = payload.code_client.trim().to_uppercase();
    if code.is_empty()
        || payload.nom_raison_sociale.trim().is_empty()
        || payload.ice_ou_cin.trim().is_empty()
    {
        return Err(AppError::BadRequest(
            "Code client, raison sociale/nom et ICE/CIN sont obligatoires.".to_string(),
        ));
    }

    if !VALID_CLIENT_TYPES.contains(&payload.type_client.as_str()) {
        return Err(AppError::BadRequest(format!(
            "Type de client invalide : {}",
            payload.type_client
        )));
    }

    sqlx::query(
        "INSERT INTO CLIENT (codeClient, nomRaisonSociale, typeClient, iceOuCin, telephone, adresseClient)
         VALUES (?, ?, ?, ?, ?, ?)",
    )
    .bind(&code)
    .bind(payload.nom_raison_sociale.trim())
    .bind(&payload.type_client)
    .bind(payload.ice_ou_cin.trim())
    .bind(payload.telephone.trim())
    .bind(payload.adresse_client.trim())
    .execute(&state.db)
    .await?;

    Ok((
        StatusCode::CREATED,
        Json(Client {
            code_client: code,
            nom_raison_sociale: payload.nom_raison_sociale.trim().to_string(),
            type_client: payload.type_client,
            ice_ou_cin: payload.ice_ou_cin.trim().to_string(),
            telephone: payload.telephone.trim().to_string(),
            adresse_client: payload.adresse_client.trim().to_string(),
        }),
    ))
}

async fn update_client(
    State(state): State<AppState>,
    _auth: AuthUser,
    Path(code): Path<String>,
    Json(payload): Json<UpdateClientRequest>,
) -> AppResult<Json<Client>> {
    if !VALID_CLIENT_TYPES.contains(&payload.type_client.as_str()) {
        return Err(AppError::BadRequest(format!(
            "Type de client invalide : {}",
            payload.type_client
        )));
    }

    let res = sqlx::query(
        "UPDATE CLIENT
         SET nomRaisonSociale = ?, typeClient = ?, iceOuCin = ?, telephone = ?, adresseClient = ?
         WHERE codeClient = ?",
    )
    .bind(payload.nom_raison_sociale.trim())
    .bind(&payload.type_client)
    .bind(payload.ice_ou_cin.trim())
    .bind(payload.telephone.trim())
    .bind(payload.adresse_client.trim())
    .bind(&code)
    .execute(&state.db)
    .await?;

    if res.rows_affected() == 0 {
        return Err(AppError::NotFound(format!("Client {code} introuvable.")));
    }

    Ok(Json(Client {
        code_client: code,
        nom_raison_sociale: payload.nom_raison_sociale.trim().to_string(),
        type_client: payload.type_client,
        ice_ou_cin: payload.ice_ou_cin.trim().to_string(),
        telephone: payload.telephone.trim().to_string(),
        adresse_client: payload.adresse_client.trim().to_string(),
    }))
}

async fn delete_client(
    State(state): State<AppState>,
    auth: AuthUser,
    Path(code): Path<String>,
) -> AppResult<StatusCode> {
    auth.require_direction()?;
    let res = sqlx::query("DELETE FROM CLIENT WHERE codeClient = ?")
        .bind(&code)
        .execute(&state.db)
        .await?;

    if res.rows_affected() == 0 {
        return Err(AppError::NotFound(format!("Client {code} introuvable.")));
    }
    Ok(StatusCode::NO_CONTENT)
}

// ============================================================================
// TERRAIN (RG2)
// ============================================================================
async fn list_terrains(
    State(state): State<AppState>,
    _auth: AuthUser,
) -> AppResult<Json<Vec<Terrain>>> {
    let rows = sqlx::query_as::<_, Terrain>(
        "SELECT titreFoncier, commune, zoneUrbanistique, superficieM2, adresseTerrain
         FROM TERRAIN
         ORDER BY titreFoncier",
    )
    .fetch_all(&state.db)
    .await?;
    Ok(Json(rows))
}

async fn create_terrain(
    State(state): State<AppState>,
    _auth: AuthUser,
    Json(payload): Json<Terrain>,
) -> AppResult<(StatusCode, Json<Terrain>)> {
    let tf = payload.titre_foncier.trim().to_uppercase();
    if tf.is_empty() || payload.commune.trim().is_empty() {
        return Err(AppError::BadRequest(
            "Le Titre Foncier / Réquisition et la commune sont obligatoires.".to_string(),
        ));
    }
    if payload.superficie_m2 <= Decimal::ZERO {
        return Err(AppError::BusinessRule(
            "RG2 : la superficie du terrain doit être strictement positive.".to_string(),
        ));
    }

    sqlx::query(
        "INSERT INTO TERRAIN (titreFoncier, commune, zoneUrbanistique, superficieM2, adresseTerrain)
         VALUES (?, ?, ?, ?, ?)",
    )
    .bind(&tf)
    .bind(payload.commune.trim())
    .bind(payload.zone_urbanistique.trim())
    .bind(payload.superficie_m2)
    .bind(payload.adresse_terrain.trim())
    .execute(&state.db)
    .await?;

    Ok((
        StatusCode::CREATED,
        Json(Terrain {
            titre_foncier: tf,
            commune: payload.commune.trim().to_string(),
            zone_urbanistique: payload.zone_urbanistique.trim().to_string(),
            superficie_m2: payload.superficie_m2,
            adresse_terrain: payload.adresse_terrain.trim().to_string(),
        }),
    ))
}

async fn update_terrain(
    State(state): State<AppState>,
    _auth: AuthUser,
    Query(query): Query<TerrainQuery>,
    Json(payload): Json<UpdateTerrainRequest>,
) -> AppResult<Json<Terrain>> {
    if payload.superficie_m2 <= Decimal::ZERO {
        return Err(AppError::BusinessRule(
            "RG2 : la superficie du terrain doit être strictement positive.".to_string(),
        ));
    }

    let tf = query.titre_foncier.trim();
    let res = sqlx::query(
        "UPDATE TERRAIN
         SET commune = ?, zoneUrbanistique = ?, superficieM2 = ?, adresseTerrain = ?
         WHERE titreFoncier = ?",
    )
    .bind(payload.commune.trim())
    .bind(payload.zone_urbanistique.trim())
    .bind(payload.superficie_m2)
    .bind(payload.adresse_terrain.trim())
    .bind(tf)
    .execute(&state.db)
    .await?;

    if res.rows_affected() == 0 {
        return Err(AppError::NotFound(format!("Terrain {tf} introuvable.")));
    }

    Ok(Json(Terrain {
        titre_foncier: tf.to_string(),
        commune: payload.commune.trim().to_string(),
        zone_urbanistique: payload.zone_urbanistique.trim().to_string(),
        superficie_m2: payload.superficie_m2,
        adresse_terrain: payload.adresse_terrain.trim().to_string(),
    }))
}

async fn delete_terrain(
    State(state): State<AppState>,
    auth: AuthUser,
    Query(query): Query<TerrainQuery>,
) -> AppResult<StatusCode> {
    auth.require_direction()?;
    let tf = query.titre_foncier.trim();
    let res = sqlx::query("DELETE FROM TERRAIN WHERE titreFoncier = ?")
        .bind(tf)
        .execute(&state.db)
        .await?;

    if res.rows_affected() == 0 {
        return Err(AppError::NotFound(format!("Terrain {tf} introuvable.")));
    }
    Ok(StatusCode::NO_CONTENT)
}
