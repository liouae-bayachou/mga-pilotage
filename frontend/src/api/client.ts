import type {
  AvisCommission,
  Client,
  Collaborateur,
  Departement,
  DossierAutorisation,
  Facture,
  Intervention,
  LoginResponse,
  OverviewResponse,
  PhaseProjet,
  Projet,
  Reglement,
  Terrain,
} from '../types/models';

const API_BASE = import.meta.env.VITE_API_URL || '/api';
const TOKEN_KEY = 'mga_pilotage_jwt';

let unauthorizedHandler: ((reason: string) => void) | null = null;

export function setUnauthorizedHandler(handler: ((reason: string) => void) | null): void {
  unauthorizedHandler = handler;
}

export class ApiError extends Error {
  status: number;
  code?: string;

  constructor(message: string, status: number, code?: string) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

export function getStoredToken(): string | null {
  return localStorage.getItem(TOKEN_KEY);
}

export function setStoredToken(token: string | null): void {
  if (token) {
    localStorage.setItem(TOKEN_KEY, token);
  } else {
    localStorage.removeItem(TOKEN_KEY);
  }
}

async function request<T>(path: string, options: RequestInit = {}): Promise<T> {
  const token = getStoredToken();
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...(options.headers as Record<string, string> | undefined),
  };
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }

  const res = await fetch(`${API_BASE}${path}`, {
    ...options,
    headers,
  });

  if (res.status === 204) {
    return undefined as T;
  }

  const body = await res.json().catch(() => ({}));
  if (!res.ok) {
    const message = body.error || `Erreur serveur (${res.status})`;
    if (res.status === 401 && !path.startsWith('/auth/login')) {
      setStoredToken(null);
      unauthorizedHandler?.(message);
    }
    throw new ApiError(message, res.status, body.code);
  }

  return body as T;
}

