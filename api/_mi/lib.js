// Utilidades compartidas por los endpoints de Mi JD.
//
// La app del cliente nunca habla directo con Supabase: estos endpoints usan la service role
// (solo del lado servidor) y cada respuesta se limita a los datos del cliente de la sesion.
// La sesion es un token firmado con MI_JD_SESSION_SECRET que guarda el id del cliente y la
// version de sesion de su cuenta; regenerar el codigo desde el CRM sube la version y corta
// todas las sesiones abiertas.

import { createHmac, randomBytes, randomUUID, scrypt as scryptCb, timingSafeEqual, createHash } from "node:crypto";
import { promisify } from "node:util";

const scrypt = promisify(scryptCb);

export const BUCKET = "vehicle-files";
const SESSION_DAYS = 180;
const MAX_FAILED_ATTEMPTS = 5;
const LOCK_MINUTES = 15;
const MAX_PHOTO_BYTES = 3 * 1024 * 1024;

export class HttpError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

export function getConfig() {
  return {
    supabaseUrl: (process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL || "").replace(/\/$/, ""),
    serviceKey: process.env.SUPABASE_SERVICE_ROLE_KEY || "",
    sessionSecret: process.env.MI_JD_SESSION_SECRET || "",
  };
}

function assertConfigured() {
  const { supabaseUrl, serviceKey, sessionSecret } = getConfig();
  if (!supabaseUrl || !serviceKey || !sessionSecret) {
    throw new HttpError(503, "Mi JD no esta configurada (faltan SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY o MI_JD_SESSION_SECRET).");
  }
}

function serviceHeaders(extra = {}) {
  const { serviceKey } = getConfig();
  return { apikey: serviceKey, Authorization: `Bearer ${serviceKey}`, ...extra };
}

