import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { AppState } from "react-native";
import { api, getToken, isOffline, loadToken, onTokenChange, setToken } from "./api";
import { applyAgencyConfig } from "./config";
import { clearSaved, readSaved, writeSaved } from "./offline";
import { storage } from "./storage";
import type { AgencyConfig, ClientRequest, Favorite, Me, Vehicle } from "./types";

const SEEN_KEY = "mi-jd-consultas-vistas";
/** Respuestas leídas de a una (al abrir esa conversación): id → fecha de la respuesta. */
const OPENED_KEY = "mi-jd-consultas-abiertas";
const GUEST_KEY = "mi-jd-invitado";
const WELCOME_KEY = "mi-jd-bienvenida";
/** Al volver a la app se actualiza sola si lo que muestra es de hace más que esto. */
const STALE_MS = 5 * 60000;
const RETRY_MS = 30000;

type SessionState = {
  ready: boolean;
  signedIn: boolean;
  /** Entró sin cuenta: ve el catálogo, compara y deja sus datos. */
  guest: boolean;
  enterGuest: () => void;
  me: Me | null;
  /** WhatsApp, sucursales y versión de la app; también sin cuenta. */
  config: AgencyConfig | null;
  loading: boolean;
  error: string;
  /** Sin señal: de cuándo son los datos que se están mostrando. */
  offlineSince: string | null;
  refresh: () => Promise<void>;
  signIn: (token: string) => Promise<void>;
  signOut: () => Promise<void>;
  /** Cambio local inmediato (favoritos) mientras se confirma con el servidor. */
  patchMe: (fn: (me: Me) => Me) => void;
  /** Favoritos: los de la cuenta o, sin cuenta, los guardados en el teléfono. */
  favorites: Favorite[];
  setGuestFavorites: (next: Favorite[]) => void;
  /** Auto elegido (si el cliente tiene varios). */
  vehicle: Vehicle | null;
  selectVehicle: (id: string) => void;
  /** Respuestas de la agencia que el cliente todavia no vio. */
  unread: ClientRequest[];
  /** Sin nada, todas; con una consulta, solo esa. */
  markSeen: (request?: ClientRequest) => void;
  /** null mientras no se sabe. false: falta mostrar la bienvenida. */
  welcomed: boolean | null;
  finishWelcome: () => void;
};

const SessionContext = createContext<SessionState | null>(null);

