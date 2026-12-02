"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode
} from "react";
import type { AegisPermission, OperatorProfile } from "@/lib/security/rbac";

interface AuthContextValue {
  user: OperatorProfile | null;
  loading: boolean;
  refresh: () => Promise<OperatorProfile | null>;
  logout: () => Promise<void>;
  hasPermission: (permission: AegisPermission) => boolean;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<OperatorProfile | null>(null);
  const [loading, setLoading] = useState<boolean>(true);

  const refresh = useCallback(async (): Promise<OperatorProfile | null> => {
    if (typeof fetch !== "function") {
      setLoading(false);
      return null;
    }
    try {
      const res = await fetch("/api/v1/auth/me", {
        method: "GET",
        credentials: "same-origin",
        cache: "no-store"
      });
      if (!res.ok) {
        setUser(null);
        return null;
      }
      const data = (await res.json()) as { user?: OperatorProfile };
      const nextUser = data.user ?? null;
      setUser(nextUser);
      return nextUser;
    } catch {
      setUser(null);
      return null;
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  const logout = useCallback(async () => {
    try {
      await fetch("/api/v1/auth/logout", {
        method: "POST",
        credentials: "same-origin"
      });
    } finally {
      setUser(null);
    }
  }, []);

  const hasPermission = useCallback(
    (permission: AegisPermission): boolean => {
      if (!user || !user.is_active) return false;
      return user.permissions.includes(permission);
    },
    [user]
  );

  const value = useMemo<AuthContextValue>(
    () => ({ user, loading, refresh, logout, hasPermission }),
    [user, loading, refresh, logout, hasPermission]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

const FALLBACK_AUTH: AuthContextValue = {
  user: null,
  loading: false,
  refresh: async () => null,
  logout: async () => {},
  hasPermission: () => false
};

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  return ctx ?? FALLBACK_AUTH;
}
