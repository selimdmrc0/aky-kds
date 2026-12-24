import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { api, clearLegacyStoredSession, onUnauthorized } from '../api/client';
import { AuthUser } from '../types/api';

interface AuthContextValue {
  user: AuthUser | null;
  /** Açılışta oturum çerezi kontrol edilirken true */
  loading: boolean;
  /** Oturum süresi dolduğu için çıkış yapıldıysa true (giriş sayfasında bilgi göstermek için). */
  sessionExpired: boolean;
  login: (email: string, password: string) => Promise<AuthUser>;
  logout: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

/**
 * Oturum, backend'in koyduğu httpOnly çerezdedir; arayüz belirteci görmez ve saklamaz.
 * Sayfa açılınca /auth/session ile oturumun hâlâ geçerli olup olmadığına bakılır.
 */
export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [loading, setLoading] = useState(true);
  const [sessionExpired, setSessionExpired] = useState(false);

  useEffect(() => {
    clearLegacyStoredSession();
    let cancelled = false;
    api
      .session()
      .then((r) => !cancelled && setUser(r.user))
      .catch(() => !cancelled && setUser(null))
      .finally(() => !cancelled && setLoading(false));
    return () => {
      cancelled = true;
    };
  }, []);

  // Herhangi bir API çağrısı 401 alırsa durumu temizle; ProtectedRoute giriş sayfasına yönlendirir.
  useEffect(() => {
    onUnauthorized(() => {
      setUser(null);
      setSessionExpired(true);
    });
    return () => onUnauthorized(null);
  }, []);

  const login = useCallback(async (email: string, password: string): Promise<AuthUser> => {
    const res = await api.login(email, password);
    setUser(res.user);
    setSessionExpired(false);
    return res.user;
  }, []);

  const logout = useCallback(async () => {
    try {
      await api.logout();
    } finally {
      setUser(null);
    }
  }, []);

  return (
    <AuthContext.Provider value={{ user, loading, sessionExpired, login, logout }}>
      {children}
    </AuthContext.Provider>
  );
};

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used inside AuthProvider');
  }
  return ctx;
}
