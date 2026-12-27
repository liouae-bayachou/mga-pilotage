# MGA Pilotage — My Group Architecture SARL (Rabat)

Application de gestion opérationnelle et décisionnelle basée sur le modèle relationnel **MLD 3FN (11 tables)** pour **My Group Architecture SARL**.

## Stack Technique
- **Base de données** : MySQL 8.0 (strictement fidèle au MLD 3FN : `DEPARTEMENT`, `COLLABORATEUR`, `CLIENT`, `TERRAIN`, `PROJET`, `PHASE_PROJET`, `INTERVENTION`, `DOSSIER_AUTORISATION`, `AVIS_COMMISSION`, `FACTURE`, `REGLEMENT`)
- **Backend** : Rust (`axum`, `sqlx`, `rust_decimal`, `tokio`)
- **Frontend** : React + TypeScript + Vite

## Structure du Projet
```text
mga-pilotage/
├── db/           # Migrations SQL (DDL, contraintes RG1-RG10) & jeu d'essai canonique
├── backend/      # API REST Rust (Axum + SQLx MySQL + RBAC + règles métier)
└── frontend/     # Interface React/TypeScript (Vite)
```

## Feuille de Route
1. **Socle & Données fiables** : Schéma MySQL 8, migrations, jeu d'essai, API CRUD complète, validation RG1–RG10, authentification & RBAC.
2. **Pilotage & Décision** : Alertes décisionnelles (Rokhas >15j, RG9 phases non facturées, dépassements heures, créances >30j), KPIs et export PDF.
