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
  const { user, loading: authLoading } = useAuth();
  const { notify } = useToast();

  const [nav, setNav] = useState<NavKey>('overview');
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

  const loadAll = useCallback(async () => {
    if (!user) return;
    setSyncing(true);
    try {
      const [ov, depts, cols, clis, ters, prjs, intervs, doss, facs] = await Promise.all([
        api.getOverview(),
        api.listDepartements(),
        api.listCollaborateurs(),
        api.listClients(),
        api.listTerrains(),
        api.listProjets(),
        api.listInterventions(),
        api.listDossiers(),
        api.listFactures(),
      ]);
      setOverview(ov);
      setDepartements(depts);
      setCollaborateurs(cols);
      setClients(clis);
      setTerrains(ters);
      setProjets(prjs);
      setInterventions(intervs);
      setDossiers(doss);
      setFactures(facs);
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Erreur chargement des données', 'danger');
    } finally {
      setSyncing(false);
    }
  }, [user, notify]);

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
      onNavigate={setNav}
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
      {nav === 'overview' && <OverviewPage overview={overview} onNavigate={setNav} />}
      {nav === 'referentiels' && (
        <ReferentielsPage
          clients={clients}
          terrains={terrains}
          collaborateurs={collaborateurs}
          departements={departements}
          onRefresh={loadAll}
        />
      )}
      {nav === 'projets' && (
        <ProjetsPage
          projets={projets}
          clients={clients}
          terrains={terrains}
          collaborateurs={collaborateurs}
          onRefresh={loadAll}
        />
      )}
      {nav === 'interventions' && (
        <InterventionsPage
          interventions={interventions}
          projets={projets}
          collaborateurs={collaborateurs}
          onRefresh={loadAll}
        />
      )}
      {nav === 'autorisations' && (
        <AutorisationsPage
          dossiers={dossiers}
          projets={projets}
          collaborateurs={collaborateurs}
          onRefresh={loadAll}
        />
      )}
      {nav === 'facturation' && (
        <FacturationPage factures={factures} projets={projets} onRefresh={loadAll} />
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
