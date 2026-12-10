import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import {
  api,
  clearAuthSession,
  getStoredToken,
  onUnauthorized,
  getStoredUser,
  setAuthSession,
} from '../api/client';
import { AuthUser } from '../types/api';

interface AuthContextValue {
  user: AuthUser | null;
  token: string | null;
  /** Oturum süresi dolduğu için çıkış yapıldıysa true (giriş sayfasında bilgi göstermek için). */
  sessionExpired: boolean;
  login: (email: string, password: string) => Promise<AuthUser>;
  logout: () => void;
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [token, setToken] = useState<string | null>(() => getStoredToken());
  const [user, setUser] = useState<AuthUser | null>(() => getStoredUser());
  const [sessionExpired, setSessionExpired] = useState(false);

  // Herhangi bir API çağrısı 401 alırsa durumu temizle; ProtectedRoute giriş sayfasına yönlendirir.
  useEffect(() => {
    onUnauthorized(() => {
      setToken(null);
      setUser(null);
      setSessionExpired(true);
    });
    return () => onUnauthorized(null);
  }, []);

  const login = useCallback(async (email: string, password: string): Promise<AuthUser> => {
    const res = await api.login(email, password);
    setAuthSession(res.accessToken, res.user);
    setToken(res.accessToken);
    setUser(res.user);
    setSessionExpired(false);
    return res.user;
  }, []);

  const logout = useCallback(() => {
    clearAuthSession();
    setToken(null);
    setUser(null);
  }, []);

  return (
    <AuthContext.Provider value={{ user, token, sessionExpired, login, logout }}>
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
