import React, { createContext, useContext, useEffect, useState } from 'react';
import { hasPermission, Permission, PERMISSIONS } from '@vet/shared';
import { apiRequest, setAccessToken, setOnUnauthorized } from './api-client.js';

export interface SessionUser {
  id: string;
  username: string;
  fullName: string;
  roleIds: string[];
}

interface AuthContextValue {
  user: SessionUser | null;
  permissions: string[];
  loading: boolean;
  initialized: boolean;
  login: (username: string, password: string) => Promise<void>;
  bootstrap: (data: {
    username: string;
    fullName: string;
    password: string;
    clinicName?: string;
  }) => Promise<void>;
  logout: () => Promise<void>;
  can: (permission: Permission) => boolean;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<SessionUser | null>(null);
  const [permissions, setPermissions] = useState<string[]>([]);
  const [loading, setLoading] = useState(true);
  const [initialized, setInitialized] = useState(true);

  useEffect(() => {
    setOnUnauthorized(() => {
      setAccessToken(null);
      setUser(null);
      setPermissions([]);
    });

    (async () => {
      try {
        const status = await apiRequest<{ initialized: boolean; authDisabled?: boolean }>(
          '/api/auth/status'
        );
        setInitialized(status.initialized);
        if (status.authDisabled) {
          setUser({
            id: 'local-admin',
            username: 'admin',
            fullName: 'Administrador Local',
            roleIds: ['admin'],
          });
          setPermissions([PERMISSIONS.ALL]);
          return;
        }
        if (status.initialized) {
          const refreshed = await fetch('/api/auth/refresh', {
            method: 'POST',
            credentials: 'include',
          });
          if (refreshed.ok) {
            const data = (await refreshed.json()) as {
              accessToken: string;
              user: SessionUser;
              permissions: string[];
            };
            setAccessToken(data.accessToken);
            setUser(data.user);
            setPermissions(data.permissions);
          }
        }
      } catch {
        // ignore startup network error
      } finally {
        setLoading(false);
      }
    })();
  }, []);

  const login = async (username: string, password: string) => {
    const data = await apiRequest<{
      accessToken: string;
      user: SessionUser;
      permissions: string[];
    }>('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify({ username, password }),
    });
    setAccessToken(data.accessToken);
    setUser(data.user);
    setPermissions(data.permissions);
  };

  const bootstrap = async (payload: {
    username: string;
    fullName: string;
    password: string;
    clinicName?: string;
  }) => {
    const data = await apiRequest<{
      accessToken: string;
      user: SessionUser;
      permissions: string[];
    }>('/api/auth/bootstrap', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
    setInitialized(true);
    setAccessToken(data.accessToken);
    setUser(data.user);
    setPermissions(data.permissions);
  };

  const logout = async () => {
    await apiRequest('/api/auth/logout', { method: 'POST' }).catch(() => undefined);
    setAccessToken(null);
    setUser(null);
    setPermissions([]);
  };

  const can = (permission: Permission) => hasPermission(permissions, permission);

  return (
    <AuthContext.Provider
      value={{ user, permissions, loading, initialized, login, bootstrap, logout, can }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth debe usarse dentro de AuthProvider');
  return ctx;
}
