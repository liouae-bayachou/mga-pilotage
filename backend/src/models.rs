use chrono::NaiveDate;
use rust_decimal::Decimal;
use serde::{Deserialize, Serialize};
use sqlx::FromRow;

// ============================================================================
// 1. DEPARTEMENT
// ============================================================================
#[derive(Debug, Clone, Serialize, Deserialize, FromRow)]
pub struct Departement {
    #[sqlx(rename = "codeDept")]
    #[serde(rename = "codeDept")]
    pub code_dept: String,
    #[sqlx(rename = "nomDept")]
    #[serde(rename = "nomDept")]
    pub nom_dept: String,
    #[sqlx(rename = "responsablePole")]
    #[serde(rename = "responsablePole")]
    pub responsable_pole: String,
}

#[derive(Debug, Deserialize)]
pub struct UpsertDepartementRequest {
    #[serde(rename = "codeDept")]
    pub code_dept: String,
    #[serde(rename = "nomDept")]
    pub nom_dept: String,
    #[serde(rename = "responsablePole")]
    pub responsable_pole: String,
}

#[derive(Debug, Deserialize)]
pub struct UpdateDepartementRequest {
    #[serde(rename = "nomDept")]
    pub nom_dept: String,
    #[serde(rename = "responsablePole")]
    pub responsable_pole: String,
}

// ============================================================================
// 2. COLLABORATEUR
// ============================================================================
#[derive(Debug, Clone, Serialize, FromRow)]
pub struct Collaborateur {
    #[sqlx(rename = "matriculeCollab")]
    #[serde(rename = "matriculeCollab")]
    pub matricule_collab: String,
    #[sqlx(rename = "nomCollab")]
    #[serde(rename = "nomCollab")]
    pub nom_collab: String,
    #[sqlx(rename = "prenomCollab")]
    #[serde(rename = "prenomCollab")]
    pub prenom_collab: String,
    pub fonction: String,
    #[sqlx(rename = "categorieRole")]
    #[serde(rename = "categorieRole")]
    pub categorie_role: String,
    #[sqlx(rename = "numOrdreArchitecte")]
    #[serde(rename = "numOrdreArchitecte")]
    pub num_ordre_architecte: Option<String>,
    #[sqlx(rename = "tauxHoraireCout")]
    #[serde(rename = "tauxHoraireCout")]
    pub taux_horaire_cout: Option<Decimal>,
    #[sqlx(rename = "emailPro")]
    #[serde(rename = "emailPro")]
    pub email_pro: String,
    pub actif: bool,
    #[sqlx(rename = "codeDept")]
    #[serde(rename = "codeDept")]
    pub code_dept: String,
    #[sqlx(rename = "matriculeResponsable")]
    #[serde(rename = "matriculeResponsable")]
    pub matricule_responsable: Option<String>,
}

#[derive(Debug, FromRow)]
pub struct CollaborateurAuthRow {
    #[sqlx(rename = "matriculeCollab")]
    pub matricule_collab: String,
    #[sqlx(rename = "nomCollab")]
    pub nom_collab: String,
    #[sqlx(rename = "prenomCollab")]
    pub prenom_collab: String,
    pub fonction: String,
    #[sqlx(rename = "categorieRole")]
    pub categorie_role: String,
    #[sqlx(rename = "numOrdreArchitecte")]
    pub num_ordre_architecte: Option<String>,
    #[sqlx(rename = "tauxHoraireCout")]
    pub taux_horaire_cout: Decimal,
    #[sqlx(rename = "emailPro")]
    pub email_pro: String,
    #[sqlx(rename = "passwordHash")]
    pub password_hash: String,
    pub actif: bool,
    #[sqlx(rename = "codeDept")]
    pub code_dept: String,
    #[sqlx(rename = "matriculeResponsable")]
    pub matricule_responsable: Option<String>,
}

