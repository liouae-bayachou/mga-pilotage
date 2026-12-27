import React, { useCallback, useEffect, useState } from 'react';
import { RefreshCw } from 'lucide-react';
import { api } from './api/client';
import { AuthProvider, useAuth } from './context/AuthContext';
import { ToastProvider, useToast } from './components/Toast';
import { Layout, type NavKey } from './components/Layout';
import { LoginPage } from './pages/LoginPage';
import { OverviewPage } from './pages/OverviewPage';
import { ReferentielsPage } from './pages/ReferentielsPage';
import { ProjetsPage } from './pages/ProjetsPage';
import { InterventionsPage } from './pages/InterventionsPage';
import { AutorisationsPage } from './pages/AutorisationsPage';
import { FacturationPage } from './pages/FacturationPage';
import type {
  Client,
  Collaborateur,
  Departement,
  DossierAutorisation,
  Facture,
  Intervention,
  OverviewResponse,
  Projet,
  Terrain,
} from './types/models';

const VALID_NAV_KEYS: NavKey[] = [
  'overview',
  'referentiels',
  'projets',
  'interventions',
  'autorisations',
  'facturation',
];

function navFromPathname(pathname: string): NavKey {
  const seg = pathname.replace(/^\/+/, '').split('/')[0] as NavKey;
  return VALID_NAV_KEYS.includes(seg) ? seg : 'overview';
}

const PAGE_META: Record<NavKey, { title: string; subtitle: string }> = {
  overview: {
    title: 'Vue d’Ensemble Opérationnelle',
    subtitle: 'Socle relationnel MySQL 3FN (11 tables) — prêt pour la saisie de vos données réelles',
  },
  referentiels: {
    title: 'Référentiels & Équipe',
    subtitle: 'Maîtres d’Ouvrage (RG1), Assiettes Foncières (RG2), Équipe & ONA (RG3–RG4)',
  },
  projets: {
    title: 'Projets & Phases Architecturales',
    subtitle: 'Cycle séquentiel ESQ → APS → APD → PE → DCE → Chantier (RG1–RG5)',
  },
  interventions: {
    title: 'Heures & Imputations',
    subtitle: 'Saisie analytique par phase et validation Chef d’Agence (RG6)',
  },
  autorisations: {
    title: 'Autorisations & Circuit Rokhas',
    subtitle: 'Dossiers administratifs, passages en commissions et relances (RG7–RG8)',
  },
  facturation: {
    title: 'Facturation & Règlements',
    subtitle: 'Couplage strict Phase validée → Facture (RG9) et multi-règlements (RG10)',
  },
};

