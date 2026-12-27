# MGA Pilotage — My Group Architecture SARL (Rabat)

Application web full-stack de **pilotage opérationnel et financier** conçue autour d'une base de données relationnelle **MySQL 8.0 normalisée en 3FN (11 tables)** pour le cabinet **My Group Architecture SARL** (Rabat, Maroc).

> **Cadre académique** : Projet de fin de semestre — Module *Bases de Données Relationnelles* (**Groupe ISCAE**), encadré par **Pr. Mohamed Jaouad El Qasmi** et **Adam Ratbi**, réalisé par **Liouae El Hamd Bayachou** & **Reda Chiboub**.

---

## Documentation du Projet

- **Rapport complet (PDF)** : [`docs/Rapport_Projet_BDD_My_Group_Architecture_SARL.pdf`](docs/Rapport_Projet_BDD_My_Group_Architecture_SARL.pdf) — *Étude terrain, organisation du cabinet, catalogue RG1–RG10, Diagramme de classes UML, MLD 3FN (Gilles Roy) et requêtes SQL.*

---

## 1. Présentation du Projet

### Problématique métier
Fondé en 2009 à Rabat, **My Group Architecture SARL** gère des villas, immeubles, lotissements et équipements publics. L'audit terrain a mis en évidence un fonctionnement en silos entre trois pôles :
1. **Études & Réalisation** : absence de consolidation analytique des heures imputées par collaborateur et par phase.
2. **Autorisations (Circuit Rokhas)** : suivi isolé des permis de construire, passages en commissions (Agence Urbaine, Commune, Protection Civile) et relances.
3. **Administratif & Financier** : décalage entre la validation technique d'une phase architecturale et l'émission des factures d'honoraires, et suivi fragmenté des encaissements partiels.

### Solution apportée
**MGA Pilotage** remplace ces fichiers dispersés par un **référentiel relationnel unique en 3FN** qui relie le Maître d'Ouvrage, l'assiette foncière (*Titre Foncier*), l'architecte signataire inscrit à l'ONA (**Loi 016-89**), les 6 phases architecturales normées, les imputations horaires, les dossiers Rokhas et la facturation.

> **Choix de conception — Base propre prête à l'emploi** : la base démarre **sans aucune donnée métier fictive** (zéro faux client, projet ou facture pré-rempli). Seuls les **4 départements structurels** et un **compte administrateur/architecte initial** sont créés au bootstrap pour permettre une saisie réelle immédiate.

---

## 2. Modèle Relationnel (MLD 3FN — 11 Tables) & Règles RG1–RG10

Le schéma physique [`db/migrations/001_init_schema.sql`](db/migrations/001_init_schema.sql) implémente strictement les **11 tables du MLD 3FN** avec contraintes `PRIMARY KEY`, `FOREIGN KEY` (`ON DELETE RESTRICT`), `ENUM`, `CHECK`, **triggers RG4** et **5 vues SQL décisionnelles**.

| # | Table | Clé Primaire (PK) | Clés Étrangères (FK) | Règle(s) | Rôle métier |
|---|---|---|---|---|---|
| 1 | `DEPARTEMENT` | `codeDept` | — | **RG3** | Pôles du cabinet (`DIR`, `ETU`, `AUT`, `ADM`) |
| 2 | `COLLABORATEUR` | `matriculeCollab` | `codeDept`, `matriculeResponsable` *(réflexive)* | **RG3 · RG4** | Équipe, hiérarchie, habilitation ONA, taux horaire et compte d'accès |
| 3 | `CLIENT` | `codeClient` | — | **RG1** | Maîtres d'Ouvrage (Particulier, Promoteur, Organisme Public ; `iceOuCin` unique) |
| 4 | `TERRAIN` | `titreFoncier` | — | **RG2** | Assiettes foncières (Titre Foncier / Réquisition, commune, zone, superficie) |
| 5 | `PROJET` | `codeProjet` | `codeClient`, `titreFoncier`, `matriculeArchitecte` | **RG1 · RG2 · RG4** | Projets architecturaux signés par un architecte inscrit à l'ONA |
| 6 | `PHASE_PROJET` | `idPhase` | `codeProjet` | **RG5** | 6 phases séquentielles (`ESQ` 10%, `APS` 20%, `APD` 25%, `PE` 20%, `DCE` 10%, `Chantier` 15%) |
| 7 | `INTERVENTION` | `(matriculeCollab, idPhase, dateIntervention)` | `matriculeCollab`, `idPhase` | **RG6** | Classe d'association : imputation horaire + validation Chef d'Agence |
| 8 | `DOSSIER_AUTORISATION` | `numDossierRokhas` | `codeProjet`, `matriculeSuivi` | **RG7** | Dossiers réglementaires déposés sur le guichet unique Rokhas |
| 9 | `AVIS_COMMISSION` | `idAvis` | `numDossierRokhas` | **RG8** | Historique des passages en commissions, réserves et relances |
| 10 | `FACTURE` | `numFacture` | `idPhase` | **RG9** | Factures d'honoraires (HT, TVA, retenue de garantie, Net TTC) liées à une phase |
| 11 | `REGLEMENT` | `numReglement` | `numFacture` | **RG10** | Encaissements clients (multi-versements par facture) |

