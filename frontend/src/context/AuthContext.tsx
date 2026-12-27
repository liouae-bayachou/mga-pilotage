import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import {
  api,
  getStoredToken,
  setStoredToken,
  setUnauthorizedHandler,
} from '../api/client';
import type { Collaborateur } from '../types/models';

interface AuthContextValue {
  user: Collaborateur | null;
  loading: boolean;
  sessionNotice: string | null;
  login: (emailPro: string, password: string) => Promise<void>;
  logout: () => void;
  isDirection: boolean;
  canManageStudies: boolean;
  canManageAutorisations: boolean;
  canManageFinance: boolean;
  canManageReferentiels: boolean;
  canViewSalaryRates: boolean;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<Collaborateur | null>(null);
  const [loading, setLoading] = useState(true);
  const [sessionNotice, setSessionNotice] = useState<string | null>(null);

  const logout = useCallback(() => {
    setStoredToken(null);
    setUser(null);
  }, []);

  useEffect(() => {
    setUnauthorizedHandler((reason) => {
      setUser(null);
      setSessionNotice(reason || 'Votre session a expiré. Veuillez vous reconnecter.');
    });
    return () => setUnauthorizedHandler(null);
  }, []);

  useEffect(() => {
    const token = getStoredToken();
    if (!token) {
      setLoading(false);
      return;
    }
    api
      .me()
      .then((u) => setUser(u))
      .catch(() => {
        setStoredToken(null);
        setUser(null);
      })
      .finally(() => setLoading(false));
  }, []);

  const login = async (emailPro: string, password: string) => {
    setSessionNotice(null);
    const res = await api.login(emailPro, password);
    setStoredToken(res.token);
    setUser(res.user);
  };

  const isDirection = !!user && (user.codeDept === 'DIR' || user.categorieRole === 'Direction');
  const isOna = !!user?.numOrdreArchitecte?.trim();
  const canManageStudies = isDirection || (user?.codeDept === 'ETU' && isOna);
  const canManageAutorisations =
    isDirection || user?.codeDept === 'AUT' || user?.categorieRole === 'Autorisations';
  const canManageFinance =
    isDirection || user?.codeDept === 'ADM' || user?.categorieRole === 'Administratif';
  const canManageReferentiels =
    isDirection || canManageStudies || canManageAutorisations || canManageFinance;
  const canViewSalaryRates = isDirection || canManageStudies || canManageFinance;

  return (
    <AuthContext.Provider
      value={{
        user,
        loading,
        sessionNotice,
        login,
        logout,
        isDirection,
        canManageStudies,
        canManageAutorisations,
        canManageFinance,
        canManageReferentiels,
        canViewSalaryRates,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
