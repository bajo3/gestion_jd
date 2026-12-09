import * as SecureStore from "expo-secure-store";
import { API_URL } from "./config";
import type { CatalogItem, Me } from "./types";

const TOKEN_KEY = "mi-jd-token";
let token: string | null = null;
const listeners = new Set<(token: string | null) => void>();

export async function loadToken() {
  token = await SecureStore.getItemAsync(TOKEN_KEY).catch(() => null);
  return token;
}

export function getToken() {
  return token;
}

export async function setToken(next: string | null) {
  token = next;
  if (next) await SecureStore.setItemAsync(TOKEN_KEY, next);
  else await SecureStore.deleteItemAsync(TOKEN_KEY).catch(() => undefined);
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

async function call<T>(path: string, init: { method?: string; body?: unknown } = {}): Promise<T> {
  if (!API_URL) throw new ApiError(0, "La app no tiene configurada la dirección del servidor.");
  let response: Response;
  try {
    response = await fetch(`${API_URL}/api/mi/${path}`, {
      method: init.method ?? (init.body ? "POST" : "GET"),
      headers: {
        Accept: "application/json",
        ...(init.body ? { "Content-Type": "application/json" } : {}),
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
      body: init.body ? JSON.stringify(init.body) : undefined,
    });
  } catch {
    throw new ApiError(0, "Sin conexión. Revisá internet y probá de nuevo.");
  }
  const data = await response.json().catch(() => ({ ok: false, error: "Respuesta inválida del servidor." }));
  if (!response.ok || !data.ok) {
    if (response.status === 401 && token) await setToken(null);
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
  catalogo: () => call<{ items: CatalogItem[] }>("catalogo"),
  addRecord: (input: Record<string, unknown>) => call("libreta", { body: input }),
  addRequest: (input: Record<string, unknown>) => call<{ duplicate?: boolean }>("solicitudes", { body: input }),
  addFavorite: (priceListId: string) => call("favoritos", { body: { price_list_id: priceListId } }),
  removeFavorite: (priceListId: string) =>
    call(`favoritos?price_list_id=${encodeURIComponent(priceListId)}`, { method: "DELETE" }),
  registerPush: (pushToken: string, platform: string) => call("push", { body: { token: pushToken, platform } }),
  unregisterPush: (pushToken: string) => call(`push?token=${encodeURIComponent(pushToken)}`, { method: "DELETE" }),
};