impl From<CollaborateurAuthRow> for Collaborateur {
    fn from(r: CollaborateurAuthRow) -> Self {
        Self {
            matricule_collab: r.matricule_collab,
            nom_collab: r.nom_collab,
            prenom_collab: r.prenom_collab,
            fonction: r.fonction,
            categorie_role: r.categorie_role,
            num_ordre_architecte: r.num_ordre_architecte,
            taux_horaire_cout: Some(r.taux_horaire_cout),
            email_pro: r.email_pro,
            actif: r.actif,
            code_dept: r.code_dept,
            matricule_responsable: r.matricule_responsable,
        }
    }
}

#[derive(Debug, Deserialize)]
pub struct CreateCollaborateurRequest {
    #[serde(rename = "matriculeCollab")]
    pub matricule_collab: String,
    #[serde(rename = "nomCollab")]
    pub nom_collab: String,
    #[serde(rename = "prenomCollab")]
    pub prenom_collab: String,
    pub fonction: String,
    #[serde(rename = "categorieRole")]
    pub categorie_role: String,
    #[serde(rename = "numOrdreArchitecte")]
    pub num_ordre_architecte: Option<String>,
    #[serde(rename = "tauxHoraireCout")]
    pub taux_horaire_cout: Decimal,
    #[serde(rename = "emailPro")]
    pub email_pro: String,
    pub password: String,
    #[serde(rename = "codeDept")]
    pub code_dept: String,
    #[serde(rename = "matriculeResponsable")]
    pub matricule_responsable: Option<String>,
}

#[derive(Debug, Deserialize)]
pub struct UpdateCollaborateurRequest {
    #[serde(rename = "nomCollab")]
    pub nom_collab: String,
    #[serde(rename = "prenomCollab")]
    pub prenom_collab: String,
    pub fonction: String,
    #[serde(rename = "categorieRole")]
    pub categorie_role: String,
    #[serde(rename = "numOrdreArchitecte")]
    pub num_ordre_architecte: Option<String>,
    #[serde(rename = "tauxHoraireCout")]
    pub taux_horaire_cout: Decimal,
    #[serde(rename = "emailPro")]
    pub email_pro: String,
    pub actif: bool,
    #[serde(rename = "codeDept")]
    pub code_dept: String,
    #[serde(rename = "matriculeResponsable")]
    pub matricule_responsable: Option<String>,
    pub password: Option<String>,
}

// ============================================================================
// 3. CLIENT
// ============================================================================
#[derive(Debug, Clone, Serialize, Deserialize, FromRow)]
pub struct Client {
    #[sqlx(rename = "codeClient")]
    #[serde(rename = "codeClient")]
    pub code_client: String,
    #[sqlx(rename = "nomRaisonSociale")]
    #[serde(rename = "nomRaisonSociale")]
    pub nom_raison_sociale: String,
    #[sqlx(rename = "typeClient")]
    #[serde(rename = "typeClient")]
    pub type_client: String,
    #[sqlx(rename = "iceOuCin")]
    #[serde(rename = "iceOuCin")]
    pub ice_ou_cin: String,
    pub telephone: String,
    #[sqlx(rename = "adresseClient")]
    #[serde(rename = "adresseClient")]
    pub adresse_client: String,
}

#[derive(Debug, Deserialize)]
pub struct UpdateClientRequest {
    #[serde(rename = "nomRaisonSociale")]
    pub nom_raison_sociale: String,
    #[serde(rename = "typeClient")]
    pub type_client: String,
    #[serde(rename = "iceOuCin")]
    pub ice_ou_cin: String,
    pub telephone: String,
    #[serde(rename = "adresseClient")]
    pub adresse_client: String,
}