### Garanties techniques appliquées (MySQL + Backend Rust)
- **RG3 (Hiérarchie sans cycle)** : détection complète des boucles hiérarchiques (`A → B → C → A`) lors de la création/modification d'un collaborateur.
- **RG4 (Loi 016-89 / ONA)** : double verrouillage (trigger MySQL `trg_projet_rg4_insert` / `trg_projet_rg4_update` **+** vérification Rust) imposant un `numOrdreArchitecte` non nul sur tout signataire de projet.
- **RG5 (Ordre séquentiel & somme 100%)** : création transactionnelle des 6 phases à la création d'un projet ; impossible de valider la phase *N* si la phase *N−1* n'est pas `Validée` ; avancement automatique de la phase suivante en `En cours` ; protection de la somme à 100%.
- **RG6 (Validation analytique)** : clé primaire composite respectée, modification bloquée après validation Chef d'Agence (sauf responsable Études/Direction).
- **RG8 (Multi-commissions Rokhas)** : recalcul du `statutGlobal` sur le **dernier avis de chaque organisme** — un avis `Favorable` isolé ne masque jamais les réserves ouvertes d'un autre organisme ; le passage automatique à `Accordé` exige un avis `Favorable` des 3 commissions principales (`Agence Urbaine`, `Commune`, `Protection Civile`) tout en préservant un statut explicite `Refusé`.
- **RG9 (Couplage strict Phase → Facture & anti sur-facturation)** : impossible de facturer une phase non `Validée`, calcul exact en virgule fixe (`rust_decimal`), plafond transactionnel (`SELECT ... FOR UPDATE`) empêchant de dépasser les honoraires HT de la phase, et édition autorisée sur facture encore `Impayée`.
- **RG10 (Multi-règlements transactionnels)** : blocage de tout dépassement du reste à encaisser et synchronisation atomique de `FACTURE.statutPaiement` (`Impayée` → `Partielle` → `Payée`).

### Vues SQL décisionnelles intégrées
- `v_dossiers_bloques_rokhas` (R1) — Dossiers en réserves non clôturés depuis > 15 jours.
- `v_phases_validees_non_facturees` (R2) — Phases validées sans facture émise.
- `v_rentabilite_phase` (R3) — Heures réelles, coût salarial et marge HT par phase.
- `v_reste_a_encaisser_client` (R4) — Reste à encaisser par Maître d'Ouvrage (règlements agrégés par facture avant jointure : **zéro fan-out**).
- `v_portefeuille_architectes` (R5) — Projets actifs, surface foncière et honoraires sous signature par architecte ONA.

---

## 3. Architecture Technique & Contrôle d'Accès (RBAC)

### Stack
- **Base de données** : MySQL 8.0 (`InnoDB`, `utf8mb4_unicode_ci`)
- **Backend ("moteur métier")** : **Rust** (`axum 0.7`, `sqlx 0.8`, `rust_decimal`, `argon2`, `jsonwebtoken`, `tokio`)
- **Frontend** : **React 18 + TypeScript + Vite 5** (`lucide-react`, routage History API natif)

