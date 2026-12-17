// Login del CRM. Usuario y clave se validan en el servidor (/api/crm-login), que devuelve un
// token de Supabase para el equipo: con ese token la base atiende al CRM y con la anon key sola
// no. Ver api/_crm/session.js.
const AUTH_KEY = "auth";
const TOKEN_KEY = "crm-token";
const EXPIRES_KEY = "crm-token-expira";
/** El servidor todavia no firma tokens (falta SUPABASE_JWT_SECRET): se sigue con la anon key. */
const NO_TOKEN = "sin-token";
/** Margen para no mandar un token que vence en medio de un pedido. */
const EXPIRY_MARGIN_MS = 60_000;
/** Sin token del servidor (modo transicion) la sesion igual se renueva cada 12 h. */
const NO_TOKEN_TTL_MS = 12 * 60 * 60 * 1000;

function expiresAt() {
  return Number(localStorage.getItem(EXPIRES_KEY) || "0");
}

export function isAuthenticated() {
  if (localStorage.getItem(AUTH_KEY) !== "ok") return false;
  const token = localStorage.getItem(TOKEN_KEY);
  // Sesiones de antes del login en el servidor: se vuelve a ingresar una vez.
  if (!token) return false;
  // "sin-token" (servidor sin SUPABASE_JWT_SECRET) tambien vence: asi, cuando el servidor ya
  // firma tokens, la sesion vieja pide entrar de nuevo en vez de quedar anonima para siempre.
  return expiresAt() - EXPIRY_MARGIN_MS > Date.now();
}

/** Token para la base y los endpoints /api/*; null si no hay (modo transicion o sesion vencida). */
export function getCrmToken() {
  const token = localStorage.getItem(TOKEN_KEY);
  if (!token || token === NO_TOKEN) return null;
  if (expiresAt() - EXPIRY_MARGIN_MS <= Date.now()) return null;
  return token;
}

/** Headers para los endpoints propios (/api/*). */
export function crmAuthHeaders(): Record<string, string> {
  const token = getCrmToken();
  return token ? { Authorization: `Bearer ${token}` } : {};
}

/** Si la sesion vencio con la pagina abierta, se sale al login. */
export function handleExpiredSession() {
  const token = localStorage.getItem(TOKEN_KEY);
  if (!token || isAuthenticated()) return;
  logout();
  if (typeof window !== "undefined" && window.location.pathname !== "/login") window.location.assign("/login");
}

export async function login(username: string, password: string): Promise<{ ok: boolean; error?: string }> {
  let response: Response;
  try {
    response = await fetch("/api/crm-login", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ username: username.trim(), password: password.trim() }),
    });
  } catch {
    return { ok: false, error: "Sin conexión con el servidor." };
  }
  const data = (await response.json().catch(() => null)) as { ok?: boolean; token?: string | null; expiresAt?: number | null; error?: string } | null;
  if (!response.ok || !data?.ok) {
    return { ok: false, error: data?.error || "Usuario o contraseña incorrectos." };
  }
  localStorage.setItem(TOKEN_KEY, data.token || NO_TOKEN);
  localStorage.setItem(EXPIRES_KEY, String(data.expiresAt || Date.now() + NO_TOKEN_TTL_MS));
  localStorage.setItem(AUTH_KEY, "ok");
  return { ok: true };
}

export function logout() {
  localStorage.removeItem(AUTH_KEY);
  localStorage.removeItem(TOKEN_KEY);
  localStorage.removeItem(EXPIRES_KEY);
}