/** PostgREST con la service role. */
// quiet(err): devuelve true para un error esperado que el que llama maneja (no se loguea como error).
export async function db(path, { method = "GET", body, prefer, quiet } = {}) {
  const { supabaseUrl } = getConfig();
  const response = await fetch(`${supabaseUrl}/rest/v1/${path}`, {
    method,
    headers: serviceHeaders({ "Content-Type": "application/json", ...(prefer ? { Prefer: prefer } : {}) }),
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  if (!response.ok) {
    const detail = await response.text().catch(() => "");
    const err = new HttpError(502, "No pudimos conectarnos con la agencia. Proba de nuevo en un rato.");
    err.detail = detail;
    if (!quiet?.(err)) {
      console.error(`[mi-jd] Supabase ${response.status} en ${method} ${path.split("?")[0]}: ${detail.slice(0, 300)}`);
    }
    throw err;
  }
  if (response.status === 204) return null;
  const textBody = await response.text();
  return textBody ? JSON.parse(textBody) : null;
}

export const enc = (value) => encodeURIComponent(value);

// ---------------------------------------------------------------------------------------------
// Pedido / respuesta

export function handler(methods, fn) {
  return async function route(request, response) {
    response.setHeader("Cache-Control", "no-store");
    try {
      if (!methods.includes(request.method)) throw new HttpError(405, "Metodo no permitido.");
      assertConfigured();
      const result = await fn(request, response);
      if (!response.headersSent) response.status(200).json({ ok: true, ...(result || {}) });
    } catch (error) {
      const status = error instanceof HttpError ? error.status : 500;
      if (status === 500) console.error("[mi-jd]", error);
      response.status(status).json({ ok: false, error: status === 500 ? "Ocurrio un error inesperado." : error.message });
    }
  };
}

export function body(request) {
  const raw = request.body;
  if (!raw) return {};
  if (typeof raw === "string") {
    try {
      return JSON.parse(raw);
    } catch {
      throw new HttpError(400, "Pedido invalido.");
    }
  }
  return raw;
}

export function text(value, max = 2000) {
  if (typeof value === "number" && Number.isFinite(value)) return String(value);
  return typeof value === "string" ? value.trim().slice(0, max) : "";
}

export function int(value) {
  const n = typeof value === "number" ? value : Number(String(value ?? "").replace(/\D/g, ""));
  return Number.isFinite(n) && String(value ?? "").trim() !== "" ? Math.round(n) : null;
}

export function normalizeDni(value) {
  return text(value, 30).replace(/\D/g, "");
}

// ---------------------------------------------------------------------------------------------
// Contrasenas, codigos y sesion

export async function hashPassword(password) {
  const salt = randomBytes(16);
  const key = await scrypt(password, salt, 64);
  return `scrypt$${salt.toString("base64")}$${key.toString("base64")}`;
}

export async function verifyPassword(password, stored) {
  const [scheme, saltB64, keyB64] = String(stored || "").split("$");
  if (scheme !== "scrypt" || !saltB64 || !keyB64) return false;
  const expected = Buffer.from(keyB64, "base64");
  const actual = await scrypt(password, Buffer.from(saltB64, "base64"), expected.length);
  return timingSafeEqual(expected, actual);
}

/** Igual que la RPC mi_jd_issue_activation: sha256("<client_id>:<codigo>"). */
export function activationHash(clientId, code) {
  return createHash("sha256").update(`${clientId}:${code}`).digest("hex");
}

export function validatePassword(password) {
  if (typeof password !== "string" || password.length < 6) throw new HttpError(400, "La contrasena tiene que tener al menos 6 caracteres.");
  if (password.length > 200) throw new HttpError(400, "La contrasena es demasiado larga.");
}

function sign(payload) {
  return createHmac("sha256", getConfig().sessionSecret).update(payload).digest("base64url");
}

export function createSession(clientId, version) {
  const payload = Buffer.from(JSON.stringify({ c: clientId, v: version, e: Date.now() + SESSION_DAYS * 86400000 })).toString("base64url");
  return `${payload}.${sign(payload)}`;
}

function readToken(request) {
  const header = request.headers?.authorization || "";
  const token = header.replace(/^Bearer\s+/i, "");
  const [payload, signature] = token.split(".");
  if (!payload || !signature) return null;
  const expected = Buffer.from(sign(payload));
  const given = Buffer.from(signature);
  if (expected.length !== given.length || !timingSafeEqual(expected, given)) return null;
  try {
    const data = JSON.parse(Buffer.from(payload, "base64url").toString());
    if (!data.c || typeof data.e !== "number" || data.e < Date.now()) return null;
    return data;
  } catch {
    return null;
  }
}

/** Cliente de la sesion si vino un token valido; si no, null (para endpoints sin sesion obligatoria). */
export function optionalClientId(request) {
  return readToken(request)?.c ?? null;
}

/** Errores de PostgREST/Postgres que significan "falta la migracion" (tabla o columna nueva). */
export function isMissingSchema(err) {
  return /42P01|42703|PGRST20[045]|does not exist|Could not find/i.test(String(err?.detail ?? err?.message ?? ""));
}

/** Devuelve { clientId, account } o tira 401. */
export async function requireClient(request) {
  const session = readToken(request);
  if (!session) throw new HttpError(401, "Tu sesion vencio. Volve a ingresar.");
  // select=* y no la lista de columnas: blocked_at existe solo despues de la migracion 20261209e.
  const rows = await db(`gestion_jd_client_accounts?client_id=eq.${enc(session.c)}&select=*`);
  const account = rows?.[0];
  if (!account || !account.activated_at || !account.password_hash || account.session_version !== session.v) {
    throw new HttpError(401, "Tu sesion vencio. Volve a ingresar.");
  }
  assertNotBlocked(account);
  return { clientId: session.c, account };
}

/** La agencia puede suspender el acceso desde el CRM (MI-JD > Clientes). */
export function assertNotBlocked(account) {
  if (account?.blocked_at) {
    throw new HttpError(403, "Tu acceso a Mi JD esta suspendido. Comunicate con la agencia.");
  }
}

// Bloqueo por intentos fallidos (DNI + codigo o DNI + contrasena).
export function assertNotLocked(account) {
  if (account?.locked_until && new Date(account.locked_until).getTime() > Date.now()) {
    throw new HttpError(429, `Demasiados intentos. Proba de nuevo en ${LOCK_MINUTES} minutos o pedile un codigo nuevo a la agencia.`);
  }
}

export async function registerFailure(account) {
  if (!account) return;
  const attempts = (account.failed_attempts || 0) + 1;
  const locked = attempts >= MAX_FAILED_ATTEMPTS;
  await db(`gestion_jd_client_accounts?client_id=eq.${enc(account.client_id)}`, {
    method: "PATCH",
    body: {
      failed_attempts: locked ? 0 : attempts,
      locked_until: locked ? new Date(Date.now() + LOCK_MINUTES * 60000).toISOString() : account.locked_until ?? null,
      updated_at: new Date().toISOString(),
    },
  });
}

/** Busca cliente + cuenta por DNI. Devuelve null si no existe ninguno de los dos. */
export async function findAccountByDni(dni) {
  const normalized = normalizeDni(dni);
  if (normalized.length < 6) return null;
  const clients = await db(`gestion_jd_clients?dni_normalized=eq.${enc(normalized)}&select=id&limit=1`);
  const clientId = clients?.[0]?.id;
  if (!clientId) return null;
  const accounts = await db(`gestion_jd_client_accounts?client_id=eq.${enc(clientId)}&select=*`);
  return accounts?.[0] ?? null;
}

// ---------------------------------------------------------------------------------------------
// Catalogo

/**
 * Ids de las unidades marcadas como vendidas en la lista de precios ("Marcar como vendido" en el
 * CRM escribe "Vendido" en control_mark). La vista del catalogo solo mira is_public, asi que se
 * filtran aca para que una unidad vendida no siga apareciendo en la app.
 */
export async function soldUnitIds() {
  const rows = await db("gestion_jd_lista_precios?control_mark=ilike.*vendid*&select=id");
  return new Set((rows || []).map((row) => row.id));
}

// Configuracion de la agencia (CRM > MI-JD > Configuración) ----------------------------------

/** Mismos valores por defecto que el CRM (src/types/miJd.ts) y la app (mi-jd/src/lib/rules.ts). */
export const DEFAULT_CONFIG = Object.freeze({
  whatsapp: "",
  sucursales: [],
  service_km: 10000,
  service_meses: 12,
  precio_catalogo: "ambos",
  apk_url: "",
  apk_version: "",
});

const PRICE_MODES = ["contado", "lista", "ambos"];

function textLines(value) {
  return Array.isArray(value) ? value.map((v) => String(v ?? "").trim()).filter(Boolean).slice(0, 20) : [];
}

/** Completa con los valores por defecto lo que falte o venga mal. */
export function normalizeConfig(raw) {
  const data = raw && typeof raw === "object" ? raw : {};
  const positive = (value, fallback) => {
    const n = Number(value);
    return Number.isFinite(n) && n > 0 ? Math.round(n) : fallback;
  };
  const sucursales = (Array.isArray(data.sucursales) ? data.sucursales : [])
    .map((s) => (s && typeof s === "object" ? s : {}))
    .map((s) => ({
      nombre: String(s.nombre ?? "").trim(),
      direccion: String(s.direccion ?? "").trim(),
      mapa: /^https:\/\//i.test(String(s.mapa ?? "").trim()) ? String(s.mapa).trim() : "",
      horarios: textLines(s.horarios),
      telefonos: textLines(s.telefonos),
    }))
    .filter((s) => s.nombre || s.direccion)
    .slice(0, 20);
  return {
    whatsapp: String(data.whatsapp ?? "").replace(/\D/g, ""),
    sucursales,
    service_km: positive(data.service_km, DEFAULT_CONFIG.service_km),
    service_meses: positive(data.service_meses, DEFAULT_CONFIG.service_meses),
    precio_catalogo: PRICE_MODES.includes(data.precio_catalogo) ? data.precio_catalogo : DEFAULT_CONFIG.precio_catalogo,
    apk_url: /^https:\/\//i.test(String(data.apk_url ?? "").trim()) ? String(data.apk_url).trim().slice(0, 500) : "",
    // Version de la APK de ese link (ej. 0.2.0): una app instalada mas vieja muestra "Hay una version nueva".
    apk_version: /^\d{1,3}(\.\d{1,3}){0,2}$/.test(String(data.apk_version ?? "").trim()) ? String(data.apk_version).trim() : "",
  };
}

/** La configuracion guardada; si todavia no esta la tabla (migracion 20261209d), los valores por defecto. */
export async function agencyConfig() {
  try {
    const rows = await db("gestion_jd_mi_config?id=eq.mi_jd&select=data");
    return normalizeConfig(rows?.[0]?.data);
  } catch {
    return normalizeConfig({});
  }
}

// ---------------------------------------------------------------------------------------------
// Autos del cliente y archivos

/** Ids de los autos de las operaciones finalizadas del cliente. */
export async function clientVehicleIds(clientId) {
  const ops = await db(`gestion_jd_operations?client_id=eq.${enc(clientId)}&status=eq.finalizada&vehicle_id=not.is.null&select=vehicle_id`);
  return [...new Set((ops || []).map((op) => op.vehicle_id))];
}

export async function assertOwnsVehicle(clientId, vehicleId) {
  if (!vehicleId) return;
  const ids = await clientVehicleIds(clientId);
  if (!ids.includes(vehicleId)) throw new HttpError(403, "Ese auto no esta asociado a tu cuenta.");
}

/**
 * Sube una foto en data URL (jpeg/png/webp) y devuelve su storage_path. Con name queda en esa
 * ruta fija y pisa la anterior (foto del auto); sin name, en una ruta nueva.
 */
export async function uploadPhoto(clientId, dataUrl, { name } = {}) {
  const match = /^data:(image\/(?:jpeg|png|webp));base64,([A-Za-z0-9+/=]+)$/.exec(String(dataUrl || ""));
  if (!match) throw new HttpError(400, "La foto no tiene un formato valido.");
  const bytes = Buffer.from(match[2], "base64");
  if (bytes.length > MAX_PHOTO_BYTES) throw new HttpError(413, "La foto es demasiado grande.");
  const ext = match[1].split("/")[1].replace("jpeg", "jpg");
  const path = `mi-jd/${clientId}/${name || `${randomUUID()}.${ext}`}`;
  const { supabaseUrl } = getConfig();
  const response = await fetch(`${supabaseUrl}/storage/v1/object/${BUCKET}/${path}`, {
    method: "POST",
    headers: serviceHeaders({ "Content-Type": match[1], "x-upsert": name ? "true" : "false" }),
    body: bytes,
  });
  if (!response.ok) {
    console.error("[mi-jd] upload", response.status, await response.text().catch(() => ""));
    throw new HttpError(502, "No pudimos subir la foto. Proba de nuevo.");
  }
  return path;
}

/** Borra fotos subidas que quedaron sin solicitud (si fallo el alta). No tira error. */
export async function removePhotos(paths) {
  const list = (paths || []).filter(Boolean);
  if (!list.length) return;
  const { supabaseUrl } = getConfig();
  await fetch(`${supabaseUrl}/storage/v1/object/${BUCKET}`, {
    method: "DELETE",
    headers: serviceHeaders({ "Content-Type": "application/json" }),
    body: JSON.stringify({ prefixes: list }),
  }).catch((err) => console.error("[mi-jd] limpiar fotos", err));
}

export const carPhotoName = (vehicleId) => `auto-${vehicleId}.jpg`;

/**
 * Fotos que el cliente le puso a sus autos: { [vehicleId]: { path, key } }. No hay columna para
 * esto: la ruta es fija por auto y se pregunta al storage cuales existen. key cambia con cada
 * foto nueva, para que la app no siga mostrando la anterior.
 */
export async function carPhotos(clientId) {
  const { supabaseUrl } = getConfig();
  const folder = `mi-jd/${clientId}`;
  const response = await fetch(`${supabaseUrl}/storage/v1/object/list/${BUCKET}`, {
    method: "POST",
    headers: serviceHeaders({ "Content-Type": "application/json" }),
    body: JSON.stringify({ prefix: folder, search: "auto-", limit: 100 }),
  }).catch(() => null);
  if (!response?.ok) return {};
  const files = await response.json().catch(() => []);
  const out = {};
  for (const file of Array.isArray(files) ? files : []) {
    const vehicleId = /^auto-(.+)\.jpg$/.exec(String(file?.name ?? ""))?.[1];
    if (vehicleId) out[vehicleId] = { path: `${folder}/${file.name}`, key: `${vehicleId}-${Date.parse(file.updated_at) || 0}` };
  }
  return out;
}

/** Links firmados (1 hora) para paths del bucket. Devuelve { [path]: url }. */
export async function signPaths(paths) {
  const unique = [...new Set(paths.filter(Boolean))];
  if (!unique.length) return {};
  const { supabaseUrl } = getConfig();
  const response = await fetch(`${supabaseUrl}/storage/v1/object/sign/${BUCKET}`, {
    method: "POST",
    headers: serviceHeaders({ "Content-Type": "application/json" }),
    body: JSON.stringify({ expiresIn: 3600, paths: unique }),
  });
  if (!response.ok) return {};
  const rows = await response.json().catch(() => []);
  const out = {};
  for (const row of rows || []) {
    if (row?.signedURL && row.path) out[row.path] = `${supabaseUrl}/storage/v1${row.signedURL}`;
  }
  return out;
}

// ---------------------------------------------------------------------------------------------
// Notificaciones push (Expo Push API; no necesita credenciales propias)

export async function sendPush(clientId, { title, body: message, data }) {
  const tokens = await db(`gestion_jd_client_push_tokens?client_id=eq.${enc(clientId)}&select=token`);
  const list = (tokens || []).map((t) => t.token).filter((t) => /^Expo(nent)?PushToken\[/.test(t));
  if (!list.length) return 0;
  const response = await fetch("https://exp.host/--/api/v2/push/send", {
    method: "POST",
    headers: { "Content-Type": "application/json", Accept: "application/json" },
    body: JSON.stringify(list.map((to) => ({ to, title, body: message, data, sound: "default" }))),
  });
  const result = await response.json().catch(() => null);
  // Tokens dados de baja (desinstalo la app): se borran.
  const dead = (result?.data || [])
    .map((ticket, i) => (ticket?.details?.error === "DeviceNotRegistered" ? list[i] : null))
    .filter(Boolean);
  if (dead.length) await db(`gestion_jd_client_push_tokens?token=in.(${dead.map((t) => `"${t}"`).map(enc).join(",")})`, { method: "DELETE" });
  return list.length - dead.length;
}