### Structure du dépôt
```text
mga-pilotage/
├── db/migrations/
│   ├── 001_init_schema.sql      # 11 tables 3FN, contraintes, triggers RG4 et 5 vues SQL
│   └── 002_bootstrap.sql        # 4 départements structurels + 1 compte admin initial
├── backend/
│   ├── Cargo.toml
│   ├── Dockerfile               # Build multi-stage Rust -> image Debian minimale
│   └── src/
│       ├── main.rs              # Démarrage Axum, pool MySQL (retry), CORS multi-origines
│       ├── config.rs            # Lecture .env + contrôle de robustesse JWT_SECRET
│       ├── auth.rs              # Argon2id, JWT, vérification live actif/rôle, rate limiter login
│       ├── error.rs             # Mapping erreurs métier / MySQL -> statuts HTTP JSON
│       ├── models.rs            # Modèles typés des 11 tables + DTOs
│       └── routes/              # auth, referentiels, projets, interventions, autorisations, facturation, summary
├── frontend/
│   ├── package.json
│   ├── Dockerfile               # Build Vite/TS -> Nginx statique + proxy /api
│   ├── nginx.conf               # Proxy /api -> backend:8080 + fallback SPA
│   └── src/
│       ├── api/client.ts        # Client REST typé (routes slash-safe + déconnexion auto sur 401)
│       ├── context/AuthContext.tsx
│       ├── components/          # Layout, Modal, ConfirmModal, Toast, EmptyState
│       └── pages/               # Login, Overview, Referentiels, Projets, Interventions, Autorisations, Facturation
├── docs/
│   └── Rapport_Projet_BDD_My_Group_Architecture_SARL.pdf
├── docker-compose.yml           # Stack complète : MySQL 8 + Backend Rust + Frontend Nginx + Adminer
├── .env.example                 # Modèle de configuration (sans secret réel)
└── LICENSE                      # Licence MIT
```

### Matrice des Permissions (RBAC)
Chaque requête API vérifie le JWT **et** l'état actif/rôle en direct dans MySQL (la désactivation d'un compte révoque l'accès immédiatement).

| Module / Action | Direction (`DIR`) | Chef d'Agence / Arch. ONA (`ETU`) | Autorisations (`AUT`) | Admin & Finance (`ADM`) | Projeteur / Dessinateur |
|---|:---:|:---:|:---:|:---:|:---:|
| Départements & Collaborateurs (écriture) | Oui | — | — | — | — |
| Voir les taux horaires salariaux des collègues | Oui | Oui | — | Oui | Son propre taux uniquement |
| Clients & Terrains (création / édition) | Oui | Oui | Oui | Oui | Lecture seule |
| Projets & Validation des Phases (RG5) | Oui | Oui | Lecture | Lecture | Lecture |
| Imputer ses propres heures (RG6) | Oui | Oui | Oui | Oui | Oui |
| Valider les heures de l'équipe (RG6) | Oui | Oui | — | — | — |
| Dossiers Rokhas & Avis Commissions (RG7–RG8) | Oui | Lecture | Oui | Lecture | Lecture |
| Factures, Règlements & CA global (RG9–RG10) | Oui | — | — | Oui | Masqué |
| Suppressions critiques (Projets, Factures, Clients…) | Oui | — | — | — | — |

---

## 4. Fonctionnement de l'Application (Guide Utilisateur)

Une fois connecté, l'application suit le **cycle de vie réel d'un projet architectural** :

1. **Vue d'ensemble (`/overview`)** :
   - Affiche la **volumétrie temps réel des 11 tables MySQL**, les compteurs opérationnels et une **checklist de démarrage** qui guide la saisie des premières données réelles.
