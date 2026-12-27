import React, { useState } from 'react';
import { Lock } from 'lucide-react';
import { useAuth } from '../context/AuthContext';

export const LoginPage: React.FC = () => {
  const { login, sessionNotice } = useAuth();
  const [email, setEmail] = useState('admin@mygrouparchitecture.ma');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      await login(email.trim(), password);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Échec de connexion');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="login-shell">
      <div className="login-card">
        <div className="login-brand">
          <div className="brand-mark">MGA</div>
          <div>
            <div style={{ fontWeight: 700, fontSize: 16 }}>MGA Pilotage</div>
            <div style={{ fontSize: 12, color: 'var(--text-secondary)' }}>
              My Group Architecture SARL — Rabat
            </div>
          </div>
        </div>

        <h2 style={{ margin: '0 0 6px', fontSize: 18 }}>Connexion Collaborateur</h2>
        <p style={{ margin: '0 0 18px', fontSize: 13, color: 'var(--text-secondary)' }}>
          Accès sécurisé par rôle (Direction, Études, Autorisations, Administratif).
        </p>

        {(error || sessionNotice) && (
          <div className="login-error">{error || sessionNotice}</div>
        )}

        <form onSubmit={handleSubmit}>
          <div className="form-group" style={{ marginBottom: 14 }}>
            <label>Email professionnel</label>
            <input
              type="email"
              className="form-control"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="prenom.nom@mygrouparchitecture.ma"
              required
            />
          </div>

          <div className="form-group" style={{ marginBottom: 18 }}>
            <label>Mot de passe</label>
            <input
              type="password"
              className="form-control"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="••••••••"
              required
            />
          </div>

          <button
            type="submit"
            className="btn btn-primary"
            style={{ width: '100%' }}
            disabled={submitting}
          >
            <Lock size={15} />
            {submitting ? 'Connexion...' : 'Se connecter'}
          </button>
        </form>

        <p className="form-hint" style={{ marginTop: 16 }}>
          Premier démarrage ? Utilisez le compte bootstrap initial défini dans{' '}
          <span className="mono">db/migrations/002_bootstrap.sql</span>, puis ajoutez vos
          collaborateurs réels dans <strong>Référentiels &amp; Équipe</strong>.
        </p>
      </div>
    </div>
  );
};
