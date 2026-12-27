import React, { createContext, useContext, useEffect, useState } from 'react';
import { api, getStoredToken, setStoredToken } from '../api/client';
import type { Collaborateur } from '../types/models';

interface AuthContextValue {
  user: Collaborateur | null;
  loading: boolean;
  login: (emailPro: string, password: string) => Promise<void>;
  logout: () => void;
  isDirection: boolean;
  canManageStudies: boolean;
  canManageAutorisations: boolean;
  canManageFinance: boolean;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<Collaborateur | null>(null);
  const [loading, setLoading] = useState(true);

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
    const res = await api.login(emailPro, password);
    setStoredToken(res.token);
    setUser(res.user);
  };

  const logout = () => {
    setStoredToken(null);
    setUser(null);
  };

  const isDirection = !!user && (user.codeDept === 'DIR' || user.categorieRole === 'Direction');
  const isOna = !!user?.numOrdreArchitecte?.trim();
  const canManageStudies = isDirection || (user?.codeDept === 'ETU' && isOna);
  const canManageAutorisations =
    isDirection || user?.codeDept === 'AUT' || user?.categorieRole === 'Autorisations';
  const canManageFinance =
    isDirection || user?.codeDept === 'ADM' || user?.categorieRole === 'Administratif';

  return (
    <AuthContext.Provider
      value={{
        user,
        loading,
        login,
        logout,
        isDirection,
        canManageStudies,
        canManageAutorisations,
        canManageFinance,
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
