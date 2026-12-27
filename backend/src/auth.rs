use std::{
    collections::HashMap,
    sync::{Arc, Mutex},
    time::{Duration as StdDuration, Instant},
};

use argon2::{
    password_hash::{rand_core::OsRng, PasswordHash, PasswordHasher, PasswordVerifier, SaltString},
    Argon2,
};
use axum::{
    async_trait,
    extract::FromRequestParts,
    http::{header, request::Parts},
};
use chrono::{Duration, Utc};
use jsonwebtoken::{decode, encode, DecodingKey, EncodingKey, Header, Validation};
use serde::{Deserialize, Serialize};
use sqlx::{FromRow, MySqlPool};

use crate::{config::Config, error::AppError};

/// Limiteur anti brute-force en mémoire pour `/api/auth/login`
#[derive(Clone, Debug)]
pub struct LoginRateLimiter {
    max_attempts: usize,
    window: StdDuration,
    attempts: Arc<Mutex<HashMap<String, Vec<Instant>>>>,
}

impl LoginRateLimiter {
    pub fn new(max_attempts: usize, window_secs: u64) -> Self {
        Self {
            max_attempts,
            window: StdDuration::from_secs(window_secs),
            attempts: Arc::new(Mutex::new(HashMap::new())),
        }
    }

    pub fn check_allowed(&self, key: &str) -> Result<(), AppError> {
        let now = Instant::now();
        let mut map = self
            .attempts
            .lock()
            .map_err(|_| AppError::Internal("Verrou rate limiter indisponible".to_string()))?;

        if let Some(list) = map.get_mut(key) {
            list.retain(|ts| now.duration_since(*ts) < self.window);
            if list.len() >= self.max_attempts {
                return Err(AppError::TooManyRequests(
                    "Trop de tentatives de connexion échouées. Réessayez dans quelques minutes."
                        .to_string(),
                ));
            }
        }
        Ok(())
    }

    pub fn record_failure(&self, key: &str) {
        if let Ok(mut map) = self.attempts.lock() {
            let now = Instant::now();
            let entry = map.entry(key.to_string()).or_default();
            entry.retain(|ts| now.duration_since(*ts) < self.window);
            entry.push(now);
        }
    }

    pub fn clear(&self, key: &str) {
        if let Ok(mut map) = self.attempts.lock() {
            map.remove(key);
        }
    }
}

#[derive(Clone)]
pub struct AppState {
    pub db: MySqlPool,
    pub config: Arc<Config>,
    pub login_limiter: LoginRateLimiter,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct Claims {
    pub sub: String,
    pub email: String,
    pub dept: String,
    pub role: String,
    pub is_ona: bool,
    pub exp: usize,
    pub iat: usize,
}

#[derive(Debug, Clone)]
pub struct AuthUser {
    pub matricule_collab: String,
    pub email_pro: String,
    pub code_dept: String,
    pub categorie_role: String,
    pub is_ona: bool,
}

#[derive(Debug, FromRow)]
struct LiveUserStatusRow {
    #[sqlx(rename = "emailPro")]
    email_pro: String,
    #[sqlx(rename = "codeDept")]
    code_dept: String,
    #[sqlx(rename = "categorieRole")]
    categorie_role: String,
    #[sqlx(rename = "numOrdreArchitecte")]
    num_ordre_architecte: Option<String>,
    actif: bool,
}

impl AuthUser {
    /// Direction & Architectes Associés (pôle DIR)
    pub fn is_direction(&self) -> bool {
        self.code_dept == "DIR" || self.categorie_role == "Direction"
    }

    /// Direction ou Chef d'Agence / Architecte ONA du pôle Études
    pub fn can_manage_studies(&self) -> bool {
        self.is_direction() || (self.code_dept == "ETU" && self.is_ona)
    }

    /// Direction ou Pôle Autorisations (Rokhas & Commissions)
    pub fn can_manage_autorisations(&self) -> bool {
        self.is_direction() || self.code_dept == "AUT" || self.categorie_role == "Autorisations"
    }

