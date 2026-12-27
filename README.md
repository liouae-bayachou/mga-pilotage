# MGA Pilotage — My Group Architecture SARL (Rabat)

Application web de gestion opérationnelle basée sur le modèle relationnel **MLD 3FN (11 tables)** pour **My Group Architecture SARL**.

La base démarre **vierge de toute donnée fictive métier** (aucun client, terrain, projet ou facture d'exemple pré-rempli) : seuls les 4 départements structurels et un compte administrateur/architecte bootstrap sont créés pour permettre la première connexion et la saisie immédiate de vos données réelles.

## Documentation
- **Rapport du projet (Étude, RG1–RG10, UML, MLD 3FN & SQL)** : [`docs/Rapport_Projet_BDD_My_Group_Architecture_SARL.pdf`](docs/Rapport_Projet_BDD_My_Group_Architecture_SARL.pdf)

## Stack Technique
- **Base de données** : MySQL 8.0 (strictement fidèle au MLD 3FN : `DEPARTEMENT`, `COLLABORATEUR`, `CLIENT`, `TERRAIN`, `PROJET`, `PHASE_PROJET`, `INTERVENTION`, `DOSSIER_AUTORISATION`, `AVIS_COMMISSION`, `FACTURE`, `REGLEMENT`)
- **Backend** : Rust (`axum`, `sqlx`, `rust_decimal`, `argon2`, `jsonwebtoken`)
- **Frontend** : React 18 + TypeScript + Vite

## Règles de Gestion Appliquées (RG1–RG10)
- **RG1–RG2** : Référentiels uniques Clients (ICE/CIN unique) et Terrains (Titre Foncier / Réquisition).
- **RG3–RG4** : Hiérarchie interne réflexive, comptes collaborateurs Argon2id + JWT RBAC, et obligation légale **Loi 016-89** (architecte inscrit à l'ONA vérifié en Rust **et** par trigger MySQL `BEFORE INSERT/UPDATE`).
- **RG5** : Génération transactionnelle des 6 phases normées (`ESQ 10% → APS 20% → APD 25% → PE 20% → DCE 10% → Chantier 15%`) et garde de validation séquentielle.
- **RG6** : Clé primaire composite `(matriculeCollab, idPhase, dateIntervention)` et validation réservée à la Chef d'Agence / Direction.
- **RG7–RG8** : Suivi des dossiers Rokhas et recalcul multi-organismes du statut global sur le dernier avis de chaque organisme.
- **RG9–RG10** : Facturation strictement verrouillée aux phases `Validée`, calcul TTC exact en virgule fixe (`rust_decimal`), et encaissement transactionnel (`SELECT ... FOR UPDATE`) avec resynchronisation automatique du statut (`Impayée` / `Partielle` / `Payée`).

---

## Démarrage Local

### 1. Configuration `.env`
```bash
cp .env.example .env
```

### 2. Base de données MySQL 8.0
**Option A — Avec Docker :**
```bash
docker compose up -d
```

**Option B — Avec MySQL installé localement (ex : Homebrew macOS) :**
```bash
brew services start mysql
mysql -u root < db/migrations/001_init_schema.sql
mysql -u root < db/migrations/002_bootstrap.sql
```
*(Adaptez `DATABASE_URL` dans `.env` à votre utilisateur MySQL local, ex : `mysql://root@127.0.0.1:3306/my_group_architecture`.)*

### 3. Backend Rust (`axum` + `sqlx`)
```bash
cd backend
cargo test
cargo run
```
L'API démarre sur `http://127.0.0.1:8080/api` (healthcheck : `GET /api/health`).
Au premier démarrage, le mot de passe du compte bootstrap est automatiquement converti en hash **Argon2id** salé.

### 4. Frontend React + TypeScript (Vite)
```bash
cd frontend
npm install
npm run dev
```
Ouvrez `http://localhost:5173`.

### Première Connexion
- **Email** : `admin@mygrouparchitecture.ma`
- **Mot de passe initial** : `MgaAdmin2026!` *(modifiable immédiatement depuis le bouton « Mot de passe » en bas de la barre latérale)*
