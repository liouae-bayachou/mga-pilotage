import React, { useState } from 'react';
import { Pencil, Plus, Trash2 } from 'lucide-react';
import { api } from '../api/client';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../components/Toast';
import { Modal } from '../components/Modal';
import { ConfirmModal } from '../components/ConfirmModal';
import { EmptyState } from '../components/EmptyState';
import { fmtNumber, nextSequentialCode } from '../utils/format';
import type {
  CategorieRole,
  Client,
  Collaborateur,
  Departement,
  Terrain,
  TypeClient,
} from '../types/models';

interface ReferentielsPageProps {
  clients: Client[];
  terrains: Terrain[];
  collaborateurs: Collaborateur[];
  departements: Departement[];
  onRefresh: () => Promise<void>;
}

type RefTab = 'clients' | 'terrains' | 'collaborateurs' | 'departements';

const CLIENT_TYPES: TypeClient[] = ['Particulier', 'Promoteur', 'Organisme Public'];
const ROLES: CategorieRole[] = [
  'Architecte',
  'Direction',
  'Projeteur',
  'Dessinateur',
  'Autorisations',
  'Administratif',
];

export const ReferentielsPage: React.FC<ReferentielsPageProps> = ({
  clients,
  terrains,
  collaborateurs,
  departements,
  onRefresh,
}) => {
  const { isDirection, canManageReferentiels, canViewSalaryRates } = useAuth();
  const { notify } = useToast();
  const [tab, setTab] = useState<RefTab>('clients');
  const [search, setSearch] = useState('');

  // Confirm Dialog state
  const [confirmState, setConfirmState] = useState<{
    title: string;
    message: string;
    action: () => Promise<void>;
  } | null>(null);

  // Client Modal
  const [clientModalOpen, setClientModalOpen] = useState(false);
  const [editingClient, setEditingClient] = useState<Client | null>(null);
  const [clientForm, setClientForm] = useState<Client>({
    codeClient: '',
    nomRaisonSociale: '',
    typeClient: 'Particulier',
    iceOuCin: '',
    telephone: '',
    adresseClient: '',
  });

  // Terrain Modal
  const [terrainModalOpen, setTerrainModalOpen] = useState(false);
  const [editingTerrain, setEditingTerrain] = useState<Terrain | null>(null);
  const [terrainForm, setTerrainForm] = useState({
    titreFoncier: '',
    commune: '',
    zoneUrbanistique: '',
    superficieM2: '',
    adresseTerrain: '',
  });

  // Collaborateur Modal
  const [collabModalOpen, setCollabModalOpen] = useState(false);
  const [editingCollab, setEditingCollab] = useState<Collaborateur | null>(null);
  const [collabForm, setCollabForm] = useState({
    matriculeCollab: '',
    nomCollab: '',
    prenomCollab: '',
    fonction: '',
    categorieRole: 'Architecte' as CategorieRole,
    numOrdreArchitecte: '',
    tauxHoraireCout: '',
    emailPro: '',
    password: '',
    actif: true,
    codeDept: 'ETU',
    matriculeResponsable: '',
  });

  // Departement Modal
  const [deptModalOpen, setDeptModalOpen] = useState(false);
  const [editingDept, setEditingDept] = useState<Departement | null>(null);
  const [deptForm, setDeptForm] = useState<Departement>({
    codeDept: '',
    nomDept: '',
    responsablePole: '',
  });

  const q = search.trim().toLowerCase();

  // ---- Handlers: Client ----
  const openCreateClient = () => {
    setEditingClient(null);
    setClientForm({
      codeClient: nextSequentialCode('CLI-', clients.map((c) => c.codeClient), 3),
      nomRaisonSociale: '',
      typeClient: 'Particulier',
      iceOuCin: '',
      telephone: '',
      adresseClient: '',
    });
    setClientModalOpen(true);
  };

  const openEditClient = (c: Client) => {
    setEditingClient(c);
    setClientForm({ ...c });
    setClientModalOpen(true);
  };

  const saveClient = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      if (editingClient) {
        await api.updateClient(editingClient.codeClient, {
          nomRaisonSociale: clientForm.nomRaisonSociale,
          typeClient: clientForm.typeClient,
          iceOuCin: clientForm.iceOuCin,
          telephone: clientForm.telephone,
          adresseClient: clientForm.adresseClient,
        });
        notify('Maître d’ouvrage mis à jour.', 'success');
      } else {
        await api.createClient(clientForm);
        notify('Maître d’ouvrage ajouté.', 'success');
      }
      setClientModalOpen(false);
      await onRefresh();
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Erreur client', 'danger');
    }
  };

  const askDeleteClient = (codeClient: string) => {
    setConfirmState({
      title: `Supprimer le client ${codeClient}`,
      message: `Voulez-vous vraiment supprimer le client ${codeClient} ? Cette action échoue s'il est lié à un projet existant.`,
      action: async () => {
        await api.deleteClient(codeClient);
        notify(`Client ${codeClient} supprimé.`, 'success');
        await onRefresh();
      },
    });
  };

  // ---- Handlers: Terrain ----
  const openCreateTerrain = () => {
    setEditingTerrain(null);
    setTerrainForm({
      titreFoncier: '',
      commune: '',
      zoneUrbanistique: '',
      superficieM2: '',
      adresseTerrain: '',
    });
    setTerrainModalOpen(true);
  };

  const openEditTerrain = (t: Terrain) => {
    setEditingTerrain(t);
    setTerrainForm({
      titreFoncier: t.titreFoncier,
      commune: t.commune,
      zoneUrbanistique: t.zoneUrbanistique,
      superficieM2: String(t.superficieM2),
      adresseTerrain: t.adresseTerrain,
    });
    setTerrainModalOpen(true);
  };

  const saveTerrain = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const payload = {
        commune: terrainForm.commune,
        zoneUrbanistique: terrainForm.zoneUrbanistique,
        superficieM2: Number(terrainForm.superficieM2),
        adresseTerrain: terrainForm.adresseTerrain,
      };
      if (editingTerrain) {
        await api.updateTerrain(editingTerrain.titreFoncier, payload);
        notify('Assiette foncière mise à jour.', 'success');
      } else {
        await api.createTerrain({
          titreFoncier: terrainForm.titreFoncier,
          ...payload,
        });
        notify('Assiette foncière ajoutée.', 'success');
      }
      setTerrainModalOpen(false);
      await onRefresh();
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Erreur terrain', 'danger');
    }
  };

  const askDeleteTerrain = (tf: string) => {
    setConfirmState({
      title: `Supprimer le terrain ${tf}`,
      message: `Confirmer la suppression de l'assiette foncière ${tf} ?`,
      action: async () => {
        await api.deleteTerrain(tf);
        notify(`Terrain ${tf} supprimé.`, 'success');
        await onRefresh();
      },
    });
  };

  // ---- Handlers: Collaborateur ----
  const openCreateCollab = () => {
    setEditingCollab(null);
    setCollabForm({
      matriculeCollab: nextSequentialCode(
        'COL-',
        collaborateurs.map((c) => c.matriculeCollab),
        3,
      ),
      nomCollab: '',
      prenomCollab: '',
      fonction: '',
      categorieRole: 'Architecte',
      numOrdreArchitecte: '',
      tauxHoraireCout: '',
      emailPro: '',
      password: '',
      actif: true,
      codeDept: departements[0]?.codeDept || 'DIR',
      matriculeResponsable: '',
    });
    setCollabModalOpen(true);
  };

  const openEditCollab = (c: Collaborateur) => {
    setEditingCollab(c);
    setCollabForm({
      matriculeCollab: c.matriculeCollab,
      nomCollab: c.nomCollab,
      prenomCollab: c.prenomCollab,
      fonction: c.fonction,
      categorieRole: c.categorieRole,
      numOrdreArchitecte: c.numOrdreArchitecte || '',
      tauxHoraireCout: c.tauxHoraireCout ?? '',
      emailPro: c.emailPro,
      password: '',
      actif: c.actif,
      codeDept: c.codeDept,
      matriculeResponsable: c.matriculeResponsable || '',
    });
    setCollabModalOpen(true);
  };

  const saveCollab = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      if (editingCollab) {
        await api.updateCollaborateur(editingCollab.matriculeCollab, {
          nomCollab: collabForm.nomCollab,
          prenomCollab: collabForm.prenomCollab,
          fonction: collabForm.fonction,
          categorieRole: collabForm.categorieRole,
          numOrdreArchitecte: collabForm.numOrdreArchitecte.trim() || null,
          tauxHoraireCout: Number(collabForm.tauxHoraireCout),
          emailPro: collabForm.emailPro,
          actif: collabForm.actif,
          codeDept: collabForm.codeDept,
          matriculeResponsable: collabForm.matriculeResponsable || null,
          password: collabForm.password.trim() || undefined,
        });
        notify('Collaborateur mis à jour.', 'success');
      } else {
        await api.createCollaborateur({
          matriculeCollab: collabForm.matriculeCollab,
          nomCollab: collabForm.nomCollab,
          prenomCollab: collabForm.prenomCollab,
          fonction: collabForm.fonction,
          categorieRole: collabForm.categorieRole,
          numOrdreArchitecte: collabForm.numOrdreArchitecte.trim() || null,
          tauxHoraireCout: Number(collabForm.tauxHoraireCout),
          emailPro: collabForm.emailPro,
          password: collabForm.password,
          codeDept: collabForm.codeDept,
          matriculeResponsable: collabForm.matriculeResponsable || null,
        });
        notify('Collaborateur créé avec accès applicatif.', 'success');
      }
      setCollabModalOpen(false);
      await onRefresh();
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Erreur collaborateur', 'danger');
    }
  };

  const askDeleteCollab = (matricule: string) => {
    setConfirmState({
      title: `Supprimer ${matricule}`,
      message: `Supprimer définitivement le collaborateur ${matricule} ? (Préférez la désactivation s'il a déjà des heures ou projets liés.)`,
      action: async () => {
        await api.deleteCollaborateur(matricule);
        notify(`Collaborateur ${matricule} supprimé.`, 'success');
        await onRefresh();
      },
    });
  };

  // ---- Handlers: Departement ----
  const openCreateDept = () => {
    setEditingDept(null);
    setDeptForm({ codeDept: '', nomDept: '', responsablePole: '' });
    setDeptModalOpen(true);
  };

  const openEditDept = (d: Departement) => {
    setEditingDept(d);
    setDeptForm({ ...d });
    setDeptModalOpen(true);
  };

  const saveDept = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      if (editingDept) {
        await api.updateDepartement(editingDept.codeDept, {
          nomDept: deptForm.nomDept,
          responsablePole: deptForm.responsablePole,
        });
        notify('Département mis à jour.', 'success');
      } else {
        await api.createDepartement(deptForm);
        notify('Département créé.', 'success');
      }
      setDeptModalOpen(false);
      await onRefresh();
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Erreur département', 'danger');
    }
  };

  const askDeleteDept = (code: string) => {
    setConfirmState({
      title: `Supprimer le département ${code}`,
      message: `Confirmer la suppression du département ${code} ?`,
      action: async () => {
        await api.deleteDepartement(code);
        notify(`Département ${code} supprimé.`, 'success');
        await onRefresh();
      },
    });
  };

  const runConfirm = async () => {
    if (!confirmState) return;
    const fn = confirmState.action;
    setConfirmState(null);
    try {
      await fn();
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Suppression impossible', 'danger');
    }
  };

  const filteredClients = clients.filter(
    (c) =>
      !q ||
      c.codeClient.toLowerCase().includes(q) ||
      c.nomRaisonSociale.toLowerCase().includes(q) ||
      c.iceOuCin.toLowerCase().includes(q),
  );

  const filteredTerrains = terrains.filter(
    (t) =>
      !q ||
      t.titreFoncier.toLowerCase().includes(q) ||
      t.commune.toLowerCase().includes(q) ||
      t.zoneUrbanistique.toLowerCase().includes(q),
  );

  const filteredCollabs = collaborateurs.filter(
    (c) =>
      !q ||
      c.matriculeCollab.toLowerCase().includes(q) ||
      `${c.prenomCollab} ${c.nomCollab}`.toLowerCase().includes(q) ||
      c.emailPro.toLowerCase().includes(q) ||
      (c.numOrdreArchitecte || '').toLowerCase().includes(q),
  );

  return (
    <div>
      <div style={{ display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: 12, marginBottom: 16 }}>
        <div className="tabs" style={{ marginBottom: 0 }}>
          <button type="button" className={`tab-btn ${tab === 'clients' ? 'active' : ''}`} onClick={() => setTab('clients')}>
            Clients ({clients.length})
          </button>
          <button type="button" className={`tab-btn ${tab === 'terrains' ? 'active' : ''}`} onClick={() => setTab('terrains')}>
            Terrains &amp; TF ({terrains.length})
          </button>
          <button type="button" className={`tab-btn ${tab === 'collaborateurs' ? 'active' : ''}`} onClick={() => setTab('collaborateurs')}>
            Équipe &amp; ONA ({collaborateurs.length})
          </button>
          <button type="button" className={`tab-btn ${tab === 'departements' ? 'active' : ''}`} onClick={() => setTab('departements')}>
            Départements ({departements.length})
          </button>
        </div>

        <div style={{ display: 'flex', gap: 10 }}>
          <input
            className="search-input"
            placeholder="Filtrer..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
          {tab === 'clients' && canManageReferentiels && (
            <button type="button" className="btn btn-primary" onClick={openCreateClient}>
              <Plus size={15} /> Nouveau Client
            </button>
          )}
          {tab === 'terrains' && canManageReferentiels && (
            <button type="button" className="btn btn-primary" onClick={openCreateTerrain}>
              <Plus size={15} /> Nouveau Terrain
            </button>
          )}
          {tab === 'collaborateurs' && isDirection && (
            <button type="button" className="btn btn-primary" onClick={openCreateCollab}>
              <Plus size={15} /> Nouveau Collaborateur
            </button>
          )}
          {tab === 'departements' && isDirection && (
            <button type="button" className="btn btn-primary" onClick={openCreateDept}>
              <Plus size={15} /> Nouveau Département
            </button>
          )}
        </div>
      </div>

      {/* CLIENTS */}
      {tab === 'clients' && (
        <div className="card">
          <div className="card-body no-pad">
            {filteredClients.length === 0 ? (
              <EmptyState
                title="Aucun Maître d’Ouvrage enregistré"
                description="Commencez par ajouter un client (particulier, promoteur ou organisme public) pour pouvoir créer vos projets (RG1)."
                action={
                  canManageReferentiels ? (
                    <button type="button" className="btn btn-primary" onClick={openCreateClient}>
                      <Plus size={15} /> Ajouter un Client
                    </button>
                  ) : undefined
                }
              />
            ) : (
              <div className="table-wrap">
                <table>
                  <thead>
                    <tr>
                      <th>Code</th>
                      <th>Nom / Raison Sociale</th>
                      <th>Type</th>
                      <th>ICE / CIN</th>
                      <th>Téléphone</th>
                      <th>Adresse</th>
                      {canManageReferentiels && <th className="text-right">Actions</th>}
                    </tr>
                  </thead>
                  <tbody>
                    {filteredClients.map((c) => (
                      <tr key={c.codeClient}>
                        <td className="mono" style={{ fontWeight: 600 }}>{c.codeClient}</td>
                        <td style={{ fontWeight: 600 }}>{c.nomRaisonSociale}</td>
                        <td><span className="badge badge-navy">{c.typeClient}</span></td>
                        <td className="mono">{c.iceOuCin}</td>
                        <td>{c.telephone}</td>
                        <td>{c.adresseClient}</td>
                        {canManageReferentiels && (
                          <td>
                            <div className="actions-row">
                              <button type="button" className="btn btn-secondary btn-sm" onClick={() => openEditClient(c)}>
                                <Pencil size={13} />
                              </button>
                              {isDirection && (
                                <button type="button" className="btn btn-danger btn-sm" onClick={() => askDeleteClient(c.codeClient)}>
                                  <Trash2 size={13} />
                                </button>
                              )}
                            </div>
                          </td>
                        )}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}

      {/* TERRAINS */}
      {tab === 'terrains' && (
        <div className="card">
          <div className="card-body no-pad">
            {filteredTerrains.length === 0 ? (
              <EmptyState
                title="Aucune assiette foncière enregistrée"
                description="Ajoutez un Titre Foncier ou une réquisition (RG2) avant de rattacher un projet."
                action={
                  canManageReferentiels ? (
                    <button type="button" className="btn btn-primary" onClick={openCreateTerrain}>
                      <Plus size={15} /> Ajouter un Terrain
                    </button>
                  ) : undefined
                }
              />
            ) : (
              <div className="table-wrap">
                <table>
                  <thead>
                    <tr>
                      <th>Titre Foncier / Réq.</th>
                      <th>Commune</th>
                      <th>Zone Urbanistique</th>
                      <th className="text-right">Superficie (m²)</th>
                      <th>Adresse</th>
                      {canManageReferentiels && <th className="text-right">Actions</th>}
                    </tr>
                  </thead>
                  <tbody>
                    {filteredTerrains.map((t) => (
                      <tr key={t.titreFoncier}>
                        <td className="mono" style={{ fontWeight: 600 }}>{t.titreFoncier}</td>
                        <td>{t.commune}</td>
                        <td><span className="badge badge-accent">{t.zoneUrbanistique}</span></td>
                        <td className="text-right num">{fmtNumber(t.superficieM2, 2)} m²</td>
                        <td>{t.adresseTerrain}</td>
                        {canManageReferentiels && (
                          <td>
                            <div className="actions-row">
                              <button type="button" className="btn btn-secondary btn-sm" onClick={() => openEditTerrain(t)}>
                                <Pencil size={13} />
                              </button>
                              {isDirection && (
                                <button type="button" className="btn btn-danger btn-sm" onClick={() => askDeleteTerrain(t.titreFoncier)}>
                                  <Trash2 size={13} />
                                </button>
                              )}
                            </div>
                          </td>
                        )}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}

      {/* COLLABORATEURS */}
      {tab === 'collaborateurs' && (
        <div className="card">
          <div className="card-body no-pad">
            <div className="table-wrap">
              <table>
                <thead>
                  <tr>
                    <th>Matricule</th>
                    <th>Collaborateur</th>
                    <th>Fonction &amp; Rôle</th>
                    <th>Pôle</th>
                    <th>N° Ordre (ONA)</th>
                    {canViewSalaryRates && <th className="text-right">Taux (MAD/h)</th>}
                    <th>Statut</th>
                    {isDirection && <th className="text-right">Actions</th>}
                  </tr>
                </thead>
                <tbody>
                  {filteredCollabs.map((c) => (
                    <tr key={c.matriculeCollab}>
                      <td className="mono" style={{ fontWeight: 600 }}>{c.matriculeCollab}</td>
                      <td>
                        <div style={{ fontWeight: 600 }}>{c.prenomCollab} {c.nomCollab}</div>
                        <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>{c.emailPro}</div>
                      </td>
                      <td>
                        <div>{c.fonction}</div>
                        <span className="badge badge-muted">{c.categorieRole}</span>
                      </td>
                      <td className="mono">{c.codeDept}</td>
                      <td>
                        {c.numOrdreArchitecte ? (
                          <span className="badge badge-success mono">{c.numOrdreArchitecte}</span>
                        ) : (
                          <span style={{ color: 'var(--text-muted)' }}>—</span>
                        )}
                      </td>
                      {canViewSalaryRates && (
                        <td className="text-right num">
                          {c.tauxHoraireCout !== null ? fmtNumber(c.tauxHoraireCout, 2) : '—'}
                        </td>
                      )}
                      <td>
                        <span className={`badge ${c.actif ? 'badge-success' : 'badge-danger'}`}>
                          {c.actif ? 'Actif' : 'Inactif'}
                        </span>
                      </td>
                      {isDirection && (
                        <td>
                          <div className="actions-row">
                            <button type="button" className="btn btn-secondary btn-sm" onClick={() => openEditCollab(c)}>
                              <Pencil size={13} />
                            </button>
                            <button type="button" className="btn btn-danger btn-sm" onClick={() => askDeleteCollab(c.matriculeCollab)}>
                              <Trash2 size={13} />
                            </button>
                          </div>
                        </td>
                      )}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* DEPARTEMENTS */}
      {tab === 'departements' && (
        <div className="card">
          <div className="card-body no-pad">
            <div className="table-wrap">
              <table>
                <thead>
                  <tr>
                    <th>Code</th>
                    <th>Département / Pôle</th>
                    <th>Responsable de Pôle</th>
                    {isDirection && <th className="text-right">Actions</th>}
                  </tr>
                </thead>
                <tbody>
                  {departements.map((d) => (
                    <tr key={d.codeDept}>
                      <td className="mono" style={{ fontWeight: 600 }}>{d.codeDept}</td>
                      <td style={{ fontWeight: 600 }}>{d.nomDept}</td>
                      <td>{d.responsablePole}</td>
                      {isDirection && (
                        <td>
                          <div className="actions-row">
                            <button type="button" className="btn btn-secondary btn-sm" onClick={() => openEditDept(d)}>
                              <Pencil size={13} />
                            </button>
                            <button type="button" className="btn btn-danger btn-sm" onClick={() => askDeleteDept(d.codeDept)}>
                              <Trash2 size={13} />
                            </button>
                          </div>
                        </td>
                      )}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* Modal Client */}
      <Modal
        open={clientModalOpen}
        title={editingClient ? `Modifier ${editingClient.codeClient}` : 'Nouveau Maître d’Ouvrage (CLIENT)'}
        subtitle="Référentiel client unique (RG1)"
        onClose={() => setClientModalOpen(false)}
      >
        <form onSubmit={saveClient}>
          <div className="form-grid">
            <div className="form-group">
              <label>Code Client (PK)</label>
              <input
                className="form-control mono"
                value={clientForm.codeClient}
                onChange={(e) => setClientForm({ ...clientForm, codeClient: e.target.value })}
                disabled={!!editingClient}
                required
              />
            </div>
            <div className="form-group">
              <label>Type de Client</label>
              <select
                className="form-control"
                value={clientForm.typeClient}
                onChange={(e) => setClientForm({ ...clientForm, typeClient: e.target.value as TypeClient })}
              >
                {CLIENT_TYPES.map((t) => (
                  <option key={t} value={t}>{t}</option>
                ))}
              </select>
            </div>
            <div className="form-group full">
              <label>Nom ou Raison Sociale</label>
              <input
                className="form-control"
                value={clientForm.nomRaisonSociale}
                onChange={(e) => setClientForm({ ...clientForm, nomRaisonSociale: e.target.value })}
                required
              />
            </div>
            <div className="form-group">
              <label>ICE ou CIN (Unique)</label>
              <input
                className="form-control mono"
                value={clientForm.iceOuCin}
                onChange={(e) => setClientForm({ ...clientForm, iceOuCin: e.target.value })}
                required
              />
            </div>
            <div className="form-group">
              <label>Téléphone</label>
              <input
                className="form-control"
                value={clientForm.telephone}
                onChange={(e) => setClientForm({ ...clientForm, telephone: e.target.value })}
                required
              />
            </div>
            <div className="form-group full">
              <label>Adresse</label>
              <input
                className="form-control"
                value={clientForm.adresseClient}
                onChange={(e) => setClientForm({ ...clientForm, adresseClient: e.target.value })}
                required
              />
            </div>
          </div>
          <div className="form-actions">
            <button type="button" className="btn btn-ghost" onClick={() => setClientModalOpen(false)}>Annuler</button>
            <button type="submit" className="btn btn-primary">Enregistrer</button>
          </div>
        </form>
      </Modal>

      {/* Modal Terrain */}
      <Modal
        open={terrainModalOpen}
        title={editingTerrain ? `Modifier ${editingTerrain.titreFoncier}` : 'Nouvelle Assiette Foncière (TERRAIN)'}
        subtitle="Identification par Titre Foncier ou Réquisition (RG2)"
        onClose={() => setTerrainModalOpen(false)}
      >
        <form onSubmit={saveTerrain}>
          <div className="form-grid">
            <div className="form-group">
              <label>Titre Foncier / Réquisition (PK)</label>
              <input
                className="form-control mono"
                placeholder="Ex : TF-12345/R"
                value={terrainForm.titreFoncier}
                onChange={(e) => setTerrainForm({ ...terrainForm, titreFoncier: e.target.value })}
                disabled={!!editingTerrain}
                required
              />
            </div>
            <div className="form-group">
              <label>Commune</label>
              <input
                className="form-control"
                placeholder="Ex : Rabat, Harhoura, Témara..."
                value={terrainForm.commune}
                onChange={(e) => setTerrainForm({ ...terrainForm, commune: e.target.value })}
                required
              />
            </div>
            <div className="form-group">
              <label>Zone Urbanistique</label>
              <input
                className="form-control"
                placeholder="Ex : D3 - Villa isolée"
                value={terrainForm.zoneUrbanistique}
                onChange={(e) => setTerrainForm({ ...terrainForm, zoneUrbanistique: e.target.value })}
                required
              />
            </div>
            <div className="form-group">
              <label>Superficie (m²)</label>
              <input
                type="number"
                step="0.01"
                min="1"
                className="form-control"
                value={terrainForm.superficieM2}
                onChange={(e) => setTerrainForm({ ...terrainForm, superficieM2: e.target.value })}
                required
              />
            </div>
            <div className="form-group full">
              <label>Adresse / Lotissement</label>
              <input
                className="form-control"
                value={terrainForm.adresseTerrain}
                onChange={(e) => setTerrainForm({ ...terrainForm, adresseTerrain: e.target.value })}
                required
              />
            </div>
          </div>
          <div className="form-actions">
            <button type="button" className="btn btn-ghost" onClick={() => setTerrainModalOpen(false)}>Annuler</button>
            <button type="submit" className="btn btn-primary">Enregistrer</button>
          </div>
        </form>
      </Modal>

      {/* Modal Collaborateur */}
      <Modal
        open={collabModalOpen}
        title={editingCollab ? `Modifier ${editingCollab.matriculeCollab}` : 'Nouveau Collaborateur (RG3 / RG4)'}
        subtitle="Rattachement à un département, hiérarchie anti-cycle et numéro ONA si architecte signataire"
        onClose={() => setCollabModalOpen(false)}
      >
        <form onSubmit={saveCollab}>
          <div className="form-grid">
            <div className="form-group">
              <label>Matricule (PK)</label>
              <input
                className="form-control mono"
                value={collabForm.matriculeCollab}
                onChange={(e) => setCollabForm({ ...collabForm, matriculeCollab: e.target.value })}
                disabled={!!editingCollab}
                required
              />
            </div>
            <div className="form-group">
              <label>Département (RG3)</label>
              <select
                className="form-control"
                value={collabForm.codeDept}
                onChange={(e) => setCollabForm({ ...collabForm, codeDept: e.target.value })}
              >
                {departements.map((d) => (
                  <option key={d.codeDept} value={d.codeDept}>{d.codeDept} — {d.nomDept}</option>
                ))}
              </select>
            </div>
            <div className="form-group">
              <label>Prénom</label>
              <input
                className="form-control"
                value={collabForm.prenomCollab}
                onChange={(e) => setCollabForm({ ...collabForm, prenomCollab: e.target.value })}
                required
              />
            </div>
            <div className="form-group">
              <label>Nom</label>
              <input
                className="form-control"
                value={collabForm.nomCollab}
                onChange={(e) => setCollabForm({ ...collabForm, nomCollab: e.target.value })}
                required
              />
            </div>
            <div className="form-group">
              <label>Fonction</label>
              <input
                className="form-control"
                value={collabForm.fonction}
                onChange={(e) => setCollabForm({ ...collabForm, fonction: e.target.value })}
                required
              />
            </div>
            <div className="form-group">
              <label>Catégorie Rôle</label>
              <select
                className="form-control"
                value={collabForm.categorieRole}
                onChange={(e) => setCollabForm({ ...collabForm, categorieRole: e.target.value as CategorieRole })}
              >
                {ROLES.map((r) => (
                  <option key={r} value={r}>{r}</option>
                ))}
              </select>
            </div>
            <div className="form-group">
              <label>N° Ordre Architecte ONA (optionnel — RG4)</label>
              <input
                className="form-control mono"
                placeholder="Ex : ONA-1420"
                value={collabForm.numOrdreArchitecte}
                onChange={(e) => setCollabForm({ ...collabForm, numOrdreArchitecte: e.target.value })}
              />
            </div>
            <div className="form-group">
              <label>Taux Horaire Coût (MAD/h)</label>
              <input
                type="number"
                step="0.5"
                min="1"
                className="form-control"
                value={collabForm.tauxHoraireCout}
                onChange={(e) => setCollabForm({ ...collabForm, tauxHoraireCout: e.target.value })}
                required
              />
            </div>
            <div className="form-group">
              <label>Email Professionnel (Login)</label>
              <input
                type="email"
                className="form-control"
                value={collabForm.emailPro}
                onChange={(e) => setCollabForm({ ...collabForm, emailPro: e.target.value })}
                required
              />
            </div>
            <div className="form-group">
              <label>Responsable Hiérarchique (RG3)</label>
              <select
                className="form-control"
                value={collabForm.matriculeResponsable}
                onChange={(e) => setCollabForm({ ...collabForm, matriculeResponsable: e.target.value })}
              >
                <option value="">Aucun (Direction)</option>
                {collaborateurs
                  .filter((c) => c.matriculeCollab !== collabForm.matriculeCollab)
                  .map((c) => (
                    <option key={c.matriculeCollab} value={c.matriculeCollab}>
                      {c.matriculeCollab} — {c.prenomCollab} {c.nomCollab}
                    </option>
                  ))}
              </select>
            </div>
            <div className="form-group">
              <label>
                {editingCollab ? 'Nouveau mot de passe (laisser vide si inchangé)' : 'Mot de passe initial (min. 8 car.)'}
              </label>
              <input
                type="password"
                className="form-control"
                minLength={editingCollab ? undefined : 8}
                value={collabForm.password}
                onChange={(e) => setCollabForm({ ...collabForm, password: e.target.value })}
                required={!editingCollab}
              />
            </div>
            {editingCollab && (
              <div className="form-group">
                <label>Statut du compte</label>
                <select
                  className="form-control"
                  value={collabForm.actif ? 'true' : 'false'}
                  onChange={(e) => setCollabForm({ ...collabForm, actif: e.target.value === 'true' })}
                >
                  <option value="true">Actif</option>
                  <option value="false">Désactivé (révocation immédiate)</option>
                </select>
              </div>
            )}
          </div>
          <div className="form-actions">
            <button type="button" className="btn btn-ghost" onClick={() => setCollabModalOpen(false)}>Annuler</button>
            <button type="submit" className="btn btn-primary">Enregistrer</button>
          </div>
        </form>
      </Modal>

      {/* Modal Departement */}
      <Modal
        open={deptModalOpen}
        title={editingDept ? `Modifier ${editingDept.codeDept}` : 'Nouveau Département (RG3)'}
        onClose={() => setDeptModalOpen(false)}
      >
        <form onSubmit={saveDept}>
          <div className="form-grid">
            <div className="form-group">
              <label>Code Département (PK)</label>
              <input
                className="form-control mono"
                value={deptForm.codeDept}
                onChange={(e) => setDeptForm({ ...deptForm, codeDept: e.target.value })}
                disabled={!!editingDept}
                required
              />
            </div>
            <div className="form-group">
              <label>Nom du Département</label>
              <input
                className="form-control"
                value={deptForm.nomDept}
                onChange={(e) => setDeptForm({ ...deptForm, nomDept: e.target.value })}
                required
              />
            </div>
            <div className="form-group full">
              <label>Responsable de Pôle</label>
              <input
                className="form-control"
                value={deptForm.responsablePole}
                onChange={(e) => setDeptForm({ ...deptForm, responsablePole: e.target.value })}
                required
              />
            </div>
          </div>
          <div className="form-actions">
            <button type="button" className="btn btn-ghost" onClick={() => setDeptModalOpen(false)}>Annuler</button>
            <button type="submit" className="btn btn-primary">Enregistrer</button>
          </div>
        </form>
      </Modal>

      <ConfirmModal
        open={!!confirmState}
        title={confirmState?.title || ''}
        message={confirmState?.message || ''}
        onConfirm={() => void runConfirm()}
        onCancel={() => setConfirmState(null)}
      />
    </div>
  );
};
