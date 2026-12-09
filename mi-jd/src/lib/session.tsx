import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { api, loadToken, onTokenChange, setToken } from "./api";
import type { Me, Vehicle } from "./types";

type SessionState = {
  ready: boolean;
  signedIn: boolean;
  me: Me | null;
  loading: boolean;
  error: string;
  refresh: () => Promise<void>;
  signIn: (token: string) => Promise<void>;
  signOut: () => Promise<void>;
  /** Auto elegido (si el cliente tiene varios). */
  vehicle: Vehicle | null;
  selectVehicle: (id: string) => void;
};

const SessionContext = createContext<SessionState | null>(null);

export function SessionProvider({ children }: { children: ReactNode }) {
  const [ready, setReady] = useState(false);
  const [token, setTokenState] = useState<string | null>(null);
  const [me, setMe] = useState<Me | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [vehicleId, setVehicleId] = useState<string | null>(null);

  useEffect(() => {
    loadToken().then((t) => {
      setTokenState(t);
      setReady(true);
    });
    return onTokenChange((t) => {
      setTokenState(t);
      if (!t) setMe(null);
    });
  }, []);

  const refresh = useCallback(async () => {
    setLoading(true);
    try {
      setMe(await api.me());
      setError("");
    } catch (err) {
      setError(err instanceof Error ? err.message : "No pudimos cargar tus datos.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (token) void refresh();
  }, [token, refresh]);

  const vehicle = me?.vehicles.find((v) => v.id === vehicleId) ?? me?.vehicles[0] ?? null;

  const value = useMemo<SessionState>(
    () => ({
      ready,
      signedIn: Boolean(token),
      me,
      loading,
      error,
      refresh,
      signIn: (t) => setToken(t),
      signOut: () => setToken(null),
      vehicle,
      selectVehicle: setVehicleId,
    }),
    [ready, token, me, loading, error, refresh, vehicle],
  );

  return <SessionContext.Provider value={value}>{children}</SessionContext.Provider>;
}

export function useSession() {
  const ctx = useContext(SessionContext);
  if (!ctx) throw new Error("useSession fuera de SessionProvider");
  return ctx;
}
