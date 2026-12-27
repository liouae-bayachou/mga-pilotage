# MGA Pilotage — My Group Architecture SARL (Rabat)

Application web de gestion opérationnelle et financière basée sur un modèle relationnel **MySQL 8.0 en 3FN (11 tables)** pour le cabinet **My Group Architecture SARL**.

> **Projet Groupe ISCAE** — *Bases de Données Relationnelles* · Encadré par **Pr. Mohamed Jaouad El Qasmi** & **Adam Ratbi** · Réalisé par **Liouae El Hamd Bayachou** & **Reda Chiboub**.  
> **Rapport complet (PDF)** : [`docs/Rapport_Projet_BDD_My_Group_Architecture_SARL.pdf`](docs/Rapport_Projet_BDD_My_Group_Architecture_SARL.pdf)

---

## Le Projet

L'application remplace le fonctionnement en silos entre les 3 pôles du cabinet (*Études*, *Autorisations Rokhas*, *Administratif & Financier*) par une base relationnelle unique appliquant strictement les **10 règles de gestion (RG1–RG10)** :

- **11 tables MLD 3FN** : `DEPARTEMENT`, `COLLABORATEUR`, `CLIENT`, `TERRAIN`, `PROJET`, `PHASE_PROJET`, `INTERVENTION`, `DOSSIER_AUTORISATION`, `AVIS_COMMISSION`, `FACTURE`, `REGLEMENT` (+ triggers MySQL **RG4 / ONA** et 5 vues SQL décisionnelles). La table `COLLABORATEUR` inclut `passwordHash` (Argon2id) et `actif` pour l'authentification/RBAC tout en conservant exactement les 11 tables du MLD.
- **Stack** : **MySQL 8.0** · **Rust** (`Axum`, `SQLx`, `rust_decimal`, `Argon2id`, `JWT`) · **React 18 + TypeScript + Vite**.
- **Base vierge prête à l'emploi** : contrairement aux données d'exemple du rapport PDF, la base démarre volontairement sans aucune donnée métier fictive (uniquement les 4 départements et un compte admin initial) pour permettre une saisie réelle immédiate.

---

## Fonctionnement de l'App

1. **Vue d'ensemble** : volumétrie temps réel des 11 tables et checklist de démarrage.
2. **Référentiels & Équipe** : gestion des départements, collaborateurs (avec N° ONA et rôles RBAC), clients (**RG1**) et terrains/Titres Fonciers (**RG2**).
3. **Projets & Phases** : création de projet sous signature ONA (**RG4**) générant les 6 phases séquentielles `ESQ → APS → APD → PE → DCE → Chantier` (**RG5**).
4. **Heures & Imputations** : saisie horaire par phase (clé composite) et validation Chef d'Agence (**RG6**).
5. **Autorisations Rokhas** : suivi des dossiers, passages en commissions (Agence Urbaine, Commune, Protection Civile…) et relances (**RG7–RG8**).
6. **Facturation & Règlements** *(Direction & Finance)* : facturation verrouillée aux phases `Validée` avec calcul TTC exact (**RG9**) et suivi multi-règlements (**RG10**).

---

## Lancement Rapide

### Option A — Avec Docker (1 commande, rien à installer)
```bash
git clone https://github.com/liouae-bayachou/mga-pilotage.git
cd mga-pilotage
docker compose up --build
```
Ouvrez **http://localhost:5173** *(API : `:8080/api/health` · Adminer MySQL : `:8081`)*.

### Option B — En local (MySQL Workbench + Rust + Node.js)
1. **Base MySQL** : exécutez [`db/migrations/001_init_schema.sql`](db/migrations/001_init_schema.sql) puis [`db/migrations/002_bootstrap.sql`](db/migrations/002_bootstrap.sql) dans MySQL Workbench.
2. **Configuration** : `cp .env.example .env`, puis adaptez `DATABASE_URL` avec vos identifiants MySQL *(si le mot de passe contient `#`, écrivez `%23`)*.
3. **Backend Rust** : `cd backend && cargo run` *(tests : `cargo test`)*.
4. **Frontend React** : `cd frontend && npm install && npm run dev`, puis ouvrez **http://localhost:5173**.

### Première connexion
- **Email** : `admin@mygrouparchitecture.ma`
- **Mot de passe** : `MgaAdmin2026!` *(modifiable dans l'interface)*

---

## Licence

MIT — © 2026 **Liouae El Hamd Bayachou & Reda Chiboub** ([`LICENSE`](LICENSE)).
