import { API_URL } from "./config";
import { storage } from "./storage";
import type { AgencyConfig, CatalogItem, Me, SavedSearch } from "./types";

const TOKEN_KEY = "mi-jd-token";
let token: string | null = null;
const listeners = new Set<(token: string | null) => void>();

export async function loadToken() {
  token = await storage.get(TOKEN_KEY);
  return token;
}

export function getToken() {
  return token;
}

export async function setToken(next: string | null) {
  token = next;
  if (next) await storage.set(TOKEN_KEY, next);
  else await storage.remove(TOKEN_KEY);
  listeners.forEach((fn) => fn(next));
}

export function onTokenChange(fn: (token: string | null) => void) {
  listeners.add(fn);
  return () => {
    listeners.delete(fn);
  };
}

export class ApiError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

/** true si no se llegó al servidor (sin señal o muy lenta), no si el servidor contestó un error. */
export function isOffline(err: unknown) {
  return err instanceof ApiError && err.status === 0;
}

// Con muy poca señal un pedido puede quedar colgado minutos: se corta y cuenta como sin conexión.
const READ_TIMEOUT = 20000;
const SEND_TIMEOUT = 90000;

async function call<T>(path: string, init: { method?: string; body?: unknown } = {}): Promise<T> {
  if (!API_URL) throw new ApiError(0, "La app no tiene configurada la dirección del servidor.");
  let response: Response;
  const abort = new AbortController();
  const timer = setTimeout(() => abort.abort(), init.body ? SEND_TIMEOUT : READ_TIMEOUT);
  try {
    response = await fetch(`${API_URL}/api/mi/${path}`, {
      method: init.method ?? (init.body ? "POST" : "GET"),
      headers: {
        Accept: "application/json",
        ...(init.body ? { "Content-Type": "application/json" } : {}),
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
      body: init.body ? JSON.stringify(init.body) : undefined,
      signal: abort.signal,
    });
  } catch {
    throw new ApiError(0, "Sin conexión. Revisá internet y probá de nuevo.");
  } finally {
    clearTimeout(timer);
  }
  const data = await response.json().catch(() => ({ ok: false, error: "Respuesta inválida del servidor." }));
  if (!response.ok || !data.ok) {
    if (response.status === 401 && token) await setToken(null);
    if (response.status === 413) throw new ApiError(413, "Las fotos pesan demasiado. Probá sacando alguna y mandalo de nuevo.");
    throw new ApiError(response.status, data.error || "Ocurrió un error.");
  }
  return data as T;
}

export const api = {
  activar: (dni: string, code: string, password: string) =>
    call<{ token: string }>("activar", { body: { dni, code, password } }),
  login: (dni: string, password: string) => call<{ token: string }>("login", { body: { dni, password } }),
  changePassword: (current: string, password: string) => call<{ token: string }>("password", { body: { current, password } }),
  me: () => call<Me>("me"),
  /** Datos públicos de la agencia, sin sesión. Falta config si la API es anterior al modo invitado. */
  app: () => call<{ android_url: string | null; android_version: string | null; config?: AgencyConfig }>("app"),
  /** Consulta de alguien sin cuenta: entra al CRM como lead. */
  contact: (input: { nombre: string; telefono: string; mensaje?: string; price_list_id?: string }) => call<{ duplicate?: boolean }>("contacto", { body: input }),
  catalogo: () => call<{ items: CatalogItem[] }>("catalogo"),
  addRecord: (input: Record<string, unknown>) => call("libreta", { body: input }),
  addRequest: (input: Record<string, unknown>) => call<{ duplicate?: boolean }>("solicitudes", { body: input }),
  /** Contesta dentro de una consulta ya hecha. */
  replyRequest: (requestId: string, mensaje: string) => call("solicitudes", { body: { request_id: requestId, mensaje } }),
  /** Foto del auto del cliente; null la saca. */
  setCarPhoto: (vehicleId: string, foto: string | null) => call("auto", { body: { vehicle_id: vehicleId, foto } }),
  addFavorite: (priceListId: string) => call("favoritos", { body: { price_list_id: priceListId } }),
  removeFavorite: (priceListId: string) =>
    call(`favoritos?price_list_id=${encodeURIComponent(priceListId)}`, { method: "DELETE" }),
  registerPush: (pushToken: string, platform: string) => call("push", { body: { token: pushToken, platform } }),
  unregisterPush: (pushToken: string) => call(`push?token=${encodeURIComponent(pushToken)}`, { method: "DELETE" }),
  recoverPassword: (dni: string) => call("recuperar", { body: { dni } }),
  addSearch: (texto: string, marca: string) => call<{ busqueda: SavedSearch | null; duplicate?: boolean }>("busquedas", { body: { texto, marca } }),
  removeSearch: (id: string) => call(`busquedas?id=${encodeURIComponent(id)}`, { method: "DELETE" }),
  reportError: (input: Record<string, unknown>) => call("error", { body: input }),
  track: (eventos: { e: string; ref?: string | null; t: string }[], plataforma: string) => call("eventos", { body: { eventos, plataforma } }),
};