export function SessionProvider({ children }: { children: ReactNode }) {
  const [ready, setReady] = useState(false);
  const [token, setTokenState] = useState<string | null>(null);
  const [guest, setGuest] = useState(false);
  const [me, setMe] = useState<Me | null>(null);
  const [config, setConfig] = useState<AgencyConfig | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [offlineSince, setOfflineSince] = useState<string | null>(null);
  const [guestFavorites, setGuestFavs] = useState<Favorite[]>([]);
  const [vehicleId, setVehicleId] = useState<string | null>(null);
  const [seenAt, setSeenAt] = useState<string | null>(null);
  const [opened, setOpened] = useState<Record<string, string>>({});
  const [welcomed, setWelcomed] = useState<boolean | null>(null);
  /** De cuándo son los datos en pantalla. */
  const loadedAt = useRef<string | null>(null);

  // La configuracion se aplica antes de guardar el estado: el render que dispara ya la usa.
  const loadConfig = useCallback((next: AgencyConfig | null | undefined) => {
    if (!next) return;
    applyAgencyConfig(next);
    setConfig(next);
  }, []);

  useEffect(() => {
    void (async () => {
      const [t, seen, read, asGuest, welcome] = await Promise.all([loadToken(), storage.get(SEEN_KEY), storage.get(OPENED_KEY), storage.get(GUEST_KEY), storage.get(WELCOME_KEY)]);
      if (t) {
        const saved = await readSaved<Me>("me");
        if (saved && getToken() === t) {
          loadedAt.current = saved.at;
          loadConfig(saved.data.config);
          setMe(saved.data);
        }
      } else {
        const [agency, favs] = await Promise.all([readSaved<AgencyConfig>("agencia"), readSaved<Favorite[]>("favoritos")]);
        loadConfig(agency?.data);
        setGuestFavs(favs?.data ?? []);
      }
      setTokenState(t);
      setSeenAt(seen);
      try {
        setOpened(read ? (JSON.parse(read) as Record<string, string>) : {});
      } catch {
        // Guardado roto: a lo sumo una respuesta vuelve a figurar como nueva.
      }
      setGuest(!t && asGuest === "1");
      setWelcomed(welcome === "1");
      setReady(true);
    })();
    return onTokenChange((t) => {
      // Otra cuenta (o ninguna): lo guardado era de la anterior.
      void clearSaved("me");
      loadedAt.current = null;
      setOfflineSince(null);
      setTokenState(t);
      setGuest(false);
      void storage.remove(GUEST_KEY);
      if (!t) setMe(null);
    });
  }, [loadConfig]);

  const refresh = useCallback(async () => {
    const current = getToken();
    setLoading(true);
    try {
      if (current) {
        const data = await api.me();
        // Cerró sesión (o entró otro) mientras se cargaba: no es de quien está mirando.
        if (getToken() !== current) return;
        loadConfig(data.config);
        setMe(data);
        void writeSaved("me", data);
      } else {
        const { config: agency, android_url, android_version } = await api.app();
        if (agency) {
          const full = { ...agency, apk_url: android_url ?? undefined, apk_version: android_version ?? undefined };
          loadConfig(full);
          void writeSaved("agencia", full);
        }
      }
      loadedAt.current = new Date().toISOString();
      setError("");
      setOfflineSince(null);
    } catch (err) {
      const offline = isOffline(err);
      setOfflineSince(offline ? loadedAt.current : null);
      // Con datos guardados alcanza el aviso de "sin conexión"; el error es para cuando no hay nada.
      setError(offline && loadedAt.current ? "" : err instanceof Error ? err.message : "No pudimos cargar tus datos.");
    } finally {
      setLoading(false);
    }
  }, [loadConfig]);

  useEffect(() => {
    if (ready) void refresh();
  }, [ready, token, refresh]);

  // Al volver a la app, y cada tanto mientras no hay señal.
  useEffect(() => {
    if (!ready) return;
    const sub = AppState.addEventListener("change", (state) => {
      if (state !== "active") return;
      if (!loadedAt.current || Date.now() - Date.parse(loadedAt.current) > STALE_MS) void refresh();
    });
    return () => sub.remove();
  }, [ready, refresh]);
  useEffect(() => {
    if (!offlineSince) return;
    const id = setInterval(() => {
      if (AppState.currentState === "active") void refresh();
    }, RETRY_MS);
    return () => clearInterval(id);
  }, [offlineSince, refresh]);

  const enterGuest = useCallback(() => {
    setGuest(true);
    void storage.set(GUEST_KEY, "1").catch(() => undefined);
  }, []);

  const setGuestFavorites = useCallback((next: Favorite[]) => {
    setGuestFavs(next);
    void writeSaved("favoritos", next);
  }, []);

  const signIn = useCallback(
    async (t: string) => {
      const pending = guestFavorites;
      await setToken(t);
      if (!pending.length) return;
      // Lo que guardó sin cuenta pasa a la cuenta (y desde ahí sí se le avisa si baja de precio).
      setGuestFavorites([]);
      await Promise.allSettled(pending.map((f) => api.addFavorite(f.price_list_id)));
      void refresh();
    },
    [guestFavorites, setGuestFavorites, refresh],
  );

  const finishWelcome = useCallback(() => {
    setWelcomed(true);
    void storage.set(WELCOME_KEY, "1").catch(() => undefined);
  }, []);

  const markSeen = useCallback((request?: ClientRequest) => {
    if (request) {
      setOpened((current) => {
        const next = { ...current, [request.id]: request.updated_at };
        void storage.set(OPENED_KEY, JSON.stringify(next));
        return next;
      });
      return;
    }
    const now = new Date().toISOString();
    setSeenAt(now);
    setOpened({});
    void storage.set(SEEN_KEY, now);
    void storage.remove(OPENED_KEY);
  }, []);

  const vehicle = me?.vehicles.find((v) => v.id === vehicleId) ?? me?.vehicles[0] ?? null;
  const unread = useMemo(
    () => (me?.requests ?? []).filter((r) => r.respuesta && (!seenAt || Date.parse(r.updated_at) > Date.parse(seenAt)) && opened[r.id] !== r.updated_at),
    [me, seenAt, opened],
  );
  const signedIn = Boolean(token);

  const value = useMemo<SessionState>(
    () => ({
      ready,
      signedIn,
      guest,
      enterGuest,
      me,
      config,
      loading,
      error,
      offlineSince,
      refresh,
      signIn,
      signOut: () => setToken(null),
      patchMe: (fn) => setMe((current) => (current ? fn(current) : current)),
      favorites: signedIn ? (me?.favorites ?? []) : guestFavorites,
      setGuestFavorites,
      vehicle,
      selectVehicle: setVehicleId,
      unread,
      markSeen,
      welcomed,
      finishWelcome,
    }),
    [ready, signedIn, guest, enterGuest, me, config, loading, error, offlineSince, refresh, signIn, guestFavorites, setGuestFavorites, vehicle, unread, markSeen, welcomed, finishWelcome],
  );

  return <SessionContext.Provider value={value}>{children}</SessionContext.Provider>;
}

export function useSession() {
  const ctx = useContext(SessionContext);
  if (!ctx) throw new Error("useSession fuera de SessionProvider");
  return ctx;
}
