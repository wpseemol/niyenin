"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import type { SessionUser } from "@/lib/types";

type AuthState = {
  user: SessionUser | null;
  loading: boolean;
  refresh: () => Promise<void>;
  /** `false` when the server could not sign the user out. */
  logout: () => Promise<boolean>;
};

const AuthContext = createContext<AuthState>({
  user: null,
  loading: true,
  refresh: async () => {},
  logout: async () => false,
});

/** The current user, `null` when signed out, or `undefined` when the server could not say. */
async function fetchUser(): Promise<SessionUser | null | undefined> {
  try {
    const res = await fetch("/api/session/me", { credentials: "include", cache: "no-store" });
    if (!res.ok) return undefined;
    const data = (await res.json()) as { user?: SessionUser | null };
    return data.user ?? null;
  } catch {
    return undefined;
  }
}

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<SessionUser | null>(null);
  const [loading, setLoading] = useState(true);

  const apply = useCallback((next: SessionUser | null | undefined) => {
    // A failed check keeps the current state, so a network blip never looks like a sign-out.
    if (next !== undefined) setUser((current) => (JSON.stringify(current) === JSON.stringify(next) ? current : next));
    setLoading(false);
  }, []);

  const refresh = useCallback(async () => apply(await fetchUser()), [apply]);

  const logout = useCallback(async () => {
    const res = await fetch("/api/session/logout", { method: "POST", credentials: "include" }).catch(() => null);
    if (!res?.ok) return false;
    setUser(null);
    return true;
  }, []);

  useEffect(() => {
    let cancelled = false;
    let lastCheck = 0;
    // The storefront shares this login, so look again whenever the visitor comes back to this tab.
    const check = () => {
      if (document.visibilityState !== "visible" || Date.now() - lastCheck < 2000) return;
      lastCheck = Date.now();
      void fetchUser().then((next) => {
        if (!cancelled) apply(next);
      });
    };
    void fetchUser().then((next) => {
      if (!cancelled) apply(next);
    });
    window.addEventListener("focus", check);
    window.addEventListener("pageshow", check);
    document.addEventListener("visibilitychange", check);
    return () => {
      cancelled = true;
      window.removeEventListener("focus", check);
      window.removeEventListener("pageshow", check);
      document.removeEventListener("visibilitychange", check);
    };
  }, [apply]);

  const value = useMemo(() => ({ user, loading, refresh, logout }), [user, loading, refresh, logout]);
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  return useContext(AuthContext);
}