export const api = {
  // Auth
  login: (emailPro: string, password: string) =>
    request<LoginResponse>('/auth/login', {
      method: 'POST',
      body: JSON.stringify({ emailPro, password }),
    }),
  me: () => request<Collaborateur>('/auth/me'),
  changePassword: (currentPassword: string, newPassword: string) =>
    request<{ message: string }>('/auth/change-password', {
      method: 'POST',
      body: JSON.stringify({ currentPassword, newPassword }),
    }),

  // Overview
  getOverview: () => request<OverviewResponse>('/overview'),

  // Départements
  listDepartements: () => request<Departement[]>('/departements'),
  createDepartement: (data: Departement) =>
    request<Departement>('/departements', {
      method: 'POST',
      body: JSON.stringify(data),
    }),
  updateDepartement: (codeDept: string, data: Omit<Departement, 'codeDept'>) =>
    request<Departement>(`/departements/${encodeURIComponent(codeDept)}`, {
      method: 'PUT',
      body: JSON.stringify(data),
    }),
  deleteDepartement: (codeDept: string) =>
    request<void>(`/departements/${encodeURIComponent(codeDept)}`, {
      method: 'DELETE',
    }),

  // Collaborateurs
  listCollaborateurs: () => request<Collaborateur[]>('/collaborateurs'),
  createCollaborateur: (
    data: Omit<Collaborateur, 'actif' | 'tauxHoraireCout'> & {
      tauxHoraireCout: number;
      password: string;
    },
  ) =>
    request<Collaborateur>('/collaborateurs', {
      method: 'POST',
      body: JSON.stringify(data),
    }),
  updateCollaborateur: (
    matricule: string,
    data: Omit<Collaborateur, 'matriculeCollab' | 'tauxHoraireCout'> & {
      tauxHoraireCout: number;
      password?: string;
    },
  ) =>
    request<Collaborateur>(`/collaborateurs/${encodeURIComponent(matricule)}`, {
      method: 'PUT',
      body: JSON.stringify(data),
    }),
  deleteCollaborateur: (matricule: string) =>
    request<void>(`/collaborateurs/${encodeURIComponent(matricule)}`, {
      method: 'DELETE',
    }),

  // Clients
  listClients: () => request<Client[]>('/clients'),
  createClient: (data: Client) =>
    request<Client>('/clients', { method: 'POST', body: JSON.stringify(data) }),
  updateClient: (codeClient: string, data: Omit<Client, 'codeClient'>) =>
    request<Client>(`/clients/${encodeURIComponent(codeClient)}`, {
      method: 'PUT',
      body: JSON.stringify(data),
    }),
  deleteClient: (codeClient: string) =>
    request<void>(`/clients/${encodeURIComponent(codeClient)}`, {
      method: 'DELETE',
    }),

  // Terrains (slash-safe query param)
  listTerrains: () => request<Terrain[]>('/terrains'),
  createTerrain: (data: Omit<Terrain, 'superficieM2'> & { superficieM2: number }) =>
    request<Terrain>('/terrains', { method: 'POST', body: JSON.stringify(data) }),
  updateTerrain: (
    titreFoncier: string,
    data: Omit<Terrain, 'titreFoncier' | 'superficieM2'> & { superficieM2: number },
  ) =>
    request<Terrain>(
      `/terrains/item?titreFoncier=${encodeURIComponent(titreFoncier)}`,
      { method: 'PUT', body: JSON.stringify(data) },
    ),
  deleteTerrain: (titreFoncier: string) =>
    request<void>(
      `/terrains/item?titreFoncier=${encodeURIComponent(titreFoncier)}`,
      { method: 'DELETE' },
    ),

  // Projets & Phases (slash-safe query param)
  listProjets: () => request<Projet[]>('/projets'),
  createProjet: (data: {
    codeProjet: string;
    intituleProjet: string;
    typeProjet: string;
    dateDebut: string;
    dateFinPrevue: string | null;
    montantHonorairesHT: number;
    codeClient: string;
    titreFoncier: string;
    matriculeArchitecte: string;
  }) =>
    request<Projet>('/projets', { method: 'POST', body: JSON.stringify(data) }),
  updateProjet: (
    codeProjet: string,
    data: {
      intituleProjet: string;
      typeProjet: string;
      dateDebut: string;
      dateFinPrevue: string | null;
      montantHonorairesHT: number;
      statutProjet: string;
      codeClient: string;
      titreFoncier: string;
      matriculeArchitecte: string;
    },
  ) =>
    request<Projet>(
      `/projets/item?codeProjet=${encodeURIComponent(codeProjet)}`,
      { method: 'PUT', body: JSON.stringify(data) },
    ),
  deleteProjet: (codeProjet: string) =>
    request<void>(
      `/projets/item?codeProjet=${encodeURIComponent(codeProjet)}`,
      { method: 'DELETE' },
    ),
  updatePhase: (
    idPhase: number,
    data: {
      budgetHeures: number;
      pourcentageHonoraires?: number;
      statutValidation: string;
      dateValidation: string | null;
    },
  ) =>
    request<PhaseProjet>(`/phases/${idPhase}`, {
      method: 'PUT',
      body: JSON.stringify(data),
    }),

  // Interventions (RG6 — clé composite)
  listInterventions: () => request<Intervention[]>('/interventions'),
  createIntervention: (data: {
    matriculeCollab: string;
    idPhase: number;
    dateIntervention: string;
    natureTache: string;
    nbHeures: number;
  }) =>
    request<Intervention>('/interventions', {
      method: 'POST',
      body: JSON.stringify(data),
    }),
  updateIntervention: (
    key: { matriculeCollab: string; idPhase: number; dateIntervention: string },
    data: { natureTache: string; nbHeures: number },
  ) =>
    request<Intervention>(
      `/interventions/item?matriculeCollab=${encodeURIComponent(key.matriculeCollab)}&idPhase=${key.idPhase}&dateIntervention=${encodeURIComponent(key.dateIntervention)}`,
      { method: 'PUT', body: JSON.stringify(data) },
    ),
  validateIntervention: (
    key: { matriculeCollab: string; idPhase: number; dateIntervention: string },
    validationChefAgence: boolean,
  ) =>
    request<Intervention>(
      `/interventions/validate?matriculeCollab=${encodeURIComponent(key.matriculeCollab)}&idPhase=${key.idPhase}&dateIntervention=${encodeURIComponent(key.dateIntervention)}`,
      { method: 'PATCH', body: JSON.stringify({ validationChefAgence }) },
    ),
  deleteIntervention: (key: {
    matriculeCollab: string;
    idPhase: number;
    dateIntervention: string;
  }) =>
    request<void>(
      `/interventions/item?matriculeCollab=${encodeURIComponent(key.matriculeCollab)}&idPhase=${key.idPhase}&dateIntervention=${encodeURIComponent(key.dateIntervention)}`,
      { method: 'DELETE' },
    ),

  // Autorisations & Commissions (RG7–RG8 — slash-safe query param)
  listDossiers: () => request<DossierAutorisation[]>('/dossiers'),
  createDossier: (data: {
    numDossierRokhas: string;
    typeAutorisation: string;
    dateDepot: string;
    codeProjet: string;
    matriculeSuivi: string;
  }) =>
    request<DossierAutorisation>('/dossiers', {
      method: 'POST',
      body: JSON.stringify(data),
    }),
  updateDossier: (
    num: string,
    data: {
      typeAutorisation: string;
      dateDepot: string;
      statutGlobal: string;
      matriculeSuivi: string;
    },
  ) =>
    request<DossierAutorisation>(
      `/dossiers/item?numDossierRokhas=${encodeURIComponent(num)}`,
      { method: 'PUT', body: JSON.stringify(data) },
    ),
  deleteDossier: (num: string) =>
    request<void>(
      `/dossiers/item?numDossierRokhas=${encodeURIComponent(num)}`,
      { method: 'DELETE' },
    ),
  createAvis: (
    numDossier: string,
    data: {
      organisme: string;
      datePassage: string;
      typeAvis: string;
      motifReserves: string | null;
      dateRelancePrevue: string | null;
    },
  ) =>
    request<DossierAutorisation>(
      `/dossiers/item/avis?numDossierRokhas=${encodeURIComponent(numDossier)}`,
      { method: 'POST', body: JSON.stringify(data) },
    ),
  updateAvisRelance: (
    idAvis: number,
    data: {
      statutRelance: string;
      dateRelancePrevue: string | null;
      motifReserves?: string | null;
    },
  ) =>
    request<AvisCommission>(`/avis/${idAvis}/relance`, {
      method: 'PATCH',
      body: JSON.stringify(data),
    }),
  deleteAvis: (idAvis: number) =>
    request<void>(`/avis/${idAvis}`, { method: 'DELETE' }),

  // Facturation & Règlements (RG9–RG10 — slash-safe query param)
  listFactures: () => request<Facture[]>('/factures'),
  createFacture: (data: {
    numFacture: string;
    dateEmission: string;
    typeFacture: string;
    montantHT: number;
    tauxTVA: number;
    montantRetenue: number;
    idPhase: number;
  }) =>
    request<Facture>('/factures', {
      method: 'POST',
      body: JSON.stringify(data),
    }),
  updateFacture: (
    num: string,
    data: {
      dateEmission: string;
      typeFacture: string;
      montantHT: number;
      tauxTVA: number;
      montantRetenue: number;
    },
  ) =>
    request<Facture>(
      `/factures/item?numFacture=${encodeURIComponent(num)}`,
      { method: 'PUT', body: JSON.stringify(data) },
    ),
  deleteFacture: (num: string) =>
    request<void>(
      `/factures/item?numFacture=${encodeURIComponent(num)}`,
      { method: 'DELETE' },
    ),
  listReglements: () => request<Reglement[]>('/reglements'),
  createReglement: (data: {
    numReglement: string;
    dateReglement: string;
    montantRegle: number;
    modePaiement: string;
    referenceBancaire: string | null;
    numFacture: string;
  }) =>
    request<Reglement>('/reglements', {
      method: 'POST',
      body: JSON.stringify(data),
    }),
  deleteReglement: (num: string) =>
    request<void>(
      `/reglements/item?numReglement=${encodeURIComponent(num)}`,
      { method: 'DELETE' },
    ),
};
