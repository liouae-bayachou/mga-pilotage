import React from 'react';
import { ArrowRight, CheckCircle2, Circle } from 'lucide-react';
import type { OverviewResponse } from '../types/models';
import type { NavKey } from '../components/Layout';
import { fmtMAD, fmtNumber } from '../utils/format';

interface OverviewPageProps {
  overview: OverviewResponse | null;
  onNavigate: (key: NavKey) => void;
}

export const OverviewPage: React.FC<OverviewPageProps> = ({ overview, onNavigate }) => {
  const counts = overview?.counts;
  const hasFinanceAccess = overview?.portefeuilleHonorairesHT !== null && overview?.portefeuilleHonorairesHT !== undefined;

  const steps: {
    label: string;
    detail: string;
    done: boolean;
    target: NavKey;
    cta: string;
  }[] = [
    {
      label: '1. Configurer les départements et l’équipe (RG3 / RG4)',
      detail: `${counts?.COLLABORATEUR ?? 0} collaborateur(s) enregistré(s) · Au moins un architecte inscrit à l'ONA est requis pour signer les projets.`,
      done: (counts?.COLLABORATEUR ?? 0) > 1,
      target: 'referentiels',
      cta: 'Gérer l’équipe',
    },
    {
      label: '2. Ajouter vos Maîtres d’Ouvrage (CLIENT — RG1)',
      detail: `${counts?.CLIENT ?? 0} client(s) enregistré(s).`,
      done: (counts?.CLIENT ?? 0) > 0,
      target: 'referentiels',
      cta: 'Ajouter un client',
    },
    {
      label: '3. Ajouter vos Assiettes Foncières (TERRAIN — RG2)',
      detail: `${counts?.TERRAIN ?? 0} titre(s) foncier(s) enregistré(s).`,
      done: (counts?.TERRAIN ?? 0) > 0,
      target: 'referentiels',
      cta: 'Ajouter un terrain',
    },
    {
      label: '4. Créer votre premier Projet & ses 6 Phases (RG4 / RG5)',
      detail: `${counts?.PROJET ?? 0} projet(s) et ${counts?.PHASE_PROJET ?? 0} phase(s) enregistrés.`,
      done: (counts?.PROJET ?? 0) > 0,
      target: 'projets',
      cta: 'Créer un projet',
    },
    {
      label: '5. Saisir les heures, dossiers Rokhas et factures (RG6–RG10)',
      detail: `${counts?.INTERVENTION ?? 0} imputation(s) · ${counts?.DOSSIER_AUTORISATION ?? 0} dossier(s) Rokhas · ${counts?.FACTURE ?? 0} facture(s).`,
      done:
        (counts?.INTERVENTION ?? 0) > 0 ||
        (counts?.DOSSIER_AUTORISATION ?? 0) > 0 ||
        (counts?.FACTURE ?? 0) > 0,
      target: 'interventions',
      cta: 'Ouvrir les opérations',
    },
  ];

  const tablesList: { name: string; count: number; rg: string }[] = counts
    ? [
        { name: 'DEPARTEMENT', count: counts.DEPARTEMENT, rg: 'RG3' },
        { name: 'COLLABORATEUR', count: counts.COLLABORATEUR, rg: 'RG3 · RG4' },
        { name: 'CLIENT', count: counts.CLIENT, rg: 'RG1' },
        { name: 'TERRAIN', count: counts.TERRAIN, rg: 'RG2' },
        { name: 'PROJET', count: counts.PROJET, rg: 'RG1 · RG2 · RG4' },
        { name: 'PHASE_PROJET', count: counts.PHASE_PROJET, rg: 'RG5' },
        { name: 'INTERVENTION', count: counts.INTERVENTION, rg: 'RG6' },
        { name: 'DOSSIER_AUTORISATION', count: counts.DOSSIER_AUTORISATION, rg: 'RG7' },
        { name: 'AVIS_COMMISSION', count: counts.AVIS_COMMISSION, rg: 'RG8' },
        { name: 'FACTURE', count: counts.FACTURE, rg: 'RG9' },
        { name: 'REGLEMENT', count: counts.REGLEMENT, rg: 'RG10' },
      ]
    : [];

  return (
    <div>
      <div className="kpi-grid">
        <div className="kpi-card accent">
          <div className="kpi-label">Portefeuille Honoraires HT</div>
          <div className="kpi-value">
            {hasFinanceAccess ? fmtMAD(overview?.portefeuilleHonorairesHT) : 'Accès restreint'}
          </div>
          <div className="kpi-foot">{counts?.PROJET ?? 0} projet(s) en base</div>
        </div>

        <div className="kpi-card success">
          <div className="kpi-label">Trésorerie Encaissée</div>
          <div className="kpi-value">
            {hasFinanceAccess ? fmtMAD(overview?.totalEncaisse) : 'Accès restreint'}
          </div>
          <div className="kpi-foot">
            {hasFinanceAccess
              ? `Facturé TTC : ${fmtMAD(overview?.totalFactureTTC)} · Reste : ${fmtMAD(overview?.resteAEncaisser)}`
              : 'Réservé aux pôles Direction & Finance'}
          </div>
        </div>

        <div className="kpi-card warn">
          <div className="kpi-label">Heures Imputées</div>
          <div className="kpi-value">{fmtNumber(overview?.totalHeuresImputees ?? 0, 1)} h</div>
          <div className="kpi-foot">
            {overview?.interventionsEnAttente ?? 0} saisie(s) en attente de validation
          </div>
        </div>

        <div className="kpi-card">
          <div className="kpi-label">Suivi Opérationnel</div>
          <div className="kpi-value">{overview?.dossiersRokhasEnCours ?? 0} Rokhas</div>
          <div className="kpi-foot">
            {overview?.phasesValideesNonFacturees ?? 0} phase(s) validée(s) sans facture (RG9)
          </div>
        </div>
      </div>

      <div className="grid-2">
        <div className="card">
          <div className="card-header">
            <div>
              <h3 className="card-title">Démarrage &amp; Saisie des Données Réelles</h3>
              <p className="card-subtitle">
                Base MySQL prête à recevoir vos vrais clients, terrains et projets
              </p>
            </div>
          </div>
          <div className="card-body">
            {steps.map((step) => (
              <div key={step.label} className={`checklist-item ${step.done ? 'done' : ''}`}>
                <div style={{ display: 'flex', gap: 10, alignItems: 'flex-start' }}>
                  {step.done ? (
                    <CheckCircle2 size={18} color="var(--success)" style={{ flexShrink: 0, marginTop: 2 }} />
                  ) : (
                    <Circle size={18} color="var(--text-muted)" style={{ flexShrink: 0, marginTop: 2 }} />
                  )}
                  <div>
                    <div style={{ fontWeight: 600, fontSize: 13.5 }}>{step.label}</div>
                    <div style={{ fontSize: 12, color: 'var(--text-secondary)', marginTop: 2 }}>
                      {step.detail}
                    </div>
                  </div>
                </div>
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  onClick={() => onNavigate(step.target)}
                >
                  {step.cta} <ArrowRight size={13} />
                </button>
              </div>
            ))}
          </div>
        </div>

        <div className="card">
          <div className="card-header">
            <div>
              <h3 className="card-title">État des 11 Tables MLD 3FN (MySQL)</h3>
              <p className="card-subtitle">Volumétrie temps réel dans la base de données</p>
            </div>
            <span className="badge badge-success">MySQL 8 · 3FN</span>
          </div>
          <div className="card-body no-pad">
            <div className="table-wrap">
              <table>
                <thead>
                  <tr>
                    <th>Table Relationnelle</th>
                    <th>Règles</th>
                    <th className="text-right">Enregistrements</th>
                  </tr>
                </thead>
                <tbody>
                  {tablesList.map((t) => (
                    <tr key={t.name}>
                      <td className="mono" style={{ fontWeight: 600 }}>
                        {t.name}
                      </td>
                      <td>
                        <span className="badge badge-navy">{t.rg}</span>
                      </td>
                      <td className="text-right num" style={{ fontWeight: 600 }}>
                        {t.count}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