const AuthenticatedApp: React.FC = () => {
  const { user, loading: authLoading, canManageFinance } = useAuth();
  const { notify } = useToast();

  const [nav, setNav] = useState<NavKey>(() => navFromPathname(window.location.pathname));
  const [syncing, setSyncing] = useState(false);

  const [overview, setOverview] = useState<OverviewResponse | null>(null);
  const [departements, setDepartements] = useState<Departement[]>([]);
  const [collaborateurs, setCollaborateurs] = useState<Collaborateur[]>([]);
  const [clients, setClients] = useState<Client[]>([]);
  const [terrains, setTerrains] = useState<Terrain[]>([]);
  const [projets, setProjets] = useState<Projet[]>([]);
  const [interventions, setInterventions] = useState<Intervention[]>([]);
  const [dossiers, setDossiers] = useState<DossierAutorisation[]>([]);
  const [factures, setFactures] = useState<Facture[]>([]);

  const navigate = useCallback((key: NavKey) => {
    const safeKey = key === 'facturation' && !canManageFinance ? 'overview' : key;
    setNav(safeKey);
    const targetPath = `/${safeKey}`;
    if (window.location.pathname !== targetPath) {
      window.history.pushState({ nav: safeKey }, '', targetPath);
    }
  }, [canManageFinance]);

  useEffect(() => {
    const onPopState = () => {
      const next = navFromPathname(window.location.pathname);
      setNav(next === 'facturation' && !canManageFinance ? 'overview' : next);
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, [canManageFinance]);

  useEffect(() => {
    if (user && nav === 'facturation' && !canManageFinance) {
      navigate('overview');
    }
  }, [user, nav, canManageFinance, navigate]);

  // Chargement ciblé par domaine (évite de recharger les 9 endpoints à chaque mutation)
  const refreshReferentiels = useCallback(async () => {
    const [ov, depts, cols, clis, ters] = await Promise.all([
      api.getOverview(),
      api.listDepartements(),
      api.listCollaborateurs(),
      api.listClients(),
      api.listTerrains(),
    ]);
    setOverview(ov);
    setDepartements(depts);
    setCollaborateurs(cols);
    setClients(clis);
    setTerrains(ters);
  }, []);

  const refreshProjets = useCallback(async () => {
    const [ov, prjs] = await Promise.all([api.getOverview(), api.listProjets()]);
    setOverview(ov);
    setProjets(prjs);
  }, []);

  const refreshInterventions = useCallback(async () => {
    const [ov, intervs] = await Promise.all([api.getOverview(), api.listInterventions()]);
    setOverview(ov);
    setInterventions(intervs);
  }, []);

  const refreshDossiers = useCallback(async () => {
    const [ov, doss] = await Promise.all([api.getOverview(), api.listDossiers()]);
    setOverview(ov);
    setDossiers(doss);
  }, []);

  const refreshFactures = useCallback(async () => {
    if (!canManageFinance) return;
    const [ov, facs] = await Promise.all([api.getOverview(), api.listFactures()]);
    setOverview(ov);
    setFactures(facs);
  }, [canManageFinance]);

  const loadAll = useCallback(async () => {
    if (!user) return;
    setSyncing(true);
    try {
      const [ov, depts, cols, clis, ters, prjs, intervs, doss] = await Promise.all([
        api.getOverview(),
        api.listDepartements(),
        api.listCollaborateurs(),
        api.listClients(),
        api.listTerrains(),
        api.listProjets(),
        api.listInterventions(),
        api.listDossiers(),
      ]);
      setOverview(ov);
      setDepartements(depts);
      setCollaborateurs(cols);
      setClients(clis);
      setTerrains(ters);
      setProjets(prjs);
      setInterventions(intervs);
      setDossiers(doss);

      if (canManageFinance) {
        const facs = await api.listFactures();
        setFactures(facs);
      } else {
        setFactures([]);
      }
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Erreur chargement des données', 'danger');
    } finally {
      setSyncing(false);
    }
  }, [user, canManageFinance, notify]);

  useEffect(() => {
    if (user) {
      void loadAll();
    }
  }, [user, loadAll]);

  if (authLoading) {
    return (
      <div className="login-shell">
        <div style={{ color: '#FFFFFF', fontWeight: 600 }}>Chargement de la session...</div>
      </div>
    );
  }

  if (!user) {
    return <LoginPage />;
  }

  const meta = PAGE_META[nav];

  return (
    <Layout
      active={nav}
      onNavigate={navigate}
      title={meta.title}
      subtitle={meta.subtitle}
      overview={overview}
      headerAction={
        <button
          type="button"
          className="btn btn-secondary"
          onClick={() => void loadAll()}
          disabled={syncing}
        >
          <RefreshCw size={14} /> {syncing ? 'Synchronisation...' : 'Actualiser'}
        </button>
      }
    >
      {nav === 'overview' && <OverviewPage overview={overview} onNavigate={navigate} />}
      {nav === 'referentiels' && (
        <ReferentielsPage
          clients={clients}
          terrains={terrains}
          collaborateurs={collaborateurs}
          departements={departements}
          onRefresh={refreshReferentiels}
        />
      )}
      {nav === 'projets' && (
        <ProjetsPage
          projets={projets}
          clients={clients}
          terrains={terrains}
          collaborateurs={collaborateurs}
          interventions={interventions}
          factures={factures}
          onRefresh={refreshProjets}
        />
      )}
      {nav === 'interventions' && (
        <InterventionsPage
          interventions={interventions}
          projets={projets}
          collaborateurs={collaborateurs}
          onRefresh={refreshInterventions}
        />
      )}
      {nav === 'autorisations' && (
        <AutorisationsPage
          dossiers={dossiers}
          projets={projets}
          collaborateurs={collaborateurs}
          onRefresh={refreshDossiers}
        />
      )}
      {nav === 'facturation' && canManageFinance && (
        <FacturationPage factures={factures} projets={projets} onRefresh={refreshFactures} />
      )}
    </Layout>
  );
};

export const App: React.FC = () => (
  <AuthProvider>
    <ToastProvider>
      <AuthenticatedApp />
    </ToastProvider>
  </AuthProvider>
);

export default App;