2. **Référentiels & Équipe (`/referentiels`)** :
   - **Équipe & ONA** : ajoutez vos associés (avec leur numéro `ONA-...`), votre Chef d'Agence, votre chargé d'autorisations, votre équipe études et votre pôle administratif. Chaque collaborateur reçoit son propre email/mot de passe et son rôle RBAC.
   - **Clients (RG1)** : enregistrez vos Maîtres d'Ouvrage (Particulier, Promoteur, Organisme Public) avec contrôle d'unicité sur l'ICE/CIN.
   - **Terrains (RG2)** : saisissez les assiettes foncières par Titre Foncier ou Réquisition (y compris avec `/`, ex. `TF-48210/R`), commune, zone urbanistique et superficie.
3. **Projets & Phases (`/projets`)** :
   - Créez un projet en sélectionnant un Client, un Terrain et un **Architecte inscrit à l'ONA** (filtré automatiquement).
   - Les **6 phases normées** (`ESQ` à `Chantier`) apparaissent sous forme de pipeline cliquable.
   - Cliquez sur une phase pour voir son détail (**heures imputées vs budget**, **coût salarial réel**, **factures liées**), ajuster son budget d'heures ou la passer à `Validée` (dans l'ordre séquentiel RG5).
4. **Heures & Imputations (`/interventions`)** :
   - Chaque collaborateur saisit ses heures sur une phase précise à une date donnée.
   - La Chef d'Agence (ou la Direction) filtre les saisies *En attente* et les valide en 1 clic.
5. **Autorisations & Circuit Rokhas (`/autorisations`)** :
   - Ouvrez un dossier Rokhas rattaché à un projet (ex. `RKX-2026-001` ou `124/2026`), ajoutez chaque passage en commission (Agence Urbaine, Commune, Protection Civile, ONEE…), tracez les motifs de réserves et cliquez sur **Relancer** pour planifier la prochaine relance.
6. **Facturation & Règlements (`/facturation`)** *(visible uniquement par Direction & Pôle Admin/Finance)* :
   - Seules les **phases au statut `Validée`** sont facturables (RG9). Le formulaire calcule automatiquement la TVA, la retenue de garantie et le Net TTC en virgule fixe, et bloque toute sur-facturation au-delà de la part contractuelle de la phase.
   - Une facture encore `Impayée` peut être corrigée via le bouton **Modifier**.
   - Cliquez sur **Encaisser** pour enregistrer un ou plusieurs règlements (virement, chèque, effet, espèces) : le statut passe automatiquement de `Impayée` à `Partielle` puis `Payée` (RG10).

---

## 5. Installation & Lancement Rapide

### Option A — Tout-en-un avec Docker (recommandé : 1 seule commande, rien à installer)
> Idéal pour tester l'application immédiatement **sans installer Rust, Node.js ni MySQL**. Seul **Docker Desktop** est requis.

```bash
git clone https://github.com/liouae-bayachou/mga-pilotage.git
cd mga-pilotage
docker compose up --build
```

Une fois les conteneurs démarrés :
- **Application web** : http://localhost:5173
- **API Rust (Healthcheck)** : http://localhost:8080/api/health
- **Adminer (explorateur MySQL web)** : http://localhost:8081 *(Serveur : `mysql`, Utilisateur : `mga_app`, Mot de passe : `mga_app_2026`, Base : `my_group_architecture`)*

*(Pour arrêter : `Ctrl+C`, puis `docker compose down` — ou `docker compose down -v` pour repartir sur une base vierge.)*

---

### Option B — Lancement manuel en local (MySQL Workbench + Rust + Node.js)

#### Prérequis
- **Rust** (`rustc` + `cargo`) — https://rustup.rs ou `brew install rust`
- **Node.js 20+** (`node` + `npm`) — https://nodejs.org ou `brew install node`
- **MySQL 8.0+** (ex. **MySQL Workbench**)

#### 1. Cloner le dépôt et préparer `.env`
```bash
git clone https://github.com/liouae-bayachou/mga-pilotage.git
cd mga-pilotage
cp .env.example .env
```