// ============================================================================
// 4. TERRAIN
// ============================================================================
#[derive(Debug, Clone, Serialize, Deserialize, FromRow)]
pub struct Terrain {
    #[sqlx(rename = "titreFoncier")]
    #[serde(rename = "titreFoncier")]
    pub titre_foncier: String,
    pub commune: String,
    #[sqlx(rename = "zoneUrbanistique")]
    #[serde(rename = "zoneUrbanistique")]
    pub zone_urbanistique: String,
    #[sqlx(rename = "superficieM2")]
    #[serde(rename = "superficieM2")]
    pub superficie_m2: Decimal,
    #[sqlx(rename = "adresseTerrain")]
    #[serde(rename = "adresseTerrain")]
    pub adresse_terrain: String,
}

#[derive(Debug, Deserialize)]
pub struct UpdateTerrainRequest {
    pub commune: String,
    #[serde(rename = "zoneUrbanistique")]
    pub zone_urbanistique: String,
    #[serde(rename = "superficieM2")]
    pub superficie_m2: Decimal,
    #[serde(rename = "adresseTerrain")]
    pub adresse_terrain: String,
}

// ============================================================================
// 5. PROJET & 6. PHASE_PROJET
// ============================================================================
#[derive(Debug, Clone, Serialize, FromRow)]
pub struct Projet {
    #[sqlx(rename = "codeProjet")]
    #[serde(rename = "codeProjet")]
    pub code_projet: String,
    #[sqlx(rename = "intituleProjet")]
    #[serde(rename = "intituleProjet")]
    pub intitule_projet: String,
    #[sqlx(rename = "typeProjet")]
    #[serde(rename = "typeProjet")]
    pub type_projet: String,
    #[sqlx(rename = "dateDebut")]
    #[serde(rename = "dateDebut")]
    pub date_debut: NaiveDate,
    #[sqlx(rename = "dateFinPrevue")]
    #[serde(rename = "dateFinPrevue")]
    pub date_fin_prevue: Option<NaiveDate>,
    #[sqlx(rename = "montantHonorairesHT")]
    #[serde(rename = "montantHonorairesHT")]
    pub montant_honoraires_ht: Decimal,
    #[sqlx(rename = "statutProjet")]
    #[serde(rename = "statutProjet")]
    pub statut_projet: String,
    #[sqlx(rename = "codeClient")]
    #[serde(rename = "codeClient")]
    pub code_client: String,
    #[sqlx(rename = "titreFoncier")]
    #[serde(rename = "titreFoncier")]
    pub titre_foncier: String,
    #[sqlx(rename = "matriculeArchitecte")]
    #[serde(rename = "matriculeArchitecte")]
    pub matricule_architecte: String,
}

#[derive(Debug, Clone, Serialize, FromRow)]
pub struct PhaseProjet {
    #[sqlx(rename = "idPhase")]
    #[serde(rename = "idPhase")]
    pub id_phase: i32,
    #[sqlx(rename = "codePhase")]
    #[serde(rename = "codePhase")]
    pub code_phase: String,
    #[sqlx(rename = "ordrePhase")]
    #[serde(rename = "ordrePhase")]
    pub ordre_phase: i8,
    #[sqlx(rename = "pourcentageHonoraires")]
    #[serde(rename = "pourcentageHonoraires")]
    pub pourcentage_honoraires: Decimal,
    #[sqlx(rename = "budgetHeures")]
    #[serde(rename = "budgetHeures")]
    pub budget_heures: Decimal,
    #[sqlx(rename = "statutValidation")]
    #[serde(rename = "statutValidation")]
    pub statut_validation: String,
    #[sqlx(rename = "dateValidation")]
    #[serde(rename = "dateValidation")]
    pub date_validation: Option<NaiveDate>,
    #[sqlx(rename = "codeProjet")]
    #[serde(rename = "codeProjet")]
    pub code_projet: String,
}

#[derive(Debug, Serialize)]
pub struct ProjetWithPhases {
    #[serde(flatten)]
    pub projet: Projet,
    pub phases: Vec<PhaseProjet>,
}

