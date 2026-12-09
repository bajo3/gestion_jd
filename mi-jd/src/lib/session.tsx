import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { api, loadToken, onTokenChange, setToken } from "./api";
import { applyAgencyConfig } from "./config";
import { storage } from "./storage";
import type { ClientRequest, Me, Vehicle } from "./types";

const SEEN_KEY = "mi-jd-consultas-vistas";

type SessionState = {
  ready: boolean;
  signedIn: boolean;
  me: Me | null;
  loading: boolean;
  error: string;
  refresh: () => Promise<void>;
  signIn: (token: string) => Promise<void>;
  signOut: () => Promise<void>;
  /** Cambio local inmediato (favoritos) mientras se confirma con el servidor. */
  patchMe: (fn: (me: Me) => Me) => void;
  /** Auto elegido (si el cliente tiene varios). */
  vehicle: Vehicle | null;
  selectVehicle: (id: string) => void;
  /** Respuestas de la agencia que el cliente todavia no vio. */
  unread: ClientRequest[];
  markSeen: () => void;
};

const SessionContext = createContext<SessionState | null>(null);

export function SessionProvider({ children }: { children: ReactNode }) {
  const [ready, setReady] = useState(false);
  const [token, setTokenState] = useState<string | null>(null);
  const [me, setMe] = useState<Me | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [vehicleId, setVehicleId] = useState<string | null>(null);
  const [seenAt, setSeenAt] = useState<string | null>(null);

  useEffect(() => {
    Promise.all([loadToken(), storage.get(SEEN_KEY)]).then(([t, seen]) => {
      setTokenState(t);
      setSeenAt(seen);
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
      const data = await api.me();
      // Antes de setMe: asi el render que dispara ya usa el WhatsApp, sucursales y reglas nuevas.
      applyAgencyConfig(data.config);
      setMe(data);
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

  const markSeen = useCallback(() => {
    const now = new Date().toISOString();
    setSeenAt(now);
    void storage.set(SEEN_KEY, now);
  }, []);

  const vehicle = me?.vehicles.find((v) => v.id === vehicleId) ?? me?.vehicles[0] ?? null;
  const unread = useMemo(
    () => (me?.requests ?? []).filter((r) => r.respuesta && (!seenAt || Date.parse(r.updated_at) > Date.parse(seenAt))),
    [me, seenAt],
  );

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
      patchMe: (fn) => setMe((current) => (current ? fn(current) : current)),
      vehicle,
      selectVehicle: setVehicleId,
      unread,
      markSeen,
    }),
    [ready, token, me, loading, error, refresh, vehicle, unread, markSeen],
  );

  return <SessionContext.Provider value={value}>{children}</SessionContext.Provider>;
}

export function useSession() {
  const ctx = useContext(SessionContext);
  if (!ctx) throw new Error("useSession fuera de SessionProvider");
  return ctx;
}
