-- ============================================================================
-- MGA Pilotage — Initialisation structurelle minimale (My Group Architecture SARL)
-- Aucune donnée fictive métier (clients, terrains, projets, factures, etc.).
-- Contient uniquement :
--   1. Les 4 départements structurels du cabinet (RG3)
--   2. Un compte administrateur/architecte initial pour la première connexion
--      (modifiable ou complétable depuis l'application).
--
-- Identifiants initiaux :
--   Email : admin@mygrouparchitecture.ma
--   Mot de passe initial : MgaAdmin2026!  (à changer après première connexion)
-- ============================================================================

USE my_group_architecture;

-- 1. Départements structurels (RG3)
INSERT IGNORE INTO DEPARTEMENT (codeDept, nomDept, responsablePole) VALUES
('DIR', 'Direction & Associés', 'Direction Générale'),
('ETU', 'Études & Réalisation', 'Chef d''Agence'),
('AUT', 'Autorisations & Rokhas', 'Responsable Autorisations'),
('ADM', 'Administratif & Financier', 'Responsable Admin & Financier');

-- 2. Compte administrateur initial (Architecte ONA — permet de démarrer et saisir l'équipe)
-- Le préfixe BOOTSTRAP: est automatiquement converti en hash Argon2id salé
-- par le backend Rust dès son premier démarrage.
INSERT IGNORE INTO COLLABORATEUR (
    matriculeCollab, nomCollab, prenomCollab, fonction, categorieRole,
    numOrdreArchitecte, tauxHoraireCout, emailPro, passwordHash, actif,
    codeDept, matriculeResponsable
) VALUES (
    'COL-001',
    'Administrateur',
    'Principal',
    'Architecte Associé Gérant',
    'Architecte',
    'ONA-0001',
    450.00,
    'admin@mygrouparchitecture.ma',
    'BOOTSTRAP:MgaAdmin2026!',
    TRUE,
    'DIR',
    NULL
);