#[derive(Debug, Deserialize)]
pub struct CreatePhaseInput {
    #[serde(rename = "codePhase")]
    pub code_phase: String,
    #[serde(rename = "ordrePhase")]
    pub ordre_phase: i8,
    #[serde(rename = "pourcentageHonoraires")]
    pub pourcentage_honoraires: Decimal,
    #[serde(rename = "budgetHeures")]
    pub budget_heures: Decimal,
}

#[derive(Debug, Deserialize)]
pub struct CreateProjetRequest {
    #[serde(rename = "codeProjet")]
    pub code_projet: String,
    #[serde(rename = "intituleProjet")]
    pub intitule_projet: String,
    #[serde(rename = "typeProjet")]
    pub type_projet: String,
    #[serde(rename = "dateDebut")]
    pub date_debut: NaiveDate,
    #[serde(rename = "dateFinPrevue")]
    pub date_fin_prevue: Option<NaiveDate>,
    #[serde(rename = "montantHonorairesHT")]
    pub montant_honoraires_ht: Decimal,
    #[serde(rename = "codeClient")]
    pub code_client: String,
    #[serde(rename = "titreFoncier")]
    pub titre_foncier: String,
    #[serde(rename = "matriculeArchitecte")]
    pub matricule_architecte: String,
    /// Optionnel : si omis, génère les 6 phases normées ESQ (10%) -> Chantier (15%).
    pub phases: Option<Vec<CreatePhaseInput>>,
}

#[derive(Debug, Deserialize)]
pub struct UpdateProjetRequest {
    #[serde(rename = "intituleProjet")]
    pub intitule_projet: String,
    #[serde(rename = "typeProjet")]
    pub type_projet: String,
    #[serde(rename = "dateDebut")]
    pub date_debut: NaiveDate,
    #[serde(rename = "dateFinPrevue")]
    pub date_fin_prevue: Option<NaiveDate>,
    #[serde(rename = "montantHonorairesHT")]
    pub montant_honoraires_ht: Decimal,
    #[serde(rename = "statutProjet")]
    pub statut_projet: String,
    #[serde(rename = "codeClient")]
    pub code_client: String,
    #[serde(rename = "titreFoncier")]
    pub titre_foncier: String,
    #[serde(rename = "matriculeArchitecte")]
    pub matricule_architecte: String,
}

#[derive(Debug, Deserialize)]
pub struct UpdatePhaseRequest {
    #[serde(rename = "budgetHeures")]
    pub budget_heures: Decimal,
    #[serde(rename = "pourcentageHonoraires")]
    pub pourcentage_honoraires: Option<Decimal>,
    #[serde(rename = "statutValidation")]
    pub statut_validation: String,
    #[serde(rename = "dateValidation")]
    pub date_validation: Option<NaiveDate>,
}

// ============================================================================
// 7. INTERVENTION (Clé composite RG6)
// ============================================================================
#[derive(Debug, Clone, Serialize, FromRow)]
pub struct Intervention {
    #[sqlx(rename = "matriculeCollab")]
    #[serde(rename = "matriculeCollab")]
    pub matricule_collab: String,
    #[sqlx(rename = "idPhase")]
    #[serde(rename = "idPhase")]
    pub id_phase: i32,
    #[sqlx(rename = "dateIntervention")]
    #[serde(rename = "dateIntervention")]
    pub date_intervention: NaiveDate,
    #[sqlx(rename = "natureTache")]
    #[serde(rename = "natureTache")]
    pub nature_tache: String,
    #[sqlx(rename = "nbHeures")]
    #[serde(rename = "nbHeures")]
    pub nb_heures: Decimal,
    #[sqlx(rename = "validationChefAgence")]
    #[serde(rename = "validationChefAgence")]
    pub validation_chef_agence: bool,
}

#[derive(Debug, Deserialize)]
pub struct CreateInterventionRequest {
    #[serde(rename = "matriculeCollab")]
    pub matricule_collab: String,
    #[serde(rename = "idPhase")]
    pub id_phase: i32,
    #[serde(rename = "dateIntervention")]
    pub date_intervention: NaiveDate,
    #[serde(rename = "natureTache")]
    pub nature_tache: String,
    #[serde(rename = "nbHeures")]
    pub nb_heures: Decimal,
}

