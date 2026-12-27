import React, { useState } from 'react';
import { Check, Pencil, Plus, Trash2 } from 'lucide-react';
import { api } from '../api/client';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../components/Toast';
import { Modal } from '../components/Modal';
import { ConfirmModal } from '../components/ConfirmModal';
import { EmptyState } from '../components/EmptyState';
import { fmtDate, fmtNumber, todayISO } from '../utils/format';
import type { Collaborateur, Intervention, PhaseProjet, Projet } from '../types/models';

interface InterventionsPageProps {
  interventions: Intervention[];
  projets: Projet[];
  collaborateurs: Collaborateur[];
  onRefresh: () => Promise<void>;
}

type ValidationFilter = 'ALL' | 'PENDING' | 'VALIDATED';

export const InterventionsPage: React.FC<InterventionsPageProps> = ({
  interventions,
  projets,
  collaborateurs,
  onRefresh,
}) => {
  const { user, isDirection, canManageStudies } = useAuth();
  const { notify } = useToast();

  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<ValidationFilter>('ALL');
  const [deleteTarget, setDeleteTarget] = useState<Intervention | null>(null);

  const allPhases: { projet: Projet; phase: PhaseProjet }[] = projets.flatMap((projet) =>
    projet.phases.map((phase) => ({ projet, phase })),
  );
  const phaseMap = new Map(allPhases.map((x) => [x.phase.idPhase, x]));
  const collabMap = new Map(collaborateurs.map((c) => [c.matriculeCollab, c]));

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<Intervention | null>(null);
  const [form, setForm] = useState({
    matriculeCollab: user?.matriculeCollab || '',
    idPhase: '',
    dateIntervention: todayISO(),
    natureTache: '',
    nbHeures: '',
  });

  const openCreate = () => {
    setEditing(null);
    setForm({
      matriculeCollab: user?.matriculeCollab || collaborateurs[0]?.matriculeCollab || '',
      idPhase: allPhases[0] ? String(allPhases[0].phase.idPhase) : '',
      dateIntervention: todayISO(),
      natureTache: '',
      nbHeures: '',
    });
    setModalOpen(true);
  };

  const openEdit = (item: Intervention) => {
    setEditing(item);
    setForm({
      matriculeCollab: item.matriculeCollab,
      idPhase: String(item.idPhase),
      dateIntervention: item.dateIntervention,
      natureTache: item.natureTache,
      nbHeures: String(item.nbHeures),
    });
    setModalOpen(true);
  };

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      if (editing) {
        await api.updateIntervention(
          {
            matriculeCollab: editing.matriculeCollab,
            idPhase: editing.idPhase,
            dateIntervention: editing.dateIntervention,
          },
          {
            natureTache: form.natureTache,
            nbHeures: Number(form.nbHeures),
          },
        );
        notify('Imputation horaire mise à jour.', 'success');
      } else {
        await api.createIntervention({
          matriculeCollab: form.matriculeCollab,
          idPhase: Number(form.idPhase),
          dateIntervention: form.dateIntervention,
          natureTache: form.natureTache,
          nbHeures: Number(form.nbHeures),
        });
        notify('Imputation horaire enregistrée (en attente de validation RG6).', 'success');
      }
      setModalOpen(false);
      await onRefresh();
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Erreur imputation', 'danger');
    }
  };

  const toggleValidation = async (item: Intervention) => {
    try {
      await api.validateIntervention(
        {
          matriculeCollab: item.matriculeCollab,
          idPhase: item.idPhase,
          dateIntervention: item.dateIntervention,
        },
        !item.validationChefAgence,
      );
      notify(
        !item.validationChefAgence
          ? 'Imputation validée par la Chef d’Agence.'
          : 'Validation retirée.',
        'success',
      );
      await onRefresh();
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Erreur validation', 'danger');
    }
  };

  const confirmDelete = async () => {
    if (!deleteTarget) return;
    const target = deleteTarget;
    setDeleteTarget(null);
    try {
      await api.deleteIntervention({
        matriculeCollab: target.matriculeCollab,
        idPhase: target.idPhase,
        dateIntervention: target.dateIntervention,
      });
      notify('Imputation supprimée.', 'success');
      await onRefresh();
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Suppression impossible', 'danger');
    }
  };

  const q = search.trim().toLowerCase();
  const filtered = interventions.filter((i) => {
    if (statusFilter === 'PENDING' && i.validationChefAgence) return false;
    if (statusFilter === 'VALIDATED' && !i.validationChefAgence) return false;
    if (!q) return true;
    const col = collabMap.get(i.matriculeCollab);
    const phInfo = phaseMap.get(i.idPhase);
    return (
      i.natureTache.toLowerCase().includes(q) ||
      i.matriculeCollab.toLowerCase().includes(q) ||
      (col ? `${col.prenomCollab} ${col.nomCollab}`.toLowerCase().includes(q) : false) ||
      (phInfo ? phInfo.projet.codeProjet.toLowerCase().includes(q) : false) ||
      (phInfo ? phInfo.phase.codePhase.toLowerCase().includes(q) : false)
    );
  });

  const pendingCount = interventions.filter((i) => !i.validationChefAgence).length;

  return (
    <div>
      <div style={{ display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: 12, marginBottom: 16 }}>
        <div className="tabs" style={{ marginBottom: 0 }}>
          <button type="button" className={`tab-btn ${statusFilter === 'ALL' ? 'active' : ''}`} onClick={() => setStatusFilter('ALL')}>
            Toutes ({interventions.length})
          </button>
          <button type="button" className={`tab-btn ${statusFilter === 'PENDING' ? 'active' : ''}`} onClick={() => setStatusFilter('PENDING')}>
            En attente ({pendingCount})
          </button>
          <button type="button" className={`tab-btn ${statusFilter === 'VALIDATED' ? 'active' : ''}`} onClick={() => setStatusFilter('VALIDATED')}>
            Validées ({interventions.length - pendingCount})
          </button>
        </div>

        <div style={{ display: 'flex', gap: 10 }}>
          <input
            className="search-input"
            placeholder="Filtrer collaborateur, projet, tâche..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
          <button
            type="button"
            className="btn btn-primary"
            onClick={openCreate}
            disabled={allPhases.length === 0}
            title={allPhases.length === 0 ? 'Créez d’abord un projet et ses phases' : undefined}
          >
            <Plus size={15} /> Imputer des Heures
          </button>
        </div>
      </div>

      <div className="card">
        <div className="card-header">
          <div>
            <h3 className="card-title">Journal des Imputations Horaires (INTERVENTION — RG6)</h3>
            <p className="card-subtitle">
              Clé primaire composite (#matriculeCollab, #idPhase, dateIntervention) · Validation Chef d&apos;Agence
            </p>
          </div>
          <span className="badge badge-navy">{filtered.length} affichée(s)</span>
        </div>

        <div className="card-body no-pad">
          {filtered.length === 0 ? (
            <EmptyState
              title="Aucune imputation horaire correspondante"
              description="Saisissez les heures passées par collaborateur sur chaque phase de projet pour suivre le temps réel et la validation Chef d’Agence (RG6)."
              action={
                allPhases.length > 0 ? (
                  <button type="button" className="btn btn-primary" onClick={openCreate}>
                    <Plus size={15} /> Imputer des Heures
                  </button>
                ) : undefined
              }
            />
          ) : (
            <div className="table-wrap">
              <table>
                <thead>
                  <tr>
                    <th>Date</th>
                    <th>Collaborateur</th>
                    <th>Projet &amp; Phase</th>
                    <th>Nature de la Tâche</th>
                    <th className="text-right">Heures</th>
                    <th>Validation (RG6)</th>
                    <th className="text-right">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {filtered.map((i) => {
                    const col = collabMap.get(i.matriculeCollab);
                    const phInfo = phaseMap.get(i.idPhase);
                    const rowKey = `${i.matriculeCollab}-${i.idPhase}-${i.dateIntervention}`;
                    const canEdit =
                      (!i.validationChefAgence &&
                        (i.matriculeCollab === user?.matriculeCollab || canManageStudies)) ||
                      canManageStudies;
                    const canDelete =
                      (!i.validationChefAgence &&
                        (i.matriculeCollab === user?.matriculeCollab || canManageStudies)) ||
                      isDirection;

                    return (
                      <tr key={rowKey}>
                        <td className="mono">{fmtDate(i.dateIntervention)}</td>
                        <td style={{ fontWeight: 600 }}>
                          {col ? `${col.prenomCollab} ${col.nomCollab}` : i.matriculeCollab}
                        </td>
                        <td>
                          {phInfo ? (
                            <>
                              <span className="mono" style={{ fontWeight: 600 }}>
                                {phInfo.projet.codeProjet}
                              </span>{' '}
                              · <span className="badge badge-navy">{phInfo.phase.codePhase}</span>
                            </>
                          ) : (
                            `Phase #${i.idPhase}`
                          )}
                        </td>
                        <td>{i.natureTache}</td>
                        <td className="text-right num" style={{ fontWeight: 600 }}>
                          {fmtNumber(i.nbHeures, 2)} h
                        </td>
                        <td>
                          <span
                            className={`badge ${
                              i.validationChefAgence ? 'badge-success' : 'badge-warn'
                            }`}
                          >
                            {i.validationChefAgence ? 'Validée' : 'En attente'}
                          </span>
                        </td>
                        <td>
                          <div className="actions-row">
                            {canManageStudies && (
                              <button
                                type="button"
                                className={`btn btn-sm ${
                                  i.validationChefAgence ? 'btn-secondary' : 'btn-success'
                                }`}
                                onClick={() => toggleValidation(i)}
                              >
                                <Check size={13} />{' '}
                                {i.validationChefAgence ? 'Invalider' : 'Valider'}
                              </button>
                            )}
                            {canEdit && (
                              <button
                                type="button"
                                className="btn btn-secondary btn-sm"
                                onClick={() => openEdit(i)}
                              >
                                <Pencil size={13} />
                              </button>
                            )}
                            {canDelete && (
                              <button
                                type="button"
                                className="btn btn-danger btn-sm"
                                onClick={() => setDeleteTarget(i)}
                              >
                                <Trash2 size={13} />
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>

      <Modal
        open={modalOpen}
        title={editing ? 'Modifier l’Imputation Horaire' : 'Imputer des Heures sur une Phase (RG6)'}
        subtitle="Une imputation unique par (Collaborateur, Phase, Date)"
        onClose={() => setModalOpen(false)}
      >
        <form onSubmit={save}>
          <div className="form-grid">
            <div className="form-group">
              <label>Collaborateur</label>
              <select
                className="form-control"
                value={form.matriculeCollab}
                onChange={(e) => setForm({ ...form, matriculeCollab: e.target.value })}
                disabled={!!editing || !canManageStudies}
              >
                {collaborateurs.map((c) => (
                  <option key={c.matriculeCollab} value={c.matriculeCollab}>
                    {c.matriculeCollab} — {c.prenomCollab} {c.nomCollab}
                  </option>
                ))}
              </select>
            </div>
            <div className="form-group">
              <label>Date d’Intervention</label>
              <input
                type="date"
                className="form-control"
                value={form.dateIntervention}
                onChange={(e) => setForm({ ...form, dateIntervention: e.target.value })}
                disabled={!!editing}
                required
              />
            </div>
            <div className="form-group full">
              <label>Projet &amp; Phase Technique</label>
              <select
                className="form-control"
                value={form.idPhase}
                onChange={(e) => setForm({ ...form, idPhase: e.target.value })}
                disabled={!!editing}
                required
              >
                {allPhases.map(({ projet, phase }) => (
                  <option key={phase.idPhase} value={phase.idPhase}>
                    {projet.codeProjet} — {projet.intituleProjet} · {phase.codePhase} ({phase.statutValidation})
                  </option>
                ))}
              </select>
            </div>
            <div className="form-group">
              <label>Volume Horaire (heures)</label>
              <input
                type="number"
                step="0.5"
                min="0.5"
                max="500"
                className="form-control"
                value={form.nbHeures}
                onChange={(e) => setForm({ ...form, nbHeures: e.target.value })}
                required
              />
            </div>
            <div className="form-group full">
              <label>Nature de la Tâche</label>
              <input
                className="form-control"
                placeholder="Ex : Plans de niveaux, synthèse technique, coordination BET..."
                value={form.natureTache}
                onChange={(e) => setForm({ ...form, natureTache: e.target.value })}
                required
              />
            </div>
          </div>
          <div className="form-actions">
            <button type="button" className="btn btn-ghost" onClick={() => setModalOpen(false)}>Annuler</button>
            <button type="submit" className="btn btn-primary">Enregistrer</button>
          </div>
        </form>
      </Modal>

      <ConfirmModal
        open={!!deleteTarget}
        title="Supprimer l’imputation horaire"
        message={
          deleteTarget
            ? `Confirmer la suppression de l'imputation du ${fmtDate(deleteTarget.dateIntervention)} (${fmtNumber(deleteTarget.nbHeures, 2)} h) ?`
            : ''
        }
        onConfirm={() => void confirmDelete()}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
};
