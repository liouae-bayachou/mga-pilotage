use axum::{
    extract::State,
    routing::{get, post},
    Json, Router,
};

use crate::{
    auth::{create_jwt, hash_password, verify_password, AppState, AuthUser},
    error::{AppError, AppResult},
    models::{
        ChangePasswordRequest, Collaborateur, CollaborateurAuthRow, LoginRequest, LoginResponse,
    },
};

pub fn router() -> Router<AppState> {
    Router::new()
        .route("/auth/login", post(login))
        .route("/auth/me", get(me))
        .route("/auth/change-password", post(change_password))
}

async fn login(
    State(state): State<AppState>,
    Json(payload): Json<LoginRequest>,
) -> AppResult<Json<LoginResponse>> {
    let email = payload.email_pro.trim().to_lowercase();
    if email.is_empty() || payload.password.is_empty() {
        return Err(AppError::BadRequest(
            "Email professionnel et mot de passe requis.".to_string(),
        ));
    }

    state.login_limiter.check_allowed(&email)?;

    let row: Option<CollaborateurAuthRow> = sqlx::query_as(
        "SELECT matriculeCollab, nomCollab, prenomCollab, fonction, categorieRole,
                numOrdreArchitecte, tauxHoraireCout, emailPro, passwordHash, actif,
                codeDept, matriculeResponsable
         FROM COLLABORATEUR
         WHERE LOWER(emailPro) = ?",
    )
    .bind(&email)
    .fetch_optional(&state.db)
    .await?;

    let row = match row {
        Some(r) => r,
        None => {
            state.login_limiter.record_failure(&email);
            return Err(AppError::Unauthorized(
                "Identifiants incorrects (email ou mot de passe).".to_string(),
            ));
        }
    };

    if !row.actif {
        return Err(AppError::Forbidden(
            "Ce compte collaborateur est désactivé. Contactez la Direction.".to_string(),
        ));
    }

    if !verify_password(&payload.password, &row.password_hash)? {
        state.login_limiter.record_failure(&email);
        return Err(AppError::Unauthorized(
            "Identifiants incorrects (email ou mot de passe).".to_string(),
        ));
    }

    state.login_limiter.clear(&email);

    let auth_user = AuthUser {
        matricule_collab: row.matricule_collab.clone(),
        email_pro: row.email_pro.clone(),
        code_dept: row.code_dept.clone(),
        categorie_role: row.categorie_role.clone(),
        is_ona: row
            .num_ordre_architecte
            .as_deref()
            .map(|s| !s.trim().is_empty())
            .unwrap_or(false),
    };

    let token = create_jwt(&auth_user, &state.config)?;
    Ok(Json(LoginResponse {
        token,
        user: row.into(),
    }))
}

async fn me(
    State(state): State<AppState>,
    auth: AuthUser,
) -> AppResult<Json<Collaborateur>> {
    let user: Collaborateur = sqlx::query_as(
        "SELECT matriculeCollab, nomCollab, prenomCollab, fonction, categorieRole,
                numOrdreArchitecte, tauxHoraireCout, emailPro, actif,
                codeDept, matriculeResponsable
         FROM COLLABORATEUR
         WHERE matriculeCollab = ?",
    )
    .bind(&auth.matricule_collab)
    .fetch_one(&state.db)
    .await?;

    if !user.actif {
        return Err(AppError::Unauthorized(
            "Ce compte collaborateur est désactivé.".to_string(),
        ));
    }

    Ok(Json(user))
}

async fn change_password(
    State(state): State<AppState>,
    auth: AuthUser,
    Json(payload): Json<ChangePasswordRequest>,
) -> AppResult<Json<serde_json::Value>> {
    let current_hash: String = sqlx::query_scalar(
        "SELECT passwordHash FROM COLLABORATEUR WHERE matriculeCollab = ?",
    )
    .bind(&auth.matricule_collab)
    .fetch_one(&state.db)
    .await?;

    if !verify_password(&payload.current_password, &current_hash)? {
        return Err(AppError::Unauthorized(
            "Le mot de passe actuel est incorrect.".to_string(),
        ));
    }

    let new_hash = hash_password(&payload.new_password)?;
    sqlx::query("UPDATE COLLABORATEUR SET passwordHash = ? WHERE matriculeCollab = ?")
        .bind(new_hash)
        .bind(&auth.matricule_collab)
        .execute(&state.db)
        .await?;

    Ok(Json(serde_json::json!({
        "message": "Mot de passe mis à jour avec succès."
    })))
}