#[derive(Debug, Deserialize)]
pub struct UpdateInterventionRequest {
    #[serde(rename = "natureTache")]
    pub nature_tache: String,
    #[serde(rename = "nbHeures")]
    pub nb_heures: Decimal,
}

#[derive(Debug, Deserialize)]
pub struct ValidateInterventionRequest {
    #[serde(rename = "validationChefAgence")]
    pub validation_chef_agence: bool,
}

// ============================================================================
// 8. DOSSIER_AUTORISATION & 9. AVIS_COMMISSION (RG7, RG8)
// ============================================================================
#[derive(Debug, Clone, Serialize, FromRow)]
pub struct DossierAutorisation {
    #[sqlx(rename = "numDossierRokhas")]
    #[serde(rename = "numDossierRokhas")]
    pub num_dossier_rokhas: String,
    #[sqlx(rename = "typeAutorisation")]
    #[serde(rename = "typeAutorisation")]
    pub type_autorisation: String,
    #[sqlx(rename = "dateDepot")]
    #[serde(rename = "dateDepot")]
    pub date_depot: NaiveDate,
    #[sqlx(rename = "statutGlobal")]
    #[serde(rename = "statutGlobal")]
    pub statut_global: String,
    #[sqlx(rename = "codeProjet")]
    #[serde(rename = "codeProjet")]
    pub code_projet: String,
    #[sqlx(rename = "matriculeSuivi")]
    #[serde(rename = "matriculeSuivi")]
    pub matricule_suivi: String,
}

#[derive(Debug, Clone, Serialize, FromRow)]
pub struct AvisCommission {
    #[sqlx(rename = "idAvis")]
    #[serde(rename = "idAvis")]
    pub id_avis: i32,
    pub organisme: String,
    #[sqlx(rename = "datePassage")]
    #[serde(rename = "datePassage")]
    pub date_passage: NaiveDate,
    #[sqlx(rename = "typeAvis")]
    #[serde(rename = "typeAvis")]
    pub type_avis: String,
    #[sqlx(rename = "motifReserves")]
    #[serde(rename = "motifReserves")]
    pub motif_reserves: Option<String>,
    #[sqlx(rename = "dateRelancePrevue")]
    #[serde(rename = "dateRelancePrevue")]
    pub date_relance_prevue: Option<NaiveDate>,
    #[sqlx(rename = "statutRelance")]
    #[serde(rename = "statutRelance")]
    pub statut_relance: String,
    #[sqlx(rename = "numDossierRokhas")]
    #[serde(rename = "numDossierRokhas")]
    pub num_dossier_rokhas: String,
}

#[derive(Debug, Serialize)]
pub struct DossierWithAvis {
    #[serde(flatten)]
    pub dossier: DossierAutorisation,
    pub avis: Vec<AvisCommission>,
}

#[derive(Debug, Deserialize)]
pub struct CreateDossierRequest {
    #[serde(rename = "numDossierRokhas")]
    pub num_dossier_rokhas: String,
    #[serde(rename = "typeAutorisation")]
    pub type_autorisation: String,
    #[serde(rename = "dateDepot")]
    pub date_depot: NaiveDate,
    #[serde(rename = "codeProjet")]
    pub code_projet: String,
    #[serde(rename = "matriculeSuivi")]
    pub matricule_suivi: String,
}

#[derive(Debug, Deserialize)]
pub struct UpdateDossierRequest {
    #[serde(rename = "typeAutorisation")]
    pub type_autorisation: String,
    #[serde(rename = "dateDepot")]
    pub date_depot: NaiveDate,
    #[serde(rename = "statutGlobal")]
    pub statut_global: String,
    #[serde(rename = "matriculeSuivi")]
    pub matricule_suivi: String,
}