#### 2. Initialiser la base dans MySQL Workbench
1. Ouvrez **MySQL Workbench** et connectez-vous à votre serveur local (`127.0.0.1:3306`).
2. Ouvrez et exécutez [`db/migrations/001_init_schema.sql`](db/migrations/001_init_schema.sql) (*File → Open SQL Script…* puis **Execute**).
3. Ouvrez et exécutez [`db/migrations/002_bootstrap.sql`](db/migrations/002_bootstrap.sql).
4. Modifiez la ligne `DATABASE_URL` dans votre fichier `.env` avec **vos** identifiants MySQL locaux :
   ```env
   DATABASE_URL=mysql://root:VOTRE_MOT_DE_PASSE@127.0.0.1:3306/my_group_architecture
   ```
   > **Astuce caractères spéciaux** : si votre mot de passe MySQL contient `#`, `@` ou `:`, encodez-le en URL dans `DATABASE_URL` (ex. `#` → `%23`, `@` → `%40`).

#### 3. Lancer le Backend Rust (Terminal 1)
```bash
cd backend
cargo test
cargo run
```
- `cargo test` exécute les **11 tests unitaires** (rate limiter, CORS, cycles RG3, statut multi-commissions RG8, calcul TTC/TVA/retenue, plafond RG9 et transitions RG10).
- `cargo run` démarre l'API sur **`http://127.0.0.1:8080/api`**.
- Au premier lancement, le backend convertit automatiquement le mot de passe bootstrap en hash **Argon2id** salé.

#### 4. Lancer le Frontend React (Terminal 2)
```bash
cd frontend
npm install
npm run dev
```
Ouvrez **`http://localhost:5173`** dans votre navigateur.

---

### Première connexion (Options A & B)
- **Email** : `admin@mygrouparchitecture.ma`
- **Mot de passe initial** : `MgaAdmin2026!`

> Vous pouvez modifier ce mot de passe immédiatement via le bouton **Mot de passe** en bas de la barre latérale (le changement est stocké en Argon2id dans votre base MySQL).

---

## 6. Référence Rapide de l'API REST (`/api`)

| Domaine | Endpoints principaux |
|---|---|
| **Santé & Auth** | `GET /health` · `POST /auth/login` · `GET /auth/me` · `POST /auth/change-password` |
| **Vue d'ensemble** | `GET /overview` |
| **Référentiels** | `GET/POST /departements`, `PUT/DELETE /departements/:code` · `GET/POST /collaborateurs`, `PUT/DELETE /collaborateurs/:matricule` · `GET/POST /clients`, `PUT/DELETE /clients/:code` · `GET/POST /terrains`, `PUT/DELETE /terrains/item?titreFoncier=...` |
| **Projets & Phases** | `GET/POST /projets`, `GET/PUT/DELETE /projets/item?codeProjet=...` · `PUT /phases/:id` |
| **Interventions** | `GET/POST /interventions` · `PUT/DELETE /interventions/item?matriculeCollab=...&idPhase=...&dateIntervention=...` · `PATCH /interventions/validate?...` |
| **Autorisations** | `GET/POST /dossiers`, `GET/PUT/DELETE /dossiers/item?numDossierRokhas=...` · `POST /dossiers/item/avis?numDossierRokhas=...` · `PATCH /avis/:id/relance` · `DELETE /avis/:id` |
| **Facturation** | `GET/POST /factures`, `PUT/DELETE /factures/item?numFacture=...` · `GET/POST /reglements`, `DELETE /reglements/item?numReglement=...` |

---

## Dépannage Rapide

- **`Access denied for user ...` au `cargo run`** : vérifiez `DATABASE_URL` dans `.env` (utilisateur, mot de passe, et encodage `%23` si le mot de passe contient `#`).
- **Base `my_group_architecture` déjà existante sans `passwordHash`** : exécutez `DROP DATABASE IF EXISTS my_group_architecture;` dans MySQL Workbench puis relancez `001_init_schema.sql` et `002_bootstrap.sql`.
- **Avertissement `JWT_SECRET` au démarrage** : normal en développement local ; remplacez `JWT_SECRET` dans `.env` par une chaîne aléatoire d'au moins 32 caractères avant toute mise en production.

---

## Licence

Ce projet est distribué sous licence **MIT** — voir [`LICENSE`](LICENSE) (© 2026 **Liouae El Hamd Bayachou & Reda Chiboub**).