    /// Direction ou Pôle Administratif & Financier (Factures & Règlements)
    pub fn can_manage_finance(&self) -> bool {
        self.is_direction() || self.code_dept == "ADM" || self.categorie_role == "Administratif"
    }

    /// Peuvent créer/modifier Clients & Terrains (bloque Projeteurs/Dessinateurs juniors)
    pub fn can_manage_referentiels(&self) -> bool {
        self.is_direction()
            || self.can_manage_studies()
            || self.can_manage_autorisations()
            || self.can_manage_finance()
    }

    /// Peuvent consulter les coûts salariaux horaires des collègues
    pub fn can_view_salary_rates(&self) -> bool {
        self.is_direction() || self.can_manage_studies() || self.can_manage_finance()
    }

    pub fn require_direction(&self) -> Result<(), AppError> {
        if self.is_direction() {
            Ok(())
        } else {
            Err(AppError::Forbidden(
                "Action réservée à la Direction (Associés / Pôle DIR).".to_string(),
            ))
        }
    }

    pub fn require_studies_manager(&self) -> Result<(), AppError> {
        if self.can_manage_studies() {
            Ok(())
        } else {
            Err(AppError::Forbidden(
                "Action réservée à la Direction ou à la Chef d'Agence / Architecte responsable."
                    .to_string(),
            ))
        }
    }

    pub fn require_autorisations(&self) -> Result<(), AppError> {
        if self.can_manage_autorisations() {
            Ok(())
        } else {
            Err(AppError::Forbidden(
                "Action réservée au Pôle Autorisations ou à la Direction.".to_string(),
            ))
        }
    }

    pub fn require_finance(&self) -> Result<(), AppError> {
        if self.can_manage_finance() {
            Ok(())
        } else {
            Err(AppError::Forbidden(
                "Action réservée au Pôle Administratif & Financier ou à la Direction.".to_string(),
            ))
        }
    }

    pub fn require_referentiels_write(&self) -> Result<(), AppError> {
        if self.can_manage_referentiels() {
            Ok(())
        } else {
            Err(AppError::Forbidden(
                "Modification des référentiels Clients/Terrains réservée aux responsables de pôles et à la Direction."
                    .to_string(),
            ))
        }
    }
}

pub fn hash_password(plain: &str) -> Result<String, AppError> {
    if plain.len() < 8 {
        return Err(AppError::BadRequest(
            "Le mot de passe doit contenir au moins 8 caractères.".to_string(),
        ));
    }
    let salt = SaltString::generate(&mut OsRng);
    let argon2 = Argon2::default();
    argon2
        .hash_password(plain.as_bytes(), &salt)
        .map(|h| h.to_string())
        .map_err(|e| AppError::Internal(format!("Échec hachage Argon2 : {e}")))
}

pub fn verify_password(plain: &str, hash: &str) -> Result<bool, AppError> {
    let parsed = PasswordHash::new(hash)
        .map_err(|e| AppError::Internal(format!("Format de hash invalide : {e}")))?;
    Ok(Argon2::default()
        .verify_password(plain.as_bytes(), &parsed)
        .is_ok())
}

pub fn create_jwt(user: &AuthUser, config: &Config) -> Result<String, AppError> {
    let now = Utc::now();
    let exp = now + Duration::hours(config.jwt_expiration_hours);
    let claims = Claims {
        sub: user.matricule_collab.clone(),
        email: user.email_pro.clone(),
        dept: user.code_dept.clone(),
        role: user.categorie_role.clone(),
        is_ona: user.is_ona,
        iat: now.timestamp() as usize,
        exp: exp.timestamp() as usize,
    };

    encode(
        &Header::default(),
        &claims,
        &EncodingKey::from_secret(config.jwt_secret.as_bytes()),
    )
    .map_err(|e| AppError::Internal(format!("Échec génération JWT : {e}")))
}

pub fn decode_jwt(token: &str, config: &Config) -> Result<Claims, AppError> {
    let data = decode::<Claims>(
        token,
        &DecodingKey::from_secret(config.jwt_secret.as_bytes()),
        &Validation::default(),
    )
    .map_err(|_| AppError::Unauthorized("Session expirée ou jeton invalide.".to_string()))?;

    Ok(data.claims)
}

#[async_trait]
impl FromRequestParts<AppState> for AuthUser {
    type Rejection = AppError;

