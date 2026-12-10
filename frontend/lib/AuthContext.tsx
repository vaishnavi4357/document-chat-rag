'use client';

import { createContext, useCallback, useContext, useEffect, useState, ReactNode } from 'react';
import { apiFetch, ApiError } from './api';

export interface AuthUser {
  id: string;
  email: string;
}

interface AuthContextValue {
  user: AuthUser | null;
  token: string | null;
  isLoading: boolean;
  login: (email: string, password: string) => Promise<void>;
  signup: (email: string, password: string) => Promise<void>;
  logout: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined);
const TOKEN_KEY = 'document_ai_token';

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [token, setToken] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    const stored = sessionStorage.getItem(TOKEN_KEY);
    if (!stored) {
      setIsLoading(false);
      return;
    }
    apiFetch<{ user: AuthUser }>('/api/auth/me', { token: stored })
      .then((data) => {
        setToken(stored);
        setUser(data.user);
      })
      .catch(() => {
        sessionStorage.removeItem(TOKEN_KEY);
      })
      .finally(() => setIsLoading(false));
  }, []);

  const applySession = useCallback((nextToken: string, nextUser: AuthUser) => {
    sessionStorage.setItem(TOKEN_KEY, nextToken);
    setToken(nextToken);
    setUser(nextUser);
  }, []);

  const login = useCallback(
    async (email: string, password: string) => {
      const data = await apiFetch<{ user: AuthUser; token: string }>('/api/auth/login', {
        method: 'POST',
        body: { email, password },
      });
      applySession(data.token, data.user);
    },
    [applySession]
  );

  const signup = useCallback(
    async (email: string, password: string) => {
      const data = await apiFetch<{ user: AuthUser; token: string }>('/api/auth/signup', {
        method: 'POST',
        body: { email, password },
      });
      applySession(data.token, data.user);
    },
    [applySession]
  );

  const logout = useCallback(async () => {
    sessionStorage.removeItem(TOKEN_KEY);
    setToken(null);
    setUser(null);
    try {
      await apiFetch('/api/auth/logout', { method: 'POST' });
    } catch {
      // best-effort cookie cleanup; client-side session is already cleared
    }
  }, []);

  return (
    <AuthContext.Provider value={{ user, token, isLoading, login, signup, logout }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return ctx;
}

export { ApiError };
