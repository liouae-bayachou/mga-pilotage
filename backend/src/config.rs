use std::env;

const EXAMPLE_JWT_SECRET: &str = "change-this-to-a-long-random-secret-in-production-mga-2026";

#[derive(Clone, Debug)]
pub struct Config {
    pub database_url: String,
    pub server_host: String,
    pub server_port: u16,
    pub jwt_secret: String,
    pub jwt_expiration_hours: i64,
    pub cors_origin: String,
}

impl Config {
    pub fn from_env() -> Result<Self, String> {
        let database_url = env::var("DATABASE_URL")
            .map_err(|_| "DATABASE_URL manquant dans l'environnement (.env)".to_string())?;
        let server_host = env::var("SERVER_HOST").unwrap_or_else(|_| "127.0.0.1".to_string());
        let server_port = env::var("SERVER_PORT")
            .unwrap_or_else(|_| "8080".to_string())
            .parse::<u16>()
            .map_err(|_| "SERVER_PORT invalide".to_string())?;
        let jwt_secret = env::var("JWT_SECRET")
            .map_err(|_| "JWT_SECRET manquant dans l'environnement (.env)".to_string())?;

        if jwt_secret.trim().len() < 32 {
            return Err(
                "JWT_SECRET trop court : il doit contenir au moins 32 caractères.".to_string(),
            );
        }
        if jwt_secret == EXAMPLE_JWT_SECRET {
            tracing::warn!(
                "SÉCURITÉ : JWT_SECRET utilise la valeur d'exemple de .env.example. Remplacez-la avant tout déploiement en production."
            );
        }

        let jwt_expiration_hours = env::var("JWT_EXPIRATION_HOURS")
            .unwrap_or_else(|_| "12".to_string())
            .parse::<i64>()
            .unwrap_or(12)
            .clamp(1, 24);
        let cors_origin =
            env::var("CORS_ORIGIN").unwrap_or_else(|_| "http://localhost:5173".to_string());

        Ok(Self {
            database_url,
            server_host,
            server_port,
            jwt_secret,
            jwt_expiration_hours,
            cors_origin,
        })
    }
}