    async fn from_request_parts(
        parts: &mut Parts,
        state: &AppState,
    ) -> Result<Self, Self::Rejection> {
        let auth_header = parts
            .headers
            .get(header::AUTHORIZATION)
            .and_then(|v| v.to_str().ok())
            .ok_or_else(|| {
                AppError::Unauthorized("En-tête Authorization Bearer manquant.".to_string())
            })?;

        let token = auth_header.strip_prefix("Bearer ").ok_or_else(|| {
            AppError::Unauthorized("Format Authorization invalide (Bearer attendu).".to_string())
        })?;

        let claims = decode_jwt(token, &state.config)?;

        // Vérification temps réel en base : révocation immédiate si compte désactivé ou rôle modifié
        let live: Option<LiveUserStatusRow> = sqlx::query_as(
            "SELECT emailPro, codeDept, categorieRole, numOrdreArchitecte, actif
             FROM COLLABORATEUR
             WHERE matriculeCollab = ?",
        )
        .bind(&claims.sub)
        .fetch_optional(&state.db)
        .await?;

        let live = live.ok_or_else(|| {
            AppError::Unauthorized("Compte collaborateur introuvable.".to_string())
        })?;

        if !live.actif {
            return Err(AppError::Unauthorized(
                "Votre compte a été désactivé. Session révoquée.".to_string(),
            ));
        }

        Ok(AuthUser {
            matricule_collab: claims.sub,
            email_pro: live.email_pro,
            code_dept: live.code_dept,
            categorie_role: live.categorie_role,
            is_ona: live
                .num_ordre_architecte
                .as_deref()
                .map(|s| !s.trim().is_empty())
                .unwrap_or(false),
        })
    }
}

/// Convertit les mots de passe marqués `BOOTSTRAP:<plain>` en vrais hashs Argon2id au démarrage.
pub async fn finalize_bootstrap_passwords(db: &MySqlPool) -> Result<(), AppError> {
    let rows: Vec<(String, String)> = sqlx::query_as(
        "SELECT matriculeCollab, passwordHash FROM COLLABORATEUR WHERE passwordHash LIKE 'BOOTSTRAP:%'",
    )
    .fetch_all(db)
    .await?;

    for (matricule, raw) in rows {
        if let Some(plain) = raw.strip_prefix("BOOTSTRAP:") {
            let hashed = hash_password(plain)?;
            sqlx::query("UPDATE COLLABORATEUR SET passwordHash = ? WHERE matriculeCollab = ?")
                .bind(hashed)
                .bind(&matricule)
                .execute(db)
                .await?;
            tracing::info!("Mot de passe bootstrap sécurisé (Argon2id) pour {matricule}");
        }
    }

    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn rate_limiter_blocks_after_max_attempts_and_clears() {
        let limiter = LoginRateLimiter::new(3, 60);
        assert!(limiter.check_allowed("user@mga.ma").is_ok());
        limiter.record_failure("user@mga.ma");
        limiter.record_failure("user@mga.ma");
        assert!(limiter.check_allowed("user@mga.ma").is_ok());
        limiter.record_failure("user@mga.ma");
        assert!(matches!(
            limiter.check_allowed("user@mga.ma"),
            Err(AppError::TooManyRequests(_))
        ));
        limiter.clear("user@mga.ma");
        assert!(limiter.check_allowed("user@mga.ma").is_ok());
    }
}