#[derive(Debug, Deserialize)]
pub struct CreateAvisRequest {
    pub organisme: String,
    #[serde(rename = "datePassage")]
    pub date_passage: NaiveDate,
    #[serde(rename = "typeAvis")]
    pub type_avis: String,
    #[serde(rename = "motifReserves")]
    pub motif_reserves: Option<String>,
    #[serde(rename = "dateRelancePrevue")]
    pub date_relance_prevue: Option<NaiveDate>,
}

#[derive(Debug, Deserialize)]
pub struct UpdateAvisRelanceRequest {
    #[serde(rename = "statutRelance")]
    pub statut_relance: String,
    #[serde(rename = "dateRelancePrevue")]
    pub date_relance_prevue: Option<NaiveDate>,
    #[serde(rename = "motifReserves")]
    pub motif_reserves: Option<String>,
}

// ============================================================================
// 10. FACTURE & 11. REGLEMENT (RG9, RG10)
// ============================================================================
#[derive(Debug, Clone, Serialize, FromRow)]
pub struct Facture {
    #[sqlx(rename = "numFacture")]
    #[serde(rename = "numFacture")]
    pub num_facture: String,
    #[sqlx(rename = "dateEmission")]
    #[serde(rename = "dateEmission")]
    pub date_emission: NaiveDate,
    #[sqlx(rename = "typeFacture")]
    #[serde(rename = "typeFacture")]
    pub type_facture: String,
    #[sqlx(rename = "montantHT")]
    #[serde(rename = "montantHT")]
    pub montant_ht: Decimal,
    #[sqlx(rename = "tauxTVA")]
    #[serde(rename = "tauxTVA")]
    pub taux_tva: Decimal,
    #[sqlx(rename = "montantRetenue")]
    #[serde(rename = "montantRetenue")]
    pub montant_retenue: Decimal,
    #[sqlx(rename = "montantTTC")]
    #[serde(rename = "montantTTC")]
    pub montant_ttc: Decimal,
    #[sqlx(rename = "statutPaiement")]
    #[serde(rename = "statutPaiement")]
    pub statut_paiement: String,
    #[sqlx(rename = "idPhase")]
    #[serde(rename = "idPhase")]
    pub id_phase: i32,
}

#[derive(Debug, Clone, Serialize, FromRow)]
pub struct Reglement {
    #[sqlx(rename = "numReglement")]
    #[serde(rename = "numReglement")]
    pub num_reglement: String,
    #[sqlx(rename = "dateReglement")]
    #[serde(rename = "dateReglement")]
    pub date_reglement: NaiveDate,
    #[sqlx(rename = "montantRegle")]
    #[serde(rename = "montantRegle")]
    pub montant_regle: Decimal,
    #[sqlx(rename = "modePaiement")]
    #[serde(rename = "modePaiement")]
    pub mode_paiement: String,
    #[sqlx(rename = "referenceBancaire")]
    #[serde(rename = "referenceBancaire")]
    pub reference_bancaire: Option<String>,
    #[sqlx(rename = "numFacture")]
    #[serde(rename = "numFacture")]
    pub num_facture: String,
}

#[derive(Debug, Serialize)]
pub struct FactureWithReglements {
    #[serde(flatten)]
    pub facture: Facture,
    #[serde(rename = "montantEncaisse")]
    pub montant_encaisse: Decimal,
    #[serde(rename = "resteAEncaisser")]
    pub reste_a_encaisser: Decimal,
    pub reglements: Vec<Reglement>,
}

#[derive(Debug, Deserialize)]
pub struct CreateFactureRequest {
    #[serde(rename = "numFacture")]
    pub num_facture: String,
    #[serde(rename = "dateEmission")]
    pub date_emission: NaiveDate,
    #[serde(rename = "typeFacture")]
    pub type_facture: String,
    #[serde(rename = "montantHT")]
    pub montant_ht: Decimal,
    #[serde(rename = "tauxTVA")]
    pub taux_tva: Decimal,
    #[serde(rename = "montantRetenue")]
    pub montant_retenue: Decimal,
    #[serde(rename = "idPhase")]
    pub id_phase: i32,
}

