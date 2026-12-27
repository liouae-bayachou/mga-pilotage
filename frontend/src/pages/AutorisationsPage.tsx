import React, { useState } from 'react';
import { Pencil, Plus, RotateCw, Trash2 } from 'lucide-react';
import { api } from '../api/client';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../components/Toast';
import { Modal } from '../components/Modal';
import { ConfirmModal } from '../components/ConfirmModal';
import { EmptyState } from '../components/EmptyState';
import { fmtDate, todayISO } from '../utils/format';
import type {
  AvisCommission,
  Collaborateur,
  DossierAutorisation,
  OrganismeCommission,
  Projet,
  StatutDossier,
  TypeAutorisation,
  TypeAvis,
} from '../types/models';

interface AutorisationsPageProps {
  dossiers: DossierAutorisation[];
  projets: Projet[];
  collaborateurs: Collaborateur[];
  onRefresh: () => Promise<void>;
}

const TYPES_AUTH: TypeAutorisation[] = [
  'Permis de construire',
  'Autorisation de lotir',
  'Permis de démolir',
  "Permis d'habiter",
];
const STATUTS_DOSSIER: StatutDossier[] = [
  'En instruction',
  'En cours (Réserves)',
  'Sursis à statuer',
  'Accordé',
  'Refusé',
];
const ORGANISMES: OrganismeCommission[] = [
  'Agence Urbaine',
  'Commune',
  'Protection Civile',
  'Préfecture / Wilaya',
  'ONEE',
];
const TYPES_AVIS: TypeAvis[] = [
  'Favorable',
  'Défavorable avec réserves',
  'Sursis à statuer',
];

