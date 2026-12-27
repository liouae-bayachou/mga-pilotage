import React, { useState } from 'react';
import { Banknote, Pencil, Plus, Trash2 } from 'lucide-react';
import { api } from '../api/client';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../components/Toast';
import { Modal } from '../components/Modal';
import { ConfirmModal } from '../components/ConfirmModal';
import { EmptyState } from '../components/EmptyState';
import { fmtDate, fmtMAD, nextSequentialCode, todayISO } from '../utils/format';
import type {
  Facture,
  ModePaiement,
  PhaseProjet,
  Projet,
  StatutPaiement,
  TypeFacture,
} from '../types/models';

interface FacturationPageProps {
  factures: Facture[];
  projets: Projet[];
  onRefresh: () => Promise<void>;
}

const TYPES_FACTURE: TypeFacture[] = ['Acompte', 'Situation', 'Solde'];
const MODES_PAIEMENT: ModePaiement[] = ['Virement', 'Chèque', 'Effet', 'Espèces'];
const STATUTS_PAIEMENT: StatutPaiement[] = ['Impayée', 'Partielle', 'Payée'];

export const FacturationPage: React.FC<FacturationPageProps> = ({
  factures,
  projets,
  onRefresh,
}) => {
  const { isDirection, canManageFinance } = useAuth();
  const { notify } = useToast();

  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<string>('ALL');
  const [confirmState, setConfirmState] = useState<{
    title: string;
    message: string;
    action: () => Promise<void>;
  } | null>(null);

  const allPhases: { projet: Projet; phase: PhaseProjet }[] = projets.flatMap((projet) =>
    projet.phases.map((phase) => ({ projet, phase })),
  );
  // RG9 : seules les phases validées sont facturables
  const validatedPhases = allPhases.filter((x) => x.phase.statutValidation === 'Validée');
  const phaseMap = new Map(allPhases.map((x) => [x.phase.idPhase, x]));

  // Facture Modal (création & édition facture Impayée)
  const [facModalOpen, setFacModalOpen] = useState(false);
  const [editingFacture, setEditingFacture] = useState<Facture | null>(null);
  const [facForm, setFacForm] = useState({
    numFacture: '',
    dateEmission: todayISO(),
    typeFacture: 'Situation' as TypeFacture,
    idPhase: '',
    montantHT: '',
    tauxTVA: '20',
    montantRetenue: '0',
  });

  // Reglement Modal
  const [regTargetFac, setRegTargetFac] = useState<Facture | null>(null);
  const [regForm, setRegForm] = useState({
    numReglement: '',
    dateReglement: todayISO(),
    montantRegle: '',
    modePaiement: 'Virement' as ModePaiement,
    referenceBancaire: '',
  });

  const calcRemainingPhaseHT = (phaseIdStr: string) => {
    const id = Number(phaseIdStr);
    const info = phaseMap.get(id);
    if (!info) return '';
    const cap =
      (Number(info.projet.montantHonorairesHT) * Number(info.phase.pourcentageHonoraires)) / 100;
    const billed = factures
      .filter((f) => f.idPhase === id)
      .reduce((s, f) => s + Number(f.montantHT), 0);
    return Math.max(0, cap - billed).toFixed(2);
  };

  const openCreateFacture = () => {
    setEditingFacture(null);
    const first = validatedPhases[0];
    const year = new Date().getFullYear();
    const idStr = first ? String(first.phase.idPhase) : '';
    setFacForm({
      numFacture: nextSequentialCode(
        `FAC-${year}-`,
        factures.map((f) => f.numFacture),
        3,
      ),
      dateEmission: todayISO(),
      typeFacture: 'Situation',
      idPhase: idStr,
      montantHT: idStr ? calcRemainingPhaseHT(idStr) : '',
      tauxTVA: '20',
      montantRetenue: '0',
    });
    setFacModalOpen(true);
  };

  const openEditFacture = (f: Facture) => {
    setEditingFacture(f);
    setFacForm({
      numFacture: f.numFacture,
      dateEmission: f.dateEmission,
      typeFacture: f.typeFacture,
      idPhase: String(f.idPhase),
      montantHT: String(f.montantHT),
      tauxTVA: String(f.tauxTVA),
      montantRetenue: String(f.montantRetenue),
    });
    setFacModalOpen(true);
  };

  const saveFacture = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      if (editingFacture) {
        await api.updateFacture(editingFacture.numFacture, {
          dateEmission: facForm.dateEmission,
          typeFacture: facForm.typeFacture,
          montantHT: Number(facForm.montantHT),
          tauxTVA: Number(facForm.tauxTVA),
          montantRetenue: Number(facForm.montantRetenue),
        });
        notify(`Facture ${editingFacture.numFacture} corrigée.`, 'success');
      } else {
        await api.createFacture({
          numFacture: facForm.numFacture,
          dateEmission: facForm.dateEmission,
          typeFacture: facForm.typeFacture,
          idPhase: Number(facForm.idPhase),
          montantHT: Number(facForm.montantHT),
          tauxTVA: Number(facForm.tauxTVA),
          montantRetenue: Number(facForm.montantRetenue),
        });
        notify(`Facture ${facForm.numFacture} émise (calcul TTC validé en Rust).`, 'success');
      }
      setFacModalOpen(false);
      await onRefresh();
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Erreur facturation', 'danger');
    }
  };

  const askDeleteFacture = (numFacture: string) => {
    setConfirmState({
      title: `Supprimer la facture ${numFacture}`,
      message: `Supprimer la facture impayée ${numFacture} ? (Attention : privilégiez la modification pour préserver la numérotation fiscale.)`,
      action: async () => {
        await api.deleteFacture(numFacture);
        notify(`Facture ${numFacture} supprimée.`, 'success');
        await onRefresh();
      },
    });
  };

  const openCreateReglement = (fac: Facture) => {
    const year = new Date().getFullYear();
    const allRegCodes = factures.flatMap((f) => f.reglements.map((r) => r.numReglement));
    setRegTargetFac(fac);
    setRegForm({
      numReglement: nextSequentialCode(`REG-${year}-`, allRegCodes, 3),
      dateReglement: todayISO(),
      montantRegle: String(fac.resteAEncaisser),
      modePaiement: 'Virement',
      referenceBancaire: '',
    });
  };

  const saveReglement = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!regTargetFac) return;
    try {
      await api.createReglement({
        numReglement: regForm.numReglement,
        dateReglement: regForm.dateReglement,
        montantRegle: Number(regForm.montantRegle),
        modePaiement: regForm.modePaiement,
        referenceBancaire: regForm.referenceBancaire.trim() || null,
        numFacture: regTargetFac.numFacture,
      });
      notify(`Règlement enregistré sur ${regTargetFac.numFacture}.`, 'success');
      setRegTargetFac(null);
      await onRefresh();
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Erreur règlement', 'danger');
    }
  };

  const askDeleteReglement = (numReglement: string) => {
    setConfirmState({
      title: `Supprimer le règlement ${numReglement}`,
      message: `Supprimer le règlement ${numReglement} et resynchroniser automatiquement le statut de la facture ?`,
      action: async () => {
        await api.deleteReglement(numReglement);
        notify(`Règlement ${numReglement} supprimé et statut facture resynchronisé.`, 'success');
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

  const previewHT = Number(facForm.montantHT || 0);
  const previewTVA = (previewHT * Number(facForm.tauxTVA || 0)) / 100;
  const previewRet = Number(facForm.montantRetenue || 0);
  const previewTTC = Math.max(0, previewHT + previewTVA - previewRet);

  const q = search.trim().toLowerCase();
  const filtered = factures.filter((f) => {
    if (statusFilter !== 'ALL' && f.statutPaiement !== statusFilter) return false;
    if (!q) return true;
    const phInfo = phaseMap.get(f.idPhase);
    return (
      f.numFacture.toLowerCase().includes(q) ||
      f.typeFacture.toLowerCase().includes(q) ||
      (phInfo ? phInfo.projet.codeProjet.toLowerCase().includes(q) : false) ||
      (phInfo ? phInfo.projet.intituleProjet.toLowerCase().includes(q) : false) ||
      (phInfo ? phInfo.phase.codePhase.toLowerCase().includes(q) : false)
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
            Toutes ({factures.length})
          </button>
          {STATUTS_PAIEMENT.map((s) => (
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
            placeholder="Filtrer n° facture, projet, phase..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
          {canManageFinance && (
            <button
              type="button"
              className="btn btn-primary"
              onClick={openCreateFacture}
              disabled={validatedPhases.length === 0}
              title={
                validatedPhases.length === 0
                  ? 'RG9 : validez d’abord au moins une phase dans Projets & Phases'
                  : undefined
              }
            >
              <Plus size={15} /> Émettre une Facture
            </button>
          )}
        </div>
      </div>

      {validatedPhases.length === 0 && canManageFinance && (
        <div className="card" style={{ borderColor: '#FDE68A', background: 'var(--warn-bg)' }}>
          <div className="card-body" style={{ padding: '12px 16px', fontSize: 13 }}>
            <strong>Couplage strict RG9 :</strong> Une facture ne peut être émise que sur une phase
            technique au statut <strong>Validée</strong>. Validez d&apos;abord une phase dans{' '}
            <em>Projets &amp; Phases</em>.
          </div>
        </div>
      )}

      <div className="card">
        <div className="card-header">
          <div>
            <h3 className="card-title">Factures d’Honoraires &amp; Règlements Clients (RG9 · RG10)</h3>
            <p className="card-subtitle">
              Calcul exact en virgule fixe (Rust Decimal) · Plafond anti sur-facturation par phase · Synchronisation transactionnelle
            </p>
          </div>
          <span className="badge badge-navy">{filtered.length} affichée(s)</span>
        </div>

        <div className="card-body no-pad">
          {filtered.length === 0 ? (
            <EmptyState
              title="Aucune facture correspondante"
              description="Une fois une phase technique validée (RG5), émettez la facture correspondante (RG9) puis enregistrez les versements clients (RG10)."
              action={
                canManageFinance && validatedPhases.length > 0 ? (
                  <button type="button" className="btn btn-primary" onClick={openCreateFacture}>
                    <Plus size={15} /> Émettre une Facture
                  </button>
                ) : undefined
              }
            />
          ) : (
            <div className="table-wrap">
              <table>
                <thead>
                  <tr>
                    <th>N° Facture</th>
                    <th>Date</th>
                    <th>Projet &amp; Phase</th>
                    <th>Type</th>
                    <th className="text-right">HT</th>
                    <th className="text-right">Net TTC</th>
                    <th className="text-right">Encaissé / Reste</th>
                    <th>Statut</th>
                    <th className="text-right">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {filtered.map((f) => {
                    const phInfo = phaseMap.get(f.idPhase);
                    const isUnpaidEditable = f.reglements.length === 0 && f.statutPaiement === 'Impayée';
                    return (
                      <React.Fragment key={f.numFacture}>
                        <tr>
                          <td className="mono" style={{ fontWeight: 700 }}>{f.numFacture}</td>
                          <td className="mono">{fmtDate(f.dateEmission)}</td>
                          <td>
                            {phInfo ? (
                              <>
                                <span className="mono" style={{ fontWeight: 600 }}>
                                  {phInfo.projet.codeProjet}
                                </span>{' '}
                                · <span className="badge badge-navy">{phInfo.phase.codePhase}</span>
                              </>
                            ) : (
                              `Phase #${f.idPhase}`
                            )}
                          </td>
                          <td>{f.typeFacture}</td>
                          <td className="text-right num">{fmtMAD(f.montantHT)}</td>
                          <td className="text-right num" style={{ fontWeight: 700 }}>
                            {fmtMAD(f.montantTTC)}
                            {Number(f.montantRetenue) > 0 && (
                              <div style={{ fontSize: 11, color: 'var(--text-muted)', fontWeight: 400 }}>
                                Retenue : {fmtMAD(f.montantRetenue)}
                              </div>
                            )}
                          </td>
                          <td className="text-right num">
                            <div style={{ color: 'var(--success)', fontWeight: 600 }}>
                              {fmtMAD(f.montantEncaisse)}
                            </div>
                            {Number(f.resteAEncaisser) > 0 && (
                              <div style={{ fontSize: 11.5, color: 'var(--danger)' }}>
                                Reste : {fmtMAD(f.resteAEncaisser)}
                              </div>
                            )}
                          </td>
                          <td>
                            <span
                              className={`badge ${
                                f.statutPaiement === 'Payée'
                                  ? 'badge-success'
                                  : f.statutPaiement === 'Partielle'
                                  ? 'badge-warn'
                                  : 'badge-danger'
                              }`}
                            >
                              {f.statutPaiement}
                            </span>
                          </td>
                          <td>
                            <div className="actions-row">
                              {canManageFinance && Number(f.resteAEncaisser) > 0 && (
                                <button
                                  type="button"
                                  className="btn btn-success btn-sm"
                                  onClick={() => openCreateReglement(f)}
                                >
                                  <Banknote size={13} /> Encaisser
                                </button>
                              )}
                              {canManageFinance && isUnpaidEditable && (
                                <button
                                  type="button"
                                  className="btn btn-secondary btn-sm"
                                  onClick={() => openEditFacture(f)}
                                  title="Modifier cette facture impayée"
                                >
                                  <Pencil size={13} />
                                </button>
                              )}
                              {isDirection && isUnpaidEditable && (
                                <button
                                  type="button"
                                  className="btn btn-danger btn-sm"
                                  onClick={() => askDeleteFacture(f.numFacture)}
                                >
                                  <Trash2 size={13} />
                                </button>
                              )}
                            </div>
                          </td>
                        </tr>
                        {f.reglements.map((r) => (
                          <tr key={r.numReglement} style={{ background: '#FAF9F6' }}>
                            <td colSpan={2} className="mono" style={{ paddingLeft: 32, fontSize: 12 }}>
                              ↳ {r.numReglement} ({fmtDate(r.dateReglement)})
                            </td>
                            <td colSpan={3} style={{ fontSize: 12, color: 'var(--text-secondary)' }}>
                              {r.modePaiement}
                              {r.referenceBancaire ? ` · Réf : ${r.referenceBancaire}` : ''}
                            </td>
                            <td className="text-right num" style={{ fontSize: 12.5, fontWeight: 600, color: 'var(--success)' }}>
                              + {fmtMAD(r.montantRegle)}
                            </td>
                            <td colSpan={2} />
                            <td className="text-right">
                              {isDirection && (
                                <button
                                  type="button"
                                  className="btn btn-danger btn-sm"
                                  onClick={() => askDeleteReglement(r.numReglement)}
                                >
                                  <Trash2 size={12} />
                                </button>
                              )}
                            </td>
                          </tr>
                        ))}
                      </React.Fragment>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>

      {/* Modal Facture */}
      <Modal
        open={facModalOpen}
        title={
          editingFacture
            ? `Corriger la Facture ${editingFacture.numFacture}`
            : 'Émettre une Facture d’Honoraires (RG9)'
        }
        subtitle="Plafond contractuel de la phase vérifié automatiquement côté serveur"
        onClose={() => setFacModalOpen(false)}
      >
        <form onSubmit={saveFacture}>
          <div className="form-grid">
            <div className="form-group">
              <label>N° Facture (PK)</label>
              <input
                className="form-control mono"
                value={facForm.numFacture}
                onChange={(e) => setFacForm({ ...facForm, numFacture: e.target.value })}
                disabled={!!editingFacture}
                required
              />
            </div>
            <div className="form-group">
              <label>Date d’Émission</label>
              <input
                type="date"
                className="form-control"
                value={facForm.dateEmission}
                onChange={(e) => setFacForm({ ...facForm, dateEmission: e.target.value })}
                required
              />
            </div>
            <div className="form-group full">
              <label>Phase Architecturale Validée (#idPhase — RG9)</label>
              <select
                className="form-control"
                value={facForm.idPhase}
                onChange={(e) =>
                  setFacForm({
                    ...facForm,
                    idPhase: e.target.value,
                    montantHT: calcRemainingPhaseHT(e.target.value),
                  })
                }
                disabled={!!editingFacture}
                required
              >
                {validatedPhases.map(({ projet, phase }) => (
                  <option key={phase.idPhase} value={phase.idPhase}>
                    {projet.codeProjet} — {projet.intituleProjet} · {phase.codePhase} ({phase.pourcentageHonoraires}%)
                  </option>
                ))}
              </select>
            </div>
            <div className="form-group">
              <label>Type de Facture</label>
              <select
                className="form-control"
                value={facForm.typeFacture}
                onChange={(e) => setFacForm({ ...facForm, typeFacture: e.target.value as TypeFacture })}
              >
                {TYPES_FACTURE.map((t) => (
                  <option key={t} value={t}>{t}</option>
                ))}
              </select>
            </div>
            <div className="form-group">
              <label>Montant HT (MAD)</label>
              <input
                type="number"
                step="0.01"
                min="1"
                className="form-control"
                value={facForm.montantHT}
                onChange={(e) => setFacForm({ ...facForm, montantHT: e.target.value })}
                required
              />
            </div>
            <div className="form-group">
              <label>Taux TVA (%)</label>
              <input
                type="number"
                step="0.01"
                min="0"
                max="100"
                className="form-control"
                value={facForm.tauxTVA}
                onChange={(e) => setFacForm({ ...facForm, tauxTVA: e.target.value })}
                required
              />
            </div>
            <div className="form-group">
              <label>Retenue de Garantie (MAD)</label>
              <input
                type="number"
                step="0.01"
                min="0"
                className="form-control"
                value={facForm.montantRetenue}
                onChange={(e) => setFacForm({ ...facForm, montantRetenue: e.target.value })}
                required
              />
            </div>
          </div>

          <div className="calc-summary">
            <div>
              <span>TVA ({facForm.tauxTVA}%)</span>
              <strong>{fmtMAD(previewTVA)}</strong>
            </div>
            <div>
              <span>Retenue</span>
              <strong>{fmtMAD(previewRet)}</strong>
            </div>
            <div>
              <span>Net à Payer TTC</span>
              <strong style={{ color: 'var(--accent)' }}>{fmtMAD(previewTTC)}</strong>
            </div>
          </div>

          <div className="form-actions">
            <button type="button" className="btn btn-ghost" onClick={() => setFacModalOpen(false)}>Annuler</button>
            <button type="submit" className="btn btn-primary">
              {editingFacture ? 'Enregistrer la Correction' : 'Émettre la Facture'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Modal Règlement */}
      <Modal
        open={!!regTargetFac}
        title={`Enregistrer un Règlement — ${regTargetFac?.numFacture || ''}`}
        subtitle={
          regTargetFac
            ? `Reste à encaisser : ${fmtMAD(regTargetFac.resteAEncaisser)} (paiement partiel ou total · RG10)`
            : ''
        }
        onClose={() => setRegTargetFac(null)}
      >
        <form onSubmit={saveReglement}>
          <div className="form-grid">
            <div className="form-group">
              <label>N° Règlement (PK)</label>
              <input
                className="form-control mono"
                value={regForm.numReglement}
                onChange={(e) => setRegForm({ ...regForm, numReglement: e.target.value })}
                required
              />
            </div>
            <div className="form-group">
              <label>Date d’Encaissement</label>
              <input
                type="date"
                className="form-control"
                value={regForm.dateReglement}
                onChange={(e) => setRegForm({ ...regForm, dateReglement: e.target.value })}
                required
              />
            </div>
            <div className="form-group">
              <label>Montant Réglé (MAD)</label>
              <input
                type="number"
                step="0.01"
                min="0.01"
                max={regTargetFac ? Number(regTargetFac.resteAEncaisser) : undefined}
                className="form-control"
                value={regForm.montantRegle}
                onChange={(e) => setRegForm({ ...regForm, montantRegle: e.target.value })}
                required
              />
            </div>
            <div className="form-group">
              <label>Mode de Paiement</label>
              <select
                className="form-control"
                value={regForm.modePaiement}
                onChange={(e) => setRegForm({ ...regForm, modePaiement: e.target.value as ModePaiement })}
              >
                {MODES_PAIEMENT.map((m) => (
                  <option key={m} value={m}>{m}</option>
                ))}
              </select>
            </div>
            <div className="form-group full">
              <label>Référence Bancaire (optionnel)</label>
              <input
                className="form-control mono"
                placeholder="Ex : VIR-ATW-..."
                value={regForm.referenceBancaire}
                onChange={(e) => setRegForm({ ...regForm, referenceBancaire: e.target.value })}
              />
            </div>
          </div>
          <div className="form-actions">
            <button type="button" className="btn btn-ghost" onClick={() => setRegTargetFac(null)}>Annuler</button>
            <button type="submit" className="btn btn-success">Valider l’Encaissement</button>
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