#[derive(Debug, Deserialize)]
pub struct UpdateFactureRequest {
    #[serde(rename = "dateEmission")]
    pub date_emission: NaiveDate,
    #[serde(rename = "typeFacture")]
    pub type_facture: String,
    #[serde(rename = "montantHT")]
    pub montant_ht: Decimal,
    #[serde(rename = "tauxTVA")]
    pub taux_tva: Decimal,
    #[serde(rename = "montantRetenue")]
    pub montant_retenue: Decimal,
}

#[derive(Debug, Deserialize)]
pub struct CreateReglementRequest {
    #[serde(rename = "numReglement")]
    pub num_reglement: String,
    #[serde(rename = "dateReglement")]
    pub date_reglement: NaiveDate,
    #[serde(rename = "montantRegle")]
    pub montant_regle: Decimal,
    #[serde(rename = "modePaiement")]
    pub mode_paiement: String,
    #[serde(rename = "referenceBancaire")]
    pub reference_bancaire: Option<String>,
    #[serde(rename = "numFacture")]
    pub num_facture: String,
}

// ============================================================================
// Auth & Overview DTOs
// ============================================================================
#[derive(Debug, Deserialize)]
pub struct LoginRequest {
    #[serde(rename = "emailPro")]
    pub email_pro: String,
    pub password: String,
}

#[derive(Debug, Serialize)]
pub struct LoginResponse {
    pub token: String,
    pub user: Collaborateur,
}

#[derive(Debug, Deserialize)]
pub struct ChangePasswordRequest {
    #[serde(rename = "currentPassword")]
    pub current_password: String,
    #[serde(rename = "newPassword")]
    pub new_password: String,
}

#[derive(Debug, Serialize)]
pub struct TableCounts {
    #[serde(rename = "DEPARTEMENT")]
    pub departement: i64,
    #[serde(rename = "COLLABORATEUR")]
    pub collaborateur: i64,
    #[serde(rename = "CLIENT")]
    pub client: i64,
    #[serde(rename = "TERRAIN")]
    pub terrain: i64,
    #[serde(rename = "PROJET")]
    pub projet: i64,
    #[serde(rename = "PHASE_PROJET")]
    pub phase_projet: i64,
    #[serde(rename = "INTERVENTION")]
    pub intervention: i64,
    #[serde(rename = "DOSSIER_AUTORISATION")]
    pub dossier_autorisation: i64,
    #[serde(rename = "AVIS_COMMISSION")]
    pub avis_commission: i64,
    #[serde(rename = "FACTURE")]
    pub facture: i64,
    #[serde(rename = "REGLEMENT")]
    pub reglement: i64,
}

#[derive(Debug, Serialize)]
pub struct OverviewResponse {
    pub counts: TableCounts,
    #[serde(rename = "portefeuilleHonorairesHT")]
    pub portefeuille_honoraires_ht: Option<Decimal>,
    #[serde(rename = "totalFactureTTC")]
    pub total_facture_ttc: Option<Decimal>,
    #[serde(rename = "totalEncaisse")]
    pub total_encaisse: Option<Decimal>,
    #[serde(rename = "resteAEncaisser")]
    pub reste_a_encaisser: Option<Decimal>,
    #[serde(rename = "totalHeuresImputees")]
    pub total_heures_imputees: Decimal,
    #[serde(rename = "interventionsEnAttente")]
    pub interventions_en_attente: i64,
    #[serde(rename = "phasesValideesNonFacturees")]
    pub phases_validees_non_facturees: i64,
    #[serde(rename = "dossiersRokhasEnCours")]
    pub dossiers_rokhas_en_cours: i64,
}
