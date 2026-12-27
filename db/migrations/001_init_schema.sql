-- ============================================================================
-- MGA Pilotage — My Group Architecture SARL (Rabat)
-- Migration 001 : Schéma MySQL 8.0 strictement fidèle au MLD 3FN (11 tables)
-- Règles de Gestion : RG1 à RG10 (Loi 016-89 / ONA & Circuit Rokhas)
-- ============================================================================

CREATE DATABASE IF NOT EXISTS my_group_architecture
  CHARACTER SET utf8mb4
  COLLATE utf8mb4_unicode_ci;

USE my_group_architecture;

-- 1. Table DEPARTEMENT (RG3)
CREATE TABLE IF NOT EXISTS DEPARTEMENT (
    codeDept        VARCHAR(10)  NOT NULL,
    nomDept         VARCHAR(60)  NOT NULL,
    responsablePole VARCHAR(80)  NOT NULL,
    PRIMARY KEY (codeDept)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 2. Table COLLABORATEUR (RG3, RG4 — Association réflexive Supervise)
CREATE TABLE IF NOT EXISTS COLLABORATEUR (
    matriculeCollab      VARCHAR(12)   NOT NULL,
    nomCollab            VARCHAR(50)   NOT NULL,
    prenomCollab         VARCHAR(50)   NOT NULL,
    fonction             VARCHAR(60)   NOT NULL,
    categorieRole        ENUM('Architecte', 'Direction', 'Projeteur', 'Dessinateur', 'Autorisations', 'Administratif') NOT NULL,
    numOrdreArchitecte   VARCHAR(25)   NULL,
    tauxHoraireCout      DECIMAL(8,2)  NOT NULL,
    emailPro             VARCHAR(100)  NOT NULL,
    passwordHash         VARCHAR(255)  NOT NULL,
    actif                BOOLEAN       NOT NULL DEFAULT TRUE,
    codeDept             VARCHAR(10)   NOT NULL,
    matriculeResponsable VARCHAR(12)   NULL,
    PRIMARY KEY (matriculeCollab),
    UNIQUE KEY uq_collab_ordre (numOrdreArchitecte),
    UNIQUE KEY uq_collab_email (emailPro),
    KEY idx_collab_dept (codeDept),
    KEY idx_collab_resp (matriculeResponsable),
    CONSTRAINT fk_collab_dept
        FOREIGN KEY (codeDept) REFERENCES DEPARTEMENT(codeDept)
        ON UPDATE CASCADE ON DELETE RESTRICT,
    CONSTRAINT fk_collab_responsable
        FOREIGN KEY (matriculeResponsable) REFERENCES COLLABORATEUR(matriculeCollab)
        ON UPDATE CASCADE ON DELETE SET NULL,
    CONSTRAINT chk_collab_taux CHECK (tauxHoraireCout > 0),
    CONSTRAINT chk_collab_self_resp CHECK (matriculeResponsable IS NULL OR matriculeResponsable <> matriculeCollab)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 3. Table CLIENT — Maître d'Ouvrage (RG1)
CREATE TABLE IF NOT EXISTS CLIENT (
    codeClient       VARCHAR(12)  NOT NULL,
    nomRaisonSociale VARCHAR(100) NOT NULL,
    typeClient       ENUM('Particulier', 'Promoteur', 'Organisme Public') NOT NULL,
    iceOuCin         VARCHAR(25)  NOT NULL,
    telephone        VARCHAR(20)  NOT NULL,
    adresseClient    VARCHAR(150) NOT NULL,
    PRIMARY KEY (codeClient),
    UNIQUE KEY uq_client_ice_cin (iceOuCin)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 4. Table TERRAIN — Assiette Foncière (RG2)
CREATE TABLE IF NOT EXISTS TERRAIN (
    titreFoncier     VARCHAR(30)   NOT NULL,
    commune          VARCHAR(60)   NOT NULL,
    zoneUrbanistique VARCHAR(60)   NOT NULL,
    superficieM2     DECIMAL(10,2) NOT NULL,
    adresseTerrain   VARCHAR(150)  NOT NULL,
    PRIMARY KEY (titreFoncier),
    KEY idx_terrain_commune (commune),
    CONSTRAINT chk_terrain_superficie CHECK (superficieM2 > 0)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 5. Table PROJET (RG1, RG2, RG4)
CREATE TABLE IF NOT EXISTS PROJET (
    codeProjet          VARCHAR(15)   NOT NULL,
    intituleProjet      VARCHAR(120)  NOT NULL,
    typeProjet          ENUM('Villa', 'Immeuble', 'Lotissement', 'Équipement') NOT NULL,
    dateDebut           DATE          NOT NULL,
    dateFinPrevue       DATE          NULL,
    montantHonorairesHT DECIMAL(12,2) NOT NULL,
    statutProjet        ENUM('En cours', 'En pause', 'Livré', 'Archivé') NOT NULL DEFAULT 'En cours',
    codeClient          VARCHAR(12)   NOT NULL,
    titreFoncier        VARCHAR(30)   NOT NULL,
    matriculeArchitecte VARCHAR(12)   NOT NULL,
    PRIMARY KEY (codeProjet),
    KEY idx_projet_client (codeClient),
    KEY idx_projet_terrain (titreFoncier),
    KEY idx_projet_architecte (matriculeArchitecte),
    KEY idx_projet_statut (statutProjet),
    CONSTRAINT fk_projet_client
        FOREIGN KEY (codeClient) REFERENCES CLIENT(codeClient)
        ON UPDATE CASCADE ON DELETE RESTRICT,
    CONSTRAINT fk_projet_terrain
        FOREIGN KEY (titreFoncier) REFERENCES TERRAIN(titreFoncier)
        ON UPDATE CASCADE ON DELETE RESTRICT,
    CONSTRAINT fk_projet_architecte
        FOREIGN KEY (matriculeArchitecte) REFERENCES COLLABORATEUR(matriculeCollab)
        ON UPDATE CASCADE ON DELETE RESTRICT,
    CONSTRAINT chk_projet_honoraires CHECK (montantHonorairesHT > 0),
    CONSTRAINT chk_projet_dates CHECK (dateFinPrevue IS NULL OR dateFinPrevue >= dateDebut)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 6. Table PHASE_PROJET (RG5 — Cycle ESQ -> APS -> APD -> PE -> DCE -> Chantier)
CREATE TABLE IF NOT EXISTS PHASE_PROJET (
    idPhase               INT          NOT NULL AUTO_INCREMENT,
    codePhase             ENUM('ESQ', 'APS', 'APD', 'PE', 'DCE', 'Chantier') NOT NULL,
    ordrePhase            TINYINT      NOT NULL,
    pourcentageHonoraires DECIMAL(5,2) NOT NULL,
    budgetHeures          DECIMAL(7,2) NOT NULL,
    statutValidation      ENUM('En attente', 'En cours', 'Validée') NOT NULL DEFAULT 'En attente',
    dateValidation        DATE         NULL,
    codeProjet            VARCHAR(15)  NOT NULL,
    PRIMARY KEY (idPhase),
    UNIQUE KEY uq_phase_projet_code (codeProjet, codePhase),
    UNIQUE KEY uq_phase_projet_ordre (codeProjet, ordrePhase),
    KEY idx_phase_statut (statutValidation),
    CONSTRAINT fk_phase_projet
        FOREIGN KEY (codeProjet) REFERENCES PROJET(codeProjet)
        ON UPDATE CASCADE ON DELETE RESTRICT,
    CONSTRAINT chk_phase_ordre CHECK (ordrePhase BETWEEN 1 AND 6),
    CONSTRAINT chk_phase_pct CHECK (pourcentageHonoraires > 0 AND pourcentageHonoraires <= 100),
    CONSTRAINT chk_phase_budget CHECK (budgetHeures > 0),
    CONSTRAINT chk_phase_validation_date CHECK (
        (statutValidation = 'Validée' AND dateValidation IS NOT NULL)
        OR (statutValidation <> 'Validée' AND dateValidation IS NULL)
    )
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 7. Table INTERVENTION (RG6 — Classe d'association à clé primaire composite)
CREATE TABLE IF NOT EXISTS INTERVENTION (
    matriculeCollab      VARCHAR(12)  NOT NULL,
    idPhase              INT          NOT NULL,
    dateIntervention     DATE         NOT NULL,
    natureTache          VARCHAR(150) NOT NULL,
    nbHeures             DECIMAL(5,2) NOT NULL,
    validationChefAgence BOOLEAN      NOT NULL DEFAULT FALSE,
    PRIMARY KEY (matriculeCollab, idPhase, dateIntervention),
    KEY idx_interv_phase (idPhase),
    KEY idx_interv_validation (validationChefAgence),
    CONSTRAINT fk_interv_collab
        FOREIGN KEY (matriculeCollab) REFERENCES COLLABORATEUR(matriculeCollab)
        ON UPDATE CASCADE ON DELETE RESTRICT,
    CONSTRAINT fk_interv_phase
        FOREIGN KEY (idPhase) REFERENCES PHASE_PROJET(idPhase)
        ON UPDATE CASCADE ON DELETE RESTRICT,
    CONSTRAINT chk_interv_heures CHECK (nbHeures > 0 AND nbHeures <= 500)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 8. Table DOSSIER_AUTORISATION — Circuit Rokhas (RG7)
CREATE TABLE IF NOT EXISTS DOSSIER_AUTORISATION (
    numDossierRokhas VARCHAR(30) NOT NULL,
    typeAutorisation ENUM('Permis de construire', 'Autorisation de lotir', 'Permis de démolir', 'Permis d''habiter') NOT NULL,
    dateDepot        DATE        NOT NULL,
    statutGlobal     ENUM('En instruction', 'En cours (Réserves)', 'Sursis à statuer', 'Accordé', 'Refusé') NOT NULL DEFAULT 'En instruction',
    codeProjet       VARCHAR(15) NOT NULL,
    matriculeSuivi   VARCHAR(12) NOT NULL,
    PRIMARY KEY (numDossierRokhas),
    KEY idx_dossier_projet (codeProjet),
    KEY idx_dossier_suivi (matriculeSuivi),
    KEY idx_dossier_statut (statutGlobal),
    CONSTRAINT fk_dossier_projet
        FOREIGN KEY (codeProjet) REFERENCES PROJET(codeProjet)
        ON UPDATE CASCADE ON DELETE RESTRICT,
    CONSTRAINT fk_dossier_suivi
        FOREIGN KEY (matriculeSuivi) REFERENCES COLLABORATEUR(matriculeCollab)
        ON UPDATE CASCADE ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 9. Table AVIS_COMMISSION (RG8)
CREATE TABLE IF NOT EXISTS AVIS_COMMISSION (
    idAvis            INT          NOT NULL AUTO_INCREMENT,
    organisme         ENUM('Agence Urbaine', 'Commune', 'Protection Civile', 'Préfecture / Wilaya', 'ONEE') NOT NULL,
    datePassage       DATE         NOT NULL,
    typeAvis          ENUM('Favorable', 'Défavorable avec réserves', 'Sursis à statuer') NOT NULL,
    motifReserves     VARCHAR(255) NULL,
    dateRelancePrevue DATE         NULL,
    statutRelance     ENUM('À relancer', 'Relancé', 'Clôturé') NOT NULL DEFAULT 'À relancer',
    numDossierRokhas  VARCHAR(30)  NOT NULL,
    PRIMARY KEY (idAvis),
    KEY idx_avis_dossier (numDossierRokhas),
    KEY idx_avis_relance (typeAvis, statutRelance, datePassage),
    CONSTRAINT fk_avis_dossier
        FOREIGN KEY (numDossierRokhas) REFERENCES DOSSIER_AUTORISATION(numDossierRokhas)
        ON UPDATE CASCADE ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 10. Table FACTURE (RG9 — Couplage strict Phase Technique -> Facture)
CREATE TABLE IF NOT EXISTS FACTURE (
    numFacture     VARCHAR(20)   NOT NULL,
    dateEmission   DATE          NOT NULL,
    typeFacture    ENUM('Acompte', 'Situation', 'Solde') NOT NULL,
    montantHT      DECIMAL(12,2) NOT NULL,
    tauxTVA        DECIMAL(5,2)  NOT NULL DEFAULT 20.00,
    montantRetenue DECIMAL(12,2) NOT NULL DEFAULT 0.00,
    montantTTC     DECIMAL(12,2) NOT NULL,
    statutPaiement ENUM('Impayée', 'Partielle', 'Payée') NOT NULL DEFAULT 'Impayée',
    idPhase        INT           NOT NULL,
    PRIMARY KEY (numFacture),
    KEY idx_facture_phase (idPhase),
    KEY idx_facture_statut (statutPaiement, dateEmission),
    CONSTRAINT fk_facture_phase
        FOREIGN KEY (idPhase) REFERENCES PHASE_PROJET(idPhase)
        ON UPDATE CASCADE ON DELETE RESTRICT,
    CONSTRAINT chk_facture_ht CHECK (montantHT > 0),
    CONSTRAINT chk_facture_tva CHECK (tauxTVA >= 0 AND tauxTVA <= 100),
    CONSTRAINT chk_facture_retenue CHECK (montantRetenue >= 0),
    CONSTRAINT chk_facture_ttc CHECK (montantTTC >= 0)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 11. Table REGLEMENT (RG10 — Multi-règlements par facture)
CREATE TABLE IF NOT EXISTS REGLEMENT (
    numReglement      VARCHAR(20)   NOT NULL,
    dateReglement     DATE          NOT NULL,
    montantRegle      DECIMAL(12,2) NOT NULL,
    modePaiement      ENUM('Virement', 'Chèque', 'Effet', 'Espèces') NOT NULL,
    referenceBancaire VARCHAR(50)   NULL,
    numFacture        VARCHAR(20)   NOT NULL,
    PRIMARY KEY (numReglement),
    KEY idx_reglement_facture (numFacture),
    CONSTRAINT fk_reglement_facture
        FOREIGN KEY (numFacture) REFERENCES FACTURE(numFacture)
        ON UPDATE CASCADE ON DELETE RESTRICT,
    CONSTRAINT chk_reglement_montant CHECK (montantRegle > 0)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ============================================================================
-- Triggers d'intégrité métier (RG4 : Architecte inscrit à l'ONA obligatoire)
-- ============================================================================
DELIMITER $$

DROP TRIGGER IF EXISTS trg_projet_rg4_insert$$
CREATE TRIGGER trg_projet_rg4_insert
BEFORE INSERT ON PROJET
FOR EACH ROW
BEGIN
    DECLARE v_ordre VARCHAR(25);
    SELECT numOrdreArchitecte INTO v_ordre
    FROM COLLABORATEUR
    WHERE matriculeCollab = NEW.matriculeArchitecte;

    IF v_ordre IS NULL OR TRIM(v_ordre) = '' THEN
        SIGNAL SQLSTATE '45000'
            SET MESSAGE_TEXT = 'RG4 violée : le collaborateur signataire doit être un architecte inscrit à l''ONA (numOrdreArchitecte non nul).';
    END IF;
END$$

DROP TRIGGER IF EXISTS trg_projet_rg4_update$$
CREATE TRIGGER trg_projet_rg4_update
BEFORE UPDATE ON PROJET
FOR EACH ROW
BEGIN
    DECLARE v_ordre VARCHAR(25);
    IF NEW.matriculeArchitecte <> OLD.matriculeArchitecte THEN
        SELECT numOrdreArchitecte INTO v_ordre
        FROM COLLABORATEUR
        WHERE matriculeCollab = NEW.matriculeArchitecte;

        IF v_ordre IS NULL OR TRIM(v_ordre) = '' THEN
            SIGNAL SQLSTATE '45000'
                SET MESSAGE_TEXT = 'RG4 violée : le collaborateur signataire doit être un architecte inscrit à l''ONA (numOrdreArchitecte non nul).';
        END IF;
    END IF;
END$$

DELIMITER ;

-- ============================================================================
-- Vues SQL décisionnelles (R1 à R5 corrigées — notamment R4 sans fan-out)
-- ============================================================================

-- R1 : Dossiers bloqués en commission > 15 jours
CREATE OR REPLACE VIEW v_dossiers_bloques_rokhas AS
SELECT
    d.numDossierRokhas,
    d.codeProjet,
    p.intituleProjet,
    p.titreFoncier,
    a.idAvis,
    a.organisme,
    a.datePassage,
    DATEDIFF(CURDATE(), a.datePassage) AS joursBloque,
    a.motifReserves,
    a.dateRelancePrevue,
    a.statutRelance
FROM DOSSIER_AUTORISATION d
JOIN PROJET p ON d.codeProjet = p.codeProjet
JOIN AVIS_COMMISSION a ON d.numDossierRokhas = a.numDossierRokhas
WHERE a.typeAvis = 'Défavorable avec réserves'
  AND a.statutRelance <> 'Clôturé'
  AND DATEDIFF(CURDATE(), a.datePassage) > 15;

-- R2 : Phases validées sans aucune facture (RG9)
CREATE OR REPLACE VIEW v_phases_validees_non_facturees AS
SELECT
    ph.idPhase,
    p.codeProjet,
    p.intituleProjet,
    cl.codeClient,
    cl.nomRaisonSociale,
    ph.codePhase,
    ph.pourcentageHonoraires,
    ROUND(p.montantHonorairesHT * ph.pourcentageHonoraires / 100, 2) AS honorairesAttendusHT,
    ph.dateValidation
FROM PHASE_PROJET ph
JOIN PROJET p ON ph.codeProjet = p.codeProjet
JOIN CLIENT cl ON p.codeClient = cl.codeClient
WHERE ph.statutValidation = 'Validée'
  AND NOT EXISTS (
      SELECT 1 FROM FACTURE f WHERE f.idPhase = ph.idPhase
  );

-- R3 : Rentabilité horaire par phase
CREATE OR REPLACE VIEW v_rentabilite_phase AS
SELECT
    ph.idPhase,
    p.codeProjet,
    p.intituleProjet,
    ph.codePhase,
    ph.ordrePhase,
    ph.budgetHeures,
    ROUND(p.montantHonorairesHT * ph.pourcentageHonoraires / 100, 2) AS honorairesPhaseHT,
    COALESCE(SUM(i.nbHeures), 0) AS heuresReelles,
    COALESCE(SUM(i.nbHeures * c.tauxHoraireCout), 0) AS coutSalarialReel,
    ROUND(p.montantHonorairesHT * ph.pourcentageHonoraires / 100, 2) - COALESCE(SUM(i.nbHeures * c.tauxHoraireCout), 0) AS margeHT
FROM PHASE_PROJET ph
JOIN PROJET p ON ph.codeProjet = p.codeProjet
LEFT JOIN INTERVENTION i ON ph.idPhase = i.idPhase
LEFT JOIN COLLABORATEUR c ON i.matriculeCollab = c.matriculeCollab
GROUP BY ph.idPhase, p.codeProjet, p.intituleProjet, ph.codePhase, ph.ordrePhase,
         ph.budgetHeures, p.montantHonorairesHT, ph.pourcentageHonoraires;

-- R4 (Corrigée : agrégation des règlements par facture avant jointure -> 0 fan-out)
CREATE OR REPLACE VIEW v_reste_a_encaisser_client AS
SELECT
    cl.codeClient,
    cl.nomRaisonSociale,
    cl.typeClient,
    COALESCE(SUM(f.montantTTC), 0) AS totalFactureTTC,
    COALESCE(SUM(COALESCE(reg.totalRegle, 0)), 0) AS totalEncaisse,
    COALESCE(SUM(f.montantTTC), 0) - COALESCE(SUM(COALESCE(reg.totalRegle, 0)), 0) AS resteAEncaisser
FROM CLIENT cl
JOIN PROJET p ON cl.codeClient = p.codeClient
JOIN PHASE_PROJET ph ON p.codeProjet = ph.codeProjet
JOIN FACTURE f ON ph.idPhase = f.idPhase
LEFT JOIN (
    SELECT numFacture, SUM(montantRegle) AS totalRegle
    FROM REGLEMENT
    GROUP BY numFacture
) reg ON f.numFacture = reg.numFacture
GROUP BY cl.codeClient, cl.nomRaisonSociale, cl.typeClient;

-- R5 : Portefeuille actif et surface foncière sous signature par architecte ONA
CREATE OR REPLACE VIEW v_portefeuille_architectes AS
SELECT
    c.matriculeCollab,
    c.nomCollab,
    c.prenomCollab,
    c.numOrdreArchitecte,
    COUNT(p.codeProjet) AS nbProjetsActifs,
    COALESCE(SUM(t.superficieM2), 0) AS surfaceTotaleM2,
    COALESCE(SUM(p.montantHonorairesHT), 0) AS honorairesTotalHT
FROM COLLABORATEUR c
LEFT JOIN PROJET p ON c.matriculeCollab = p.matriculeArchitecte AND p.statutProjet = 'En cours'
LEFT JOIN TERRAIN t ON p.titreFoncier = t.titreFoncier
WHERE c.numOrdreArchitecte IS NOT NULL
GROUP BY c.matriculeCollab, c.nomCollab, c.prenomCollab, c.numOrdreArchitecte;
