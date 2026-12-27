import React, { useState } from 'react';
import {
  Building2,
  Clock,
  CreditCard,
  Database,
  FileCheck2,
  KeyRound,
  LayoutDashboard,
  LogOut,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { api } from '../api/client';
import { useToast } from './Toast';
import { Modal } from './Modal';
import type { OverviewResponse } from '../types/models';

export type NavKey =
  | 'overview'
  | 'projets'
  | 'autorisations'
  | 'interventions'
  | 'facturation'
  | 'referentiels';

interface LayoutProps {
  active: NavKey;
  onNavigate: (key: NavKey) => void;
  title: string;
  subtitle: string;
  headerAction?: React.ReactNode;
  overview: OverviewResponse | null;
  children: React.ReactNode;
}

export const Layout: React.FC<LayoutProps> = ({
  active,
  onNavigate,
  title,
  subtitle,
  headerAction,
  overview,
  children,
}) => {
  const { user, logout, canManageFinance } = useAuth();
  const { notify } = useToast();
  const [pwdOpen, setPwdOpen] = useState(false);
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [savingPwd, setSavingPwd] = useState(false);

  const handleChangePwd = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingPwd(true);
    try {
      await api.changePassword(currentPassword, newPassword);
      notify('Mot de passe mis à jour avec succès.', 'success');
      setPwdOpen(false);
      setCurrentPassword('');
      setNewPassword('');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Erreur mot de passe', 'danger');
    } finally {
      setSavingPwd(false);
    }
  };

  return (
    <div className="app-shell">
      <aside className="sidebar">
        <div className="sidebar-brand">
          <div className="brand-mark">MGA</div>
          <div>
            <div className="brand-name">My Group Architecture</div>
            <div className="brand-sub">SARL · Rabat · MLD 3FN</div>
          </div>
        </div>

        <nav className="sidebar-nav">
          <div className="nav-group-label">Navigation</div>
          <button
            type="button"
            className={`nav-item ${active === 'overview' ? 'active' : ''}`}
            onClick={() => onNavigate('overview')}
          >
            <LayoutDashboard size={17} />
            <span>Vue d&apos;ensemble</span>
          </button>

          <button
            type="button"
            className={`nav-item ${active === 'referentiels' ? 'active' : ''}`}
            onClick={() => onNavigate('referentiels')}
          >
            <Database size={17} />
            <span>Référentiels &amp; Équipe</span>
            {overview && (
              <span className="nav-pill">
                {overview.counts.CLIENT + overview.counts.TERRAIN}
              </span>
            )}
          </button>

          <div className="nav-group-label">Opérations Métier</div>
          <button
            type="button"
            className={`nav-item ${active === 'projets' ? 'active' : ''}`}
            onClick={() => onNavigate('projets')}
          >
            <Building2 size={17} />
            <span>Projets &amp; Phases</span>
            {overview && <span className="nav-pill">{overview.counts.PROJET}</span>}
          </button>

          <button
            type="button"
            className={`nav-item ${active === 'interventions' ? 'active' : ''}`}
            onClick={() => onNavigate('interventions')}
          >
            <Clock size={17} />
            <span>Heures &amp; Imputations</span>
            {overview && <span className="nav-pill">{overview.counts.INTERVENTION}</span>}
          </button>

          <button
            type="button"
            className={`nav-item ${active === 'autorisations' ? 'active' : ''}`}
            onClick={() => onNavigate('autorisations')}
          >
            <FileCheck2 size={17} />
            <span>Autorisations Rokhas</span>
            {overview && (
              <span className="nav-pill">{overview.counts.DOSSIER_AUTORISATION}</span>
            )}
          </button>

          {canManageFinance && (
            <button
              type="button"
              className={`nav-item ${active === 'facturation' ? 'active' : ''}`}
              onClick={() => onNavigate('facturation')}
            >
              <CreditCard size={17} />
              <span>Facturation &amp; Règlements</span>
              {overview && <span className="nav-pill">{overview.counts.FACTURE}</span>}
            </button>
          )}
        </nav>

        <div className="sidebar-footer">
          {user && (
            <div className="user-chip">
              <strong>
                {user.prenomCollab} {user.nomCollab}
              </strong>
              <span>
                {user.fonction} · Pôle {user.codeDept}
                {user.numOrdreArchitecte ? ` · ${user.numOrdreArchitecte}` : ''}
              </span>
            </div>
          )}
          <div style={{ display: 'flex', gap: 6 }}>
            <button
              type="button"
              className="btn-ghost-dark"
              onClick={() => setPwdOpen(true)}
              title="Changer le mot de passe"
            >
              <KeyRound size={14} /> Mot de passe
            </button>
            <button type="button" className="btn-ghost-dark" onClick={logout}>
              <LogOut size={14} /> Quitter
            </button>
          </div>
        </div>
      </aside>

      <div className="main-wrap">
        <header className="topbar">
          <div>
            <h1 className="page-title">{title}</h1>
            <p className="page-subtitle">{subtitle}</p>
          </div>
          {headerAction && <div>{headerAction}</div>}
        </header>

        <main className="content">{children}</main>
      </div>

      <Modal
        open={pwdOpen}
        title="Modifier mon mot de passe"
        subtitle="Minimum 8 caractères (hachage Argon2id côté serveur)"
        onClose={() => setPwdOpen(false)}
      >
        <form onSubmit={handleChangePwd}>
          <div className="form-grid">
            <div className="form-group full">
              <label>Mot de passe actuel</label>
              <input
                type="password"
                className="form-control"
                value={currentPassword}
                onChange={(e) => setCurrentPassword(e.target.value)}
                required
              />
            </div>
            <div className="form-group full">
              <label>Nouveau mot de passe (min. 8 caractères)</label>
              <input
                type="password"
                className="form-control"
                minLength={8}
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                required
              />
            </div>
          </div>
          <div className="form-actions">
            <button type="button" className="btn btn-ghost" onClick={() => setPwdOpen(false)}>
              Annuler
            </button>
            <button type="submit" className="btn btn-primary" disabled={savingPwd}>
              {savingPwd ? 'Enregistrement...' : 'Mettre à jour'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
};