export const AutorisationsPage: React.FC<AutorisationsPageProps> = ({
  dossiers,
  projets,
  collaborateurs,
  onRefresh,
}) => {
  const { user, isDirection, canManageAutorisations } = useAuth();
  const { notify } = useToast();

  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<string>('ALL');
  const [confirmState, setConfirmState] = useState<{
    title: string;
    message: string;
    action: () => Promise<void>;
  } | null>(null);

  const projetMap = new Map(projets.map((p) => [p.codeProjet, p]));
  const collabMap = new Map(collaborateurs.map((c) => [c.matriculeCollab, c]));

  // Dossier Modal
  const [dossierModalOpen, setDossierModalOpen] = useState(false);
  const [editingDossier, setEditingDossier] = useState<DossierAutorisation | null>(null);
  const [dossierForm, setDossierForm] = useState({
    numDossierRokhas: '',
    typeAutorisation: 'Permis de construire' as TypeAutorisation,
    dateDepot: todayISO(),
    statutGlobal: 'En instruction' as StatutDossier,
    codeProjet: '',
    matriculeSuivi: '',
  });

  // Avis Modal
  const [avisTargetDossier, setAvisTargetDossier] = useState<string | null>(null);
  const [avisForm, setAvisForm] = useState({
    organisme: 'Agence Urbaine' as OrganismeCommission,
    datePassage: todayISO(),
    typeAvis: 'Favorable' as TypeAvis,
    motifReserves: '',
    dateRelancePrevue: '',
  });

  const openCreateDossier = () => {
    setEditingDossier(null);
    setDossierForm({
      numDossierRokhas: '',
      typeAutorisation: 'Permis de construire',
      dateDepot: todayISO(),
      statutGlobal: 'En instruction',
      codeProjet: projets[0]?.codeProjet || '',
      matriculeSuivi: user?.matriculeCollab || collaborateurs[0]?.matriculeCollab || '',
    });
    setDossierModalOpen(true);
  };

  const openEditDossier = (d: DossierAutorisation) => {
    setEditingDossier(d);
    setDossierForm({
      numDossierRokhas: d.numDossierRokhas,
      typeAutorisation: d.typeAutorisation,
      dateDepot: d.dateDepot,
      statutGlobal: d.statutGlobal,
      codeProjet: d.codeProjet,
      matriculeSuivi: d.matriculeSuivi,
    });
    setDossierModalOpen(true);
  };

  const saveDossier = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      if (editingDossier) {
        await api.updateDossier(editingDossier.numDossierRokhas, {
          typeAutorisation: dossierForm.typeAutorisation,
          dateDepot: dossierForm.dateDepot,
          statutGlobal: dossierForm.statutGlobal,
          matriculeSuivi: dossierForm.matriculeSuivi,
        });
        notify(`Dossier ${editingDossier.numDossierRokhas} mis à jour.`, 'success');
      } else {
        await api.createDossier({
          numDossierRokhas: dossierForm.numDossierRokhas,
          typeAutorisation: dossierForm.typeAutorisation,
          dateDepot: dossierForm.dateDepot,
          codeProjet: dossierForm.codeProjet,
          matriculeSuivi: dossierForm.matriculeSuivi,
        });
        notify(`Dossier Rokhas ${dossierForm.numDossierRokhas} enregistré.`, 'success');
      }
      setDossierModalOpen(false);
      await onRefresh();
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Erreur dossier Rokhas', 'danger');
    }
  };

  const askDeleteDossier = (num: string) => {
    setConfirmState({
      title: `Supprimer le dossier ${num}`,
      message: `Confirmer la suppression du dossier Rokhas ${num} ? (Refusée s'il contient encore des avis de commission.)`,
      action: async () => {
        await api.deleteDossier(num);
        notify(`Dossier ${num} supprimé.`, 'success');
        await onRefresh();
      },
    });
  };

  const openCreateAvis = (numDossier: string) => {
    setAvisTargetDossier(numDossier);
    setAvisForm({
      organisme: 'Agence Urbaine',
      datePassage: todayISO(),
      typeAvis: 'Favorable',
      motifReserves: '',
      dateRelancePrevue: '',
    });
  };

  const saveAvis = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!avisTargetDossier) return;
    try {
      await api.createAvis(avisTargetDossier, {
        organisme: avisForm.organisme,
        datePassage: avisForm.datePassage,
        typeAvis: avisForm.typeAvis,
        motifReserves: avisForm.motifReserves.trim() || null,
        dateRelancePrevue:
          avisForm.typeAvis === 'Favorable' ? null : avisForm.dateRelancePrevue || null,
      });
      notify(`Avis ${avisForm.typeAvis} enregistré sur ${avisTargetDossier}.`, 'success');
      setAvisTargetDossier(null);
      await onRefresh();
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Erreur avis commission', 'danger');
    }
  };

  const markRelanced = async (avis: AvisCommission) => {
    const nextDate = new Date();
    nextDate.setDate(nextDate.getDate() + 10);
    const iso = nextDate.toISOString().slice(0, 10);
    try {
      await api.updateAvisRelance(avis.idAvis, {
        statutRelance: 'Relancé',
        dateRelancePrevue: iso,
      });
      notify(`Relance enregistrée (prochaine échéance : ${fmtDate(iso)}).`, 'success');
      await onRefresh();
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Erreur relance', 'danger');
    }
  };

  const askDeleteAvis = (idAvis: number) => {
    setConfirmState({
      title: `Supprimer l’avis #${idAvis}`,
      message: 'Supprimer cet avis de commission et recalculer le statut global du dossier ?',
      action: async () => {
        await api.deleteAvis(idAvis);
        notify('Avis supprimé et statut du dossier recalculé.', 'success');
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

  const badgeForDossier = (status: StatutDossier) => {
    if (status === 'Accordé') return 'badge-success';
    if (status === 'En cours (Réserves)' || status === 'Refusé') return 'badge-danger';
    if (status === 'Sursis à statuer') return 'badge-warn';
    return 'badge-info';
  };

  const q = search.trim().toLowerCase();
  const filtered = dossiers.filter((d) => {
    if (statusFilter !== 'ALL' && d.statutGlobal !== statusFilter) return false;
    if (!q) return true;
    const prj = projetMap.get(d.codeProjet);
    return (
      d.numDossierRokhas.toLowerCase().includes(q) ||
      d.codeProjet.toLowerCase().includes(q) ||
      d.typeAutorisation.toLowerCase().includes(q) ||
      (prj ? prj.intituleProjet.toLowerCase().includes(q) : false) ||
      (prj ? prj.titreFoncier.toLowerCase().includes(q) : false)
    );
  });

  return (
    <div>
      <div style={{ display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: 12, marginBottom: 16 }}>
        <div className="tabs" style={{ marginBottom: 0 }}>
          <button
            type="button"
            className={`tab-btn ${statusFilter === 'ALL' ? 'active' : ''}`}
            onClick={() => setStatusFilter('ALL')}
          >
            Tous ({dossiers.length})
          </button>
          {STATUTS_DOSSIER.map((s) => (
            <button
              key={s}
              type="button"
              className={`tab-btn ${statusFilter === s ? 'active' : ''}`}
              onClick={() => setStatusFilter(s)}
            >
              {s}
            </button>
          ))}
        </div>

        <div style={{ display: 'flex', gap: 10 }}>
          <input
            className="search-input"
            placeholder="Filtrer n° Rokhas, projet, TF..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
          {canManageAutorisations && (
            <button
              type="button"
              className="btn btn-primary"
              onClick={openCreateDossier}
              disabled={projets.length === 0}
              title={projets.length === 0 ? 'Créez d’abord un projet' : undefined}
            >
              <Plus size={15} /> Nouveau Dossier Rokhas
            </button>
          )}
        </div>
      </div>

      {filtered.length === 0 ? (
        <div className="card">
          <div className="card-body">
            <EmptyState
              title="Aucun dossier d’autorisation Rokhas correspondant"
              description="Créez un dossier d’autorisation lié à un projet (RG7) et historisez chaque passage en commission (RG8)."
              action={
                canManageAutorisations && projets.length > 0 ? (
                  <button type="button" className="btn btn-primary" onClick={openCreateDossier}>
                    <Plus size={15} /> Créer un Dossier Rokhas
                  </button>
                ) : undefined
              }
            />
          </div>
        </div>
      ) : (
        filtered.map((d) => {
          const prj = projetMap.get(d.codeProjet);
          const suivi = collabMap.get(d.matriculeSuivi);
          return (
            <div key={d.numDossierRokhas} className="card">
              <div className="card-header">
                <div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                    <span className="mono" style={{ fontWeight: 700, color: 'var(--accent)' }}>
                      {d.numDossierRokhas}
                    </span>
                    <span className={`badge ${badgeForDossier(d.statutGlobal)}`}>
                      {d.statutGlobal}
                    </span>
                    <span className="badge badge-muted">{d.typeAutorisation}</span>
                  </div>
                  <p className="card-subtitle" style={{ marginTop: 4 }}>
                    Projet : <strong>{prj ? `${prj.codeProjet} — ${prj.intituleProjet}` : d.codeProjet}</strong>
                    {prj ? ` · TF ${prj.titreFoncier}` : ''} · Déposé le {fmtDate(d.dateDepot)} ·
                    Suivi : {suivi ? `${suivi.prenomCollab} ${suivi.nomCollab}` : d.matriculeSuivi}
                  </p>
                </div>

                <div className="actions-row">
                  {canManageAutorisations && (
                    <>
                      <button
                        type="button"
                        className="btn btn-navy btn-sm"
                        onClick={() => openCreateAvis(d.numDossierRokhas)}
                      >
                        <Plus size={13} /> Avis Commission
                      </button>
                      <button
                        type="button"
                        className="btn btn-secondary btn-sm"
                        onClick={() => openEditDossier(d)}
                      >
                        <Pencil size={13} />
                      </button>
                    </>
                  )}
                  {isDirection && (
                    <button
                      type="button"
                      className="btn btn-danger btn-sm"
                      onClick={() => askDeleteDossier(d.numDossierRokhas)}
                    >
                      <Trash2 size={13} />
                    </button>
                  )}
                </div>
              </div>

              <div className="card-body no-pad">
                {d.avis.length === 0 ? (
                  <div style={{ padding: '16px 20px', fontSize: 13, color: 'var(--text-muted)' }}>
                    Aucun passage en commission enregistré pour ce dossier.
                  </div>
                ) : (
                  <div className="table-wrap">
                    <table>
                      <thead>
                        <tr>
                          <th>Séance</th>
                          <th>Organisme</th>
                          <th>Décision</th>
                          <th>Motif / Réserves</th>
                          <th>Relance</th>
                          {canManageAutorisations && <th className="text-right">Actions</th>}
                        </tr>
                      </thead>
                      <tbody>
                        {d.avis.map((a) => (
                          <tr key={a.idAvis}>
                            <td className="mono">{fmtDate(a.datePassage)}</td>
                            <td style={{ fontWeight: 600 }}>{a.organisme}</td>
                            <td>
                              <span
                                className={`badge ${
                                  a.typeAvis === 'Favorable'
                                    ? 'badge-success'
                                    : a.typeAvis === 'Sursis à statuer'
                                    ? 'badge-warn'
                                    : 'badge-danger'
                                }`}
                              >
                                {a.typeAvis}
                              </span>
                            </td>
                            <td>{a.motifReserves || '—'}</td>
                            <td>
                              <span
                                className={`badge ${
                                  a.statutRelance === 'Clôturé'
                                    ? 'badge-muted'
                                    : a.statutRelance === 'Relancé'
                                    ? 'badge-info'
                                    : 'badge-danger'
                                }`}
                              >
                                {a.statutRelance}
                              </span>
                              {a.dateRelancePrevue && (
                                <div style={{ fontSize: 11, color: 'var(--text-muted)', marginTop: 2 }}>
                                  Prévue : {fmtDate(a.dateRelancePrevue)}
                                </div>
                              )}
                            </td>
                            {canManageAutorisations && (
                              <td>
                                <div className="actions-row">
                                  {a.statutRelance !== 'Clôturé' && (
                                    <button
                                      type="button"
                                      className="btn btn-secondary btn-sm"
                                      onClick={() => markRelanced(a)}
                                    >
                                      <RotateCw size={13} /> Relancer
                                    </button>
                                  )}
                                  <button
                                    type="button"
                                    className="btn btn-danger btn-sm"
                                    onClick={() => askDeleteAvis(a.idAvis)}
                                  >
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
                )}
              </div>
            </div>
          );
        })
      )}

      {/* Modal Dossier */}
      <Modal
        open={dossierModalOpen}
        title={
          editingDossier
            ? `Modifier ${editingDossier.numDossierRokhas}`
            : 'Nouveau Dossier d’Autorisation Rokhas (RG7)'
        }
        onClose={() => setDossierModalOpen(false)}
      >
        <form onSubmit={saveDossier}>
          <div className="form-grid">
            <div className="form-group">
              <label>N° Dossier Rokhas (PK)</label>
              <input
                className="form-control mono"
                placeholder="Ex : RKX-2026-0001 ou 124/2026"
                value={dossierForm.numDossierRokhas}
                onChange={(e) => setDossierForm({ ...dossierForm, numDossierRokhas: e.target.value })}
                disabled={!!editingDossier}
                required
              />
            </div>
            <div className="form-group">
              <label>Type d’Autorisation</label>
              <select
                className="form-control"
                value={dossierForm.typeAutorisation}
                onChange={(e) =>
                  setDossierForm({
                    ...dossierForm,
                    typeAutorisation: e.target.value as TypeAutorisation,
                  })
                }
              >
                {TYPES_AUTH.map((t) => (
                  <option key={t} value={t}>{t}</option>
                ))}
              </select>
            </div>
            <div className="form-group full">
              <label>Projet Concerné (RG7)</label>
              <select
                className="form-control"
                value={dossierForm.codeProjet}
                onChange={(e) => setDossierForm({ ...dossierForm, codeProjet: e.target.value })}
                disabled={!!editingDossier}
                required
              >
                {projets.map((p) => (
                  <option key={p.codeProjet} value={p.codeProjet}>
                    {p.codeProjet} — {p.intituleProjet} ({p.titreFoncier})
                  </option>
                ))}
              </select>
            </div>
            <div className="form-group">
              <label>Date de Dépôt</label>
              <input
                type="date"
                className="form-control"
                value={dossierForm.dateDepot}
                onChange={(e) => setDossierForm({ ...dossierForm, dateDepot: e.target.value })}
                required
              />
            </div>
            <div className="form-group">
              <label>Collaborateur Chargé du Suivi</label>
              <select
                className="form-control"
                value={dossierForm.matriculeSuivi}
                onChange={(e) => setDossierForm({ ...dossierForm, matriculeSuivi: e.target.value })}
                required
              >
                {collaborateurs.map((c) => (
                  <option key={c.matriculeCollab} value={c.matriculeCollab}>
                    {c.prenomCollab} {c.nomCollab} ({c.codeDept})
                  </option>
                ))}
              </select>
            </div>
            {editingDossier && (
              <div className="form-group full">
                <label>Statut Global</label>
                <select
                  className="form-control"
                  value={dossierForm.statutGlobal}
                  onChange={(e) =>
                    setDossierForm({ ...dossierForm, statutGlobal: e.target.value as StatutDossier })
                  }
                >
                  {STATUTS_DOSSIER.map((s) => (
                    <option key={s} value={s}>{s}</option>
                  ))}
                </select>
              </div>
            )}
          </div>
          <div className="form-actions">
            <button type="button" className="btn btn-ghost" onClick={() => setDossierModalOpen(false)}>Annuler</button>
            <button type="submit" className="btn btn-primary">Enregistrer</button>
          </div>
        </form>
      </Modal>

      {/* Modal Avis Commission */}
      <Modal
        open={!!avisTargetDossier}
        title={`Nouvel Avis de Commission — ${avisTargetDossier || ''}`}
        subtitle="Le passage automatique à 'Accordé' exige l'avis Favorable des 3 commissions principales (AU, Commune, Protection Civile)"
        onClose={() => setAvisTargetDossier(null)}
      >
        <form onSubmit={saveAvis}>
          <div className="form-grid">
            <div className="form-group">
              <label>Organisme</label>
              <select
                className="form-control"
                value={avisForm.organisme}
                onChange={(e) =>
                  setAvisForm({ ...avisForm, organisme: e.target.value as OrganismeCommission })
                }
              >
                {ORGANISMES.map((o) => (
                  <option key={o} value={o}>{o}</option>
                ))}
              </select>
            </div>
            <div className="form-group">
              <label>Date de Séance</label>
              <input
                type="date"
                className="form-control"
                value={avisForm.datePassage}
                onChange={(e) => setAvisForm({ ...avisForm, datePassage: e.target.value })}
                required
              />
            </div>
            <div className="form-group">
              <label>Décision Rendue</label>
              <select
                className="form-control"
                value={avisForm.typeAvis}
                onChange={(e) =>
                  setAvisForm({ ...avisForm, typeAvis: e.target.value as TypeAvis })
                }
              >
                {TYPES_AVIS.map((t) => (
                  <option key={t} value={t}>{t}</option>
                ))}
              </select>
            </div>
            {avisForm.typeAvis !== 'Favorable' && (
              <div className="form-group">
                <label>Date de Relance Prévue</label>
                <input
                  type="date"
                  className="form-control"
                  value={avisForm.dateRelancePrevue}
                  onChange={(e) => setAvisForm({ ...avisForm, dateRelancePrevue: e.target.value })}
                />
              </div>
            )}
            <div className="form-group full">
              <label>
                Motif des Réserves / Observations {avisForm.typeAvis !== 'Favorable' ? '(obligatoire)' : '(optionnel)'}
              </label>
              <textarea
                className="form-control"
                value={avisForm.motifReserves}
                onChange={(e) => setAvisForm({ ...avisForm, motifReserves: e.target.value })}
                required={avisForm.typeAvis !== 'Favorable'}
              />
            </div>
          </div>
          <div className="form-actions">
            <button type="button" className="btn btn-ghost" onClick={() => setAvisTargetDossier(null)}>Annuler</button>
            <button type="submit" className="btn btn-primary">Ajouter l’Avis</button>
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
