import React, { useState } from 'react';
import { Pencil, Plus, Trash2 } from 'lucide-react';
import { api } from '../api/client';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../components/Toast';
import { Modal } from '../components/Modal';
import { ConfirmModal } from '../components/ConfirmModal';
import { EmptyState } from '../components/EmptyState';
import { fmtDate, fmtMAD, fmtNumber, nextSequentialCode, todayISO } from '../utils/format';
import type {
  Client,
  Collaborateur,
  Facture,
  Intervention,
  PhaseProjet,
  Projet,
  StatutProjet,
  StatutValidation,
  Terrain,
  TypeProjet,
} from '../types/models';

interface ProjetsPageProps {
  projets: Projet[];
  clients: Client[];
  terrains: Terrain[];
  collaborateurs: Collaborateur[];
  interventions: Intervention[];
  factures: Facture[];
  onRefresh: () => Promise<void>;
}

const PROJECT_TYPES: TypeProjet[] = ['Villa', 'Immeuble', 'Lotissement', 'Équipement'];
const PROJECT_STATUSES: StatutProjet[] = ['En cours', 'En pause', 'Livré', 'Archivé'];
const PHASE_STATUSES: StatutValidation[] = ['En attente', 'En cours', 'Validée'];

export const ProjetsPage: React.FC<ProjetsPageProps> = ({
  projets,
  clients,
  terrains,
  collaborateurs,
  interventions,
  factures,
  onRefresh,
}) => {
  const { isDirection, canManageStudies, canViewSalaryRates, canManageFinance } = useAuth();
  const { notify } = useToast();
  const [search, setSearch] = useState('');
  const [typeFilter, setTypeFilter] = useState<string>('ALL');
  const [deleteTarget, setDeleteTarget] = useState<string | null>(null);

  const architects = collaborateurs.filter(
    (c) => c.actif && !!c.numOrdreArchitecte?.trim(),
  );

  const clientMap = new Map(clients.map((c) => [c.codeClient, c]));
  const terrainMap = new Map(terrains.map((t) => [t.titreFoncier, t]));
  const collabMap = new Map(collaborateurs.map((c) => [c.matriculeCollab, c]));

  // Project Modal
  const [projectModalOpen, setProjectModalOpen] = useState(false);
  const [editingProjet, setEditingProjet] = useState<Projet | null>(null);
  const [projectForm, setProjectForm] = useState({
    codeProjet: '',
    intituleProjet: '',
    typeProjet: 'Villa' as TypeProjet,
    dateDebut: todayISO(),
    dateFinPrevue: '',
    montantHonorairesHT: '',
    statutProjet: 'En cours' as StatutProjet,
    codeClient: '',
    titreFoncier: '',
    matriculeArchitecte: '',
  });

  // Phase Modal
  const [selectedPhase, setSelectedPhase] = useState<{
    projet: Projet;
    phase: PhaseProjet;
  } | null>(null);
  const [phaseForm, setPhaseForm] = useState({
    statutValidation: 'En attente' as StatutValidation,
    budgetHeures: '',
    dateValidation: '',
  });

  const canCreateProject =
    canManageStudies && clients.length > 0 && terrains.length > 0 && architects.length > 0;

  const openCreateProjet = () => {
    setEditingProjet(null);
    const year = new Date().getFullYear();
    setProjectForm({
      codeProjet: nextSequentialCode(
        `PRJ-${year}-`,
        projets.map((p) => p.codeProjet),
        2,
      ),
      intituleProjet: '',
      typeProjet: 'Villa',
      dateDebut: todayISO(),
      dateFinPrevue: '',
      montantHonorairesHT: '',
      statutProjet: 'En cours',
      codeClient: clients[0]?.codeClient || '',
      titreFoncier: terrains[0]?.titreFoncier || '',
      matriculeArchitecte: architects[0]?.matriculeCollab || '',
    });
    setProjectModalOpen(true);
  };

  const openEditProjet = (p: Projet) => {
    setEditingProjet(p);
    setProjectForm({
      codeProjet: p.codeProjet,
      intituleProjet: p.intituleProjet,
      typeProjet: p.typeProjet,
      dateDebut: p.dateDebut,
      dateFinPrevue: p.dateFinPrevue || '',
      montantHonorairesHT: String(p.montantHonorairesHT),
      statutProjet: p.statutProjet,
      codeClient: p.codeClient,
      titreFoncier: p.titreFoncier,
      matriculeArchitecte: p.matriculeArchitecte,
    });
    setProjectModalOpen(true);
  };

  const saveProjet = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      if (editingProjet) {
        await api.updateProjet(editingProjet.codeProjet, {
          intituleProjet: projectForm.intituleProjet,
          typeProjet: projectForm.typeProjet,
          dateDebut: projectForm.dateDebut,
          dateFinPrevue: projectForm.dateFinPrevue || null,
          montantHonorairesHT: Number(projectForm.montantHonorairesHT),
          statutProjet: projectForm.statutProjet,
          codeClient: projectForm.codeClient,
          titreFoncier: projectForm.titreFoncier,
          matriculeArchitecte: projectForm.matriculeArchitecte,
        });
        notify(`Projet ${editingProjet.codeProjet} mis à jour.`, 'success');
      } else {
        await api.createProjet({
          codeProjet: projectForm.codeProjet,
          intituleProjet: projectForm.intituleProjet,
          typeProjet: projectForm.typeProjet,
          dateDebut: projectForm.dateDebut,
          dateFinPrevue: projectForm.dateFinPrevue || null,
          montantHonorairesHT: Number(projectForm.montantHonorairesHT),
          codeClient: projectForm.codeClient,
          titreFoncier: projectForm.titreFoncier,
          matriculeArchitecte: projectForm.matriculeArchitecte,
        });
        notify(`Projet ${projectForm.codeProjet} créé avec ses 6 phases normées (RG5).`, 'success');
      }
      setProjectModalOpen(false);
      await onRefresh();
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Erreur projet', 'danger');
    }
  };

  const confirmDeleteProjet = async () => {
    if (!deleteTarget) return;
    const code = deleteTarget;
    setDeleteTarget(null);
    try {
      await api.deleteProjet(code);
      notify(`Projet ${code} supprimé.`, 'success');
      await onRefresh();
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Suppression refusée', 'danger');
    }
  };

  const openPhase = (projet: Projet, phase: PhaseProjet) => {
    setSelectedPhase({ projet, phase });
    setPhaseForm({
      statutValidation: phase.statutValidation,
      budgetHeures: String(phase.budgetHeures),
      dateValidation: phase.dateValidation || todayISO(),
    });
  };

  const savePhase = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedPhase) return;
    try {
      await api.updatePhase(selectedPhase.phase.idPhase, {
        budgetHeures: Number(phaseForm.budgetHeures),
        statutValidation: phaseForm.statutValidation,
        dateValidation:
          phaseForm.statutValidation === 'Validée' ? phaseForm.dateValidation || todayISO() : null,
      });
      notify(
        `Phase ${selectedPhase.phase.codePhase} (${selectedPhase.projet.codeProjet}) mise à jour.`,
        'success',
      );
      setSelectedPhase(null);
      await onRefresh();
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Erreur validation phase', 'danger');
    }
  };

  const q = search.trim().toLowerCase();
  const filtered = projets.filter((p) => {
    if (typeFilter !== 'ALL' && p.typeProjet !== typeFilter) return false;
    if (!q) return true;
    const cl = clientMap.get(p.codeClient);
    const t = terrainMap.get(p.titreFoncier);
    return (
      p.codeProjet.toLowerCase().includes(q) ||
      p.intituleProjet.toLowerCase().includes(q) ||
      p.titreFoncier.toLowerCase().includes(q) ||
      (cl?.nomRaisonSociale.toLowerCase().includes(q) ?? false) ||
      (t?.commune.toLowerCase().includes(q) ?? false)
    );
  });

  // Détails enrichis de la phase sélectionnée
  const selectedPhaseIntervs = selectedPhase
    ? interventions.filter((i) => i.idPhase === selectedPhase.phase.idPhase)
    : [];
  const selectedPhaseHours = selectedPhaseIntervs.reduce((s, i) => s + Number(i.nbHeures), 0);
  const selectedPhaseCost = selectedPhaseIntervs.reduce((s, i) => {
    const c = collabMap.get(i.matriculeCollab);
    return s + Number(i.nbHeures) * Number(c?.tauxHoraireCout || 0);
  }, 0);
  const selectedPhaseInvoices = selectedPhase
    ? factures.filter((f) => f.idPhase === selectedPhase.phase.idPhase)
    : [];
  const selectedPhaseBilledHT = selectedPhaseInvoices.reduce((s, f) => s + Number(f.montantHT), 0);

  return (
    <div>
      <div style={{ display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: 12, marginBottom: 18 }}>
        <div className="tabs" style={{ marginBottom: 0 }}>
          <button
            type="button"
            className={`tab-btn ${typeFilter === 'ALL' ? 'active' : ''}`}
            onClick={() => setTypeFilter('ALL')}
          >
            Tous ({projets.length})
          </button>
          {PROJECT_TYPES.map((t) => (
            <button
              key={t}
              type="button"
              className={`tab-btn ${typeFilter === t ? 'active' : ''}`}
              onClick={() => setTypeFilter(t)}
            >
              {t}
            </button>
          ))}
        </div>

        <div style={{ display: 'flex', gap: 10 }}>
          <input
            className="search-input"
            placeholder="Rechercher code, intitulé, client, TF..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
          {canManageStudies && (
            <button
              type="button"
              className="btn btn-primary"
              onClick={openCreateProjet}
              disabled={!canCreateProject}
              title={
                !canCreateProject
                  ? 'Ajoutez au moins un Client, un Terrain et un Architecte ONA dans Référentiels'
                  : undefined
              }
            >
              <Plus size={15} /> Nouveau Projet
            </button>
          )}
        </div>
      </div>

      {!canCreateProject && canManageStudies && (
        <div className="card" style={{ borderColor: '#FDE68A', background: 'var(--warn-bg)' }}>
          <div className="card-body" style={{ padding: '12px 16px', fontSize: 13 }}>
            <strong>Pré-requis RG1 / RG2 / RG4 :</strong> Avant de créer un projet, assurez-vous
            d&apos;avoir au moins 1 <strong>Client</strong>, 1 <strong>Terrain (Titre Foncier)</strong> et 1{' '}
            <strong>Architecte inscrit à l&apos;ONA</strong> dans l&apos;onglet <em>Référentiels &amp; Équipe</em>.
          </div>
        </div>
      )}

      {filtered.length === 0 ? (
        <div className="card">
          <div className="card-body">
            <EmptyState
              title="Aucun projet architectural enregistré"
              description="Créez votre premier projet en liant un Client (RG1), un Titre Foncier (RG2) et un Architecte ONA (RG4). Les 6 phases ESQ à Chantier seront générées automatiquement."
              action={
                canCreateProject ? (
                  <button type="button" className="btn btn-primary" onClick={openCreateProjet}>
                    <Plus size={15} /> Créer un Projet
                  </button>
                ) : undefined
              }
            />
          </div>
        </div>
      ) : (
        filtered.map((p) => {
          const client = clientMap.get(p.codeClient);
          const terrain = terrainMap.get(p.titreFoncier);
          const arch = collabMap.get(p.matriculeArchitecte);
          const validatedPct = p.phases
            .filter((ph) => ph.statutValidation === 'Validée')
            .reduce((acc, ph) => acc + Number(ph.pourcentageHonoraires), 0);

          return (
            <div key={p.codeProjet} className="card">
              <div className="card-header">
                <div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                    <span className="mono" style={{ fontWeight: 700, color: 'var(--accent)' }}>
                      {p.codeProjet}
                    </span>
                    <span className="badge badge-navy">{p.typeProjet}</span>
                    <span className="badge badge-muted">{p.statutProjet}</span>
                    <span className="badge badge-success">{fmtNumber(validatedPct)}% validé</span>
                  </div>
                  <h3 className="card-title" style={{ marginTop: 4 }}>{p.intituleProjet}</h3>
                  <p className="card-subtitle">
                    MOA : <strong>{client?.nomRaisonSociale || p.codeClient}</strong> · TF :{' '}
                    <span className="mono">{p.titreFoncier}</span>
                    {terrain ? ` (${terrain.commune} · ${fmtNumber(terrain.superficieM2)} m²)` : ''} ·
                    Signataire ONA :{' '}
                    <strong>
                      {arch ? `${arch.prenomCollab} ${arch.nomCollab} (${arch.numOrdreArchitecte})` : p.matriculeArchitecte}
                    </strong>
                  </p>
                </div>

                <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                  <div style={{ textAlign: 'right' }}>
                    <div style={{ fontWeight: 700, fontSize: 15 }} className="num">
                      {fmtMAD(p.montantHonorairesHT)} HT
                    </div>
                    <div style={{ fontSize: 11.5, color: 'var(--text-muted)' }}>
                      Début {fmtDate(p.dateDebut)}
                      {p.dateFinPrevue ? ` → Fin ${fmtDate(p.dateFinPrevue)}` : ''}
                    </div>
                  </div>
                  {canManageStudies && (
                    <button type="button" className="btn btn-secondary btn-sm" onClick={() => openEditProjet(p)}>
                      <Pencil size={13} />
                    </button>
                  )}
                  {isDirection && (
                    <button type="button" className="btn btn-danger btn-sm" onClick={() => setDeleteTarget(p.codeProjet)}>
                      <Trash2 size={13} />
                    </button>
                  )}
                </div>
              </div>

              <div className="card-body">
                <div className="phase-pipeline">
                  {p.phases.map((ph) => {
                    const phHours = interventions
                      .filter((i) => i.idPhase === ph.idPhase)
                      .reduce((s, i) => s + Number(i.nbHeures), 0);
                    const cls =
                      ph.statutValidation === 'Validée'
                        ? 'validee'
                        : ph.statutValidation === 'En cours'
                        ? 'encours'
                        : '';
                    return (
                      <button
                        key={ph.idPhase}
                        type="button"
                        className={`phase-step ${cls}`}
                        onClick={() => openPhase(p, ph)}
                      >
                        <strong>{ph.codePhase}</strong>
                        <span>
                          {fmtNumber(ph.pourcentageHonoraires)}% · {fmtNumber(phHours, 1)}/{fmtNumber(ph.budgetHeures)}h
                        </span>
                        <span style={{ fontWeight: 600, marginTop: 4 }}>{ph.statutValidation}</span>
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          );
        })
      )}

      {/* Modal Projet */}
      <Modal
        open={projectModalOpen}
        title={editingProjet ? `Modifier ${editingProjet.codeProjet}` : 'Nouveau Projet Architectural'}
        subtitle="Contraintes appliquées : RG1 (Client), RG2 (Terrain/TF), RG4 (Architecte ONA), RG5 (6 phases)"
        onClose={() => setProjectModalOpen(false)}
      >
        <form onSubmit={saveProjet}>
          <div className="form-grid">
            <div className="form-group">
              <label>Code Projet (PK)</label>
              <input
                className="form-control mono"
                value={projectForm.codeProjet}
                onChange={(e) => setProjectForm({ ...projectForm, codeProjet: e.target.value })}
                disabled={!!editingProjet}
                required
              />
            </div>
            <div className="form-group">
              <label>Type de Projet</label>
              <select
                className="form-control"
                value={projectForm.typeProjet}
                onChange={(e) => setProjectForm({ ...projectForm, typeProjet: e.target.value as TypeProjet })}
              >
                {PROJECT_TYPES.map((t) => (
                  <option key={t} value={t}>{t}</option>
                ))}
              </select>
            </div>
            <div className="form-group full">
              <label>Intitulé du Projet</label>
              <input
                className="form-control"
                value={projectForm.intituleProjet}
                onChange={(e) => setProjectForm({ ...projectForm, intituleProjet: e.target.value })}
                required
              />
            </div>
            <div className="form-group">
              <label>Maître d’Ouvrage (RG1)</label>
              <select
                className="form-control"
                value={projectForm.codeClient}
                onChange={(e) => setProjectForm({ ...projectForm, codeClient: e.target.value })}
                required
              >
                {clients.map((c) => (
                  <option key={c.codeClient} value={c.codeClient}>
                    {c.codeClient} — {c.nomRaisonSociale}
                  </option>
                ))}
              </select>
            </div>
            <div className="form-group">
              <label>Assiette Foncière / Titre Foncier (RG2)</label>
              <select
                className="form-control"
                value={projectForm.titreFoncier}
                onChange={(e) => setProjectForm({ ...projectForm, titreFoncier: e.target.value })}
                required
              >
                {terrains.map((t) => (
                  <option key={t.titreFoncier} value={t.titreFoncier}>
                    {t.titreFoncier} — {t.commune} ({fmtNumber(t.superficieM2)} m²)
                  </option>
                ))}
              </select>
            </div>
            <div className="form-group">
              <label>Architecte Signataire ONA (RG4)</label>
              <select
                className="form-control"
                value={projectForm.matriculeArchitecte}
                onChange={(e) => setProjectForm({ ...projectForm, matriculeArchitecte: e.target.value })}
                required
              >
                {architects.map((a) => (
                  <option key={a.matriculeCollab} value={a.matriculeCollab}>
                    {a.prenomCollab} {a.nomCollab} ({a.numOrdreArchitecte})
                  </option>
                ))}
              </select>
            </div>
            <div className="form-group">
              <label>Honoraires Contractuels HT (MAD)</label>
              <input
                type="number"
                step="0.01"
                min="1"
                className="form-control"
                value={projectForm.montantHonorairesHT}
                onChange={(e) => setProjectForm({ ...projectForm, montantHonorairesHT: e.target.value })}
                required
              />
            </div>
            <div className="form-group">
              <label>Date de Début</label>
              <input
                type="date"
                className="form-control"
                value={projectForm.dateDebut}
                onChange={(e) => setProjectForm({ ...projectForm, dateDebut: e.target.value })}
                required
              />
            </div>
            <div className="form-group">
              <label>Date de Fin Prévue (optionnel)</label>
              <input
                type="date"
                className="form-control"
                value={projectForm.dateFinPrevue}
                onChange={(e) => setProjectForm({ ...projectForm, dateFinPrevue: e.target.value })}
              />
            </div>
            {editingProjet && (
              <div className="form-group full">
                <label>Statut du Projet</label>
                <select
                  className="form-control"
                  value={projectForm.statutProjet}
                  onChange={(e) => setProjectForm({ ...projectForm, statutProjet: e.target.value as StatutProjet })}
                >
                  {PROJECT_STATUSES.map((s) => (
                    <option key={s} value={s}>{s}</option>
                  ))}
                </select>
              </div>
            )}
          </div>
          {!editingProjet && (
            <p className="form-hint" style={{ marginTop: 10 }}>
              Les 6 phases normées (ESQ 10%, APS 20%, APD 25%, PE 20%, DCE 10%, Chantier 15%) seront
              créées automatiquement dans la même transaction MySQL.
            </p>
          )}
          <div className="form-actions">
            <button type="button" className="btn btn-ghost" onClick={() => setProjectModalOpen(false)}>Annuler</button>
            <button type="submit" className="btn btn-primary">Enregistrer</button>
          </div>
        </form>
      </Modal>

      {/* Modal Phase enrichi (RG5 + Heures + Factures) */}
      <Modal
        open={!!selectedPhase}
        title={
          selectedPhase
            ? `Phase ${selectedPhase.phase.codePhase} — ${selectedPhase.projet.intituleProjet}`
            : ''
        }
        subtitle={
          selectedPhase
            ? `${selectedPhase.projet.codeProjet} · Part honoraires : ${fmtNumber(selectedPhase.phase.pourcentageHonoraires)}% (${fmtMAD(
                (Number(selectedPhase.projet.montantHonorairesHT) *
                  Number(selectedPhase.phase.pourcentageHonoraires)) /
                  100,
              )} HT)`
            : ''
        }
        onClose={() => setSelectedPhase(null)}
      >
        <div className="calc-summary" style={{ marginTop: 0, marginBottom: 16 }}>
          <div>
            <span>Heures Imputées / Budget</span>
            <strong
              style={{
                color:
                  selectedPhase && selectedPhaseHours > Number(selectedPhase.phase.budgetHeures)
                    ? 'var(--danger)'
                    : 'var(--text-primary)',
              }}
            >
              {fmtNumber(selectedPhaseHours, 1)} h / {fmtNumber(selectedPhase?.phase.budgetHeures ?? 0)} h
            </strong>
          </div>
          <div>
            <span>Coût Salarial Réel</span>
            <strong>{canViewSalaryRates ? fmtMAD(selectedPhaseCost) : 'Restreint'}</strong>
          </div>
          <div>
            <span>Factures Liées (RG9)</span>
            <strong>
              {canManageFinance
                ? `${selectedPhaseInvoices.length} (${fmtMAD(selectedPhaseBilledHT)} HT)`
                : 'Restreint'}
            </strong>
          </div>
        </div>

        <form onSubmit={savePhase}>
          <div className="form-grid">
            <div className="form-group">
              <label>Statut de Validation (RG5 séquentiel)</label>
              <select
                className="form-control"
                value={phaseForm.statutValidation}
                onChange={(e) =>
                  setPhaseForm({ ...phaseForm, statutValidation: e.target.value as StatutValidation })
                }
                disabled={!canManageStudies}
              >
                {PHASE_STATUSES.map((s) => (
                  <option key={s} value={s}>{s}</option>
                ))}
              </select>
            </div>
            <div className="form-group">
              <label>Budget Heures Prévisionnel</label>
              <input
                type="number"
                step="0.5"
                min="1"
                className="form-control"
                value={phaseForm.budgetHeures}
                onChange={(e) => setPhaseForm({ ...phaseForm, budgetHeures: e.target.value })}
                disabled={!canManageStudies}
                required
              />
            </div>
            {phaseForm.statutValidation === 'Validée' && (
              <div className="form-group full">
                <label>Date de Validation</label>
                <input
                  type="date"
                  className="form-control"
                  value={phaseForm.dateValidation}
                  onChange={(e) => setPhaseForm({ ...phaseForm, dateValidation: e.target.value })}
                  disabled={!canManageStudies}
                  required
                />
              </div>
            )}
          </div>
          <p className="form-hint" style={{ marginTop: 10 }}>
            La validation d&apos;une phase exige que toutes les phases précédentes soient déjà validées
            (RG5) et débloque automatiquement l&apos;émission de facture sur cette phase (RG9).
          </p>
          <div className="form-actions">
            <button type="button" className="btn btn-ghost" onClick={() => setSelectedPhase(null)}>Fermer</button>
            {canManageStudies && (
              <button type="submit" className="btn btn-primary">Mettre à jour la Phase</button>
            )}
          </div>
        </form>
      </Modal>

      <ConfirmModal
        open={!!deleteTarget}
        title={`Supprimer le projet ${deleteTarget || ''}`}
        message={`Confirmer la suppression définitive du projet ${deleteTarget || ''} ? (Refusée si des heures, dossiers Rokhas ou factures existent déjà.)`}
        onConfirm={() => void confirmDeleteProjet()}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
};
