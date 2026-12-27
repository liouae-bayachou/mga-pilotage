export type CategorieRole =
  | 'Architecte'
  | 'Direction'
  | 'Projeteur'
  | 'Dessinateur'
  | 'Autorisations'
  | 'Administratif';

export type TypeClient = 'Particulier' | 'Promoteur' | 'Organisme Public';
export type TypeProjet = 'Villa' | 'Immeuble' | 'Lotissement' | 'Équipement';
export type StatutProjet = 'En cours' | 'En pause' | 'Livré' | 'Archivé';
export type CodePhase = 'ESQ' | 'APS' | 'APD' | 'PE' | 'DCE' | 'Chantier';
export type StatutValidation = 'En attente' | 'En cours' | 'Validée';
export type TypeAutorisation =
  | 'Permis de construire'
  | 'Autorisation de lotir'
  | 'Permis de démolir'
  | "Permis d'habiter";
export type StatutDossier =
  | 'En instruction'
  | 'En cours (Réserves)'
  | 'Sursis à statuer'
  | 'Accordé'
  | 'Refusé';
export type OrganismeCommission =
  | 'Agence Urbaine'
  | 'Commune'
  | 'Protection Civile'
  | 'Préfecture / Wilaya'
  | 'ONEE';
export type TypeAvis = 'Favorable' | 'Défavorable avec réserves' | 'Sursis à statuer';
export type StatutRelance = 'À relancer' | 'Relancé' | 'Clôturé';
export type TypeFacture = 'Acompte' | 'Situation' | 'Solde';
export type StatutPaiement = 'Impayée' | 'Partielle' | 'Payée';
export type ModePaiement = 'Virement' | 'Chèque' | 'Effet' | 'Espèces';

export interface Departement {
  codeDept: string;
  nomDept: string;
  responsablePole: string;
}

export interface Collaborateur {
  matriculeCollab: string;
  nomCollab: string;
  prenomCollab: string;
  fonction: string;
  categorieRole: CategorieRole;
  numOrdreArchitecte: string | null;
  tauxHoraireCout: string | null;
  emailPro: string;
  actif: boolean;
  codeDept: string;
  matriculeResponsable: string | null;
}

export interface Client {
  codeClient: string;
  nomRaisonSociale: string;
  typeClient: TypeClient;
  iceOuCin: string;
  telephone: string;
  adresseClient: string;
}

export interface Terrain {
  titreFoncier: string;
  commune: string;
  zoneUrbanistique: string;
  superficieM2: string;
  adresseTerrain: string;
}

export interface PhaseProjet {
  idPhase: number;
  codePhase: CodePhase;
  ordrePhase: number;
  pourcentageHonoraires: string;
  budgetHeures: string;
  statutValidation: StatutValidation;
  dateValidation: string | null;
  codeProjet: string;
}

export interface Projet {
  codeProjet: string;
  intituleProjet: string;
  typeProjet: TypeProjet;
  dateDebut: string;
  dateFinPrevue: string | null;
  montantHonorairesHT: string;
  statutProjet: StatutProjet;
  codeClient: string;
  titreFoncier: string;
  matriculeArchitecte: string;
  phases: PhaseProjet[];
}

export interface Intervention {
  matriculeCollab: string;
  idPhase: number;
  dateIntervention: string;
  natureTache: string;
  nbHeures: string;
  validationChefAgence: boolean;
}

export interface AvisCommission {
  idAvis: number;
  organisme: OrganismeCommission;
  datePassage: string;
  typeAvis: TypeAvis;
  motifReserves: string | null;
  dateRelancePrevue: string | null;
  statutRelance: StatutRelance;
  numDossierRokhas: string;
}

export interface DossierAutorisation {
  numDossierRokhas: string;
  typeAutorisation: TypeAutorisation;
  dateDepot: string;
  statutGlobal: StatutDossier;
  codeProjet: string;
  matriculeSuivi: string;
  avis: AvisCommission[];
}

export interface Reglement {
  numReglement: string;
  dateReglement: string;
  montantRegle: string;
  modePaiement: ModePaiement;
  referenceBancaire: string | null;
  numFacture: string;
}

export interface Facture {
  numFacture: string;
  dateEmission: string;
  typeFacture: TypeFacture;
  montantHT: string;
  tauxTVA: string;
  montantRetenue: string;
  montantTTC: string;
  statutPaiement: StatutPaiement;
  idPhase: number;
  montantEncaisse: string;
  resteAEncaisser: string;
  reglements: Reglement[];
}

export interface TableCounts {
  DEPARTEMENT: number;
  COLLABORATEUR: number;
  CLIENT: number;
  TERRAIN: number;
  PROJET: number;
  PHASE_PROJET: number;
  INTERVENTION: number;
  DOSSIER_AUTORISATION: number;
  AVIS_COMMISSION: number;
  FACTURE: number;
  REGLEMENT: number;
}

export interface OverviewResponse {
  counts: TableCounts;
  portefeuilleHonorairesHT: string | null;
  totalFactureTTC: string | null;
  totalEncaisse: string | null;
  resteAEncaisser: string | null;
  totalHeuresImputees: string;
  interventionsEnAttente: number;
  phasesValideesNonFacturees: number;
  dossiersRokhasEnCours: number;
}

export interface LoginResponse {
  token: string;
  user: Collaborateur;
}
