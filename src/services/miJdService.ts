import { supabase } from "@/services/supabaseClient";
import { createPriceListItem, updatePriceListPhotos } from "@/services/priceListService";
import { emptyPriceListItem, type PriceCurrency } from "@/types/priceList";
import {
  CLIENT_REQUEST_LABELS,
  DEFAULT_MI_JD_CONFIG,
  type ClientRequest,
  type ClientRequestState,
  type MiJdCatalogPrice,
  type MiJdConfig,
  type MiJdQuickReply,
  type MiJdSucursal,
  type ServiceRecord,
  type ServiceRecordType,
} from "@/types/miJd";

function client() {
  if (!supabase) throw new Error("Supabase no está configurado.");
  return supabase;
}

export type MiJdAccountStatus = {
  clientId: string;
  activatedAt: string | null;
  lastLoginAt: string | null;
  activationExpiresAt: string | null;
  codePending: boolean;
};

const STATUS_CHUNK = 200;

/** Estado de la cuenta de Mi JD de cada cliente. Va en tandas para no armar pedidos enormes. */
export async function getMiJdStatus(clientIds: string[]): Promise<Record<string, MiJdAccountStatus>> {
  if (!clientIds.length) return {};
  const chunks: string[][] = [];
  for (let i = 0; i < clientIds.length; i += STATUS_CHUNK) chunks.push(clientIds.slice(i, i + STATUS_CHUNK));
  const results = await Promise.all(
    chunks.map(async (ids) => {
      const { data, error } = await client().rpc("mi_jd_account_status", { p_client_ids: ids });
      if (error) throw new Error(error.message);
      return (data ?? []) as Array<Record<string, unknown>>;
    }),
  );
  const out: Record<string, MiJdAccountStatus> = {};
  for (const row of results.flat()) {
    out[String(row.client_id)] = {
      clientId: String(row.client_id),
      activatedAt: (row.activated_at as string) ?? null,
      lastLoginAt: (row.last_login_at as string) ?? null,
      activationExpiresAt: (row.activation_expires_at as string) ?? null,
      codePending: Boolean(row.code_pending),
    };
  }
  return out;
}

/** Lo que el CRM ve de la cuenta de un cliente (gestion de usuarios). */
export type MiJdAccountDetails = MiJdAccountStatus & {
  blockedAt: string | null;
  failedAttempts: number;
  lockedUntil: string | null;
  /** Celulares con avisos (push) activados. */
  devices: number;
};

/**
 * Detalle de las cuentas. Usa mi_jd_account_details (migracion 20261209e); si todavia no esta,
 * cae al estado basico y manageable queda en false (sin suspender ni cerrar sesiones).
 */
export async function getMiJdDetails(clientIds: string[]): Promise<{ details: Record<string, MiJdAccountDetails>; manageable: boolean }> {
  if (!clientIds.length) return { details: {}, manageable: true };
  const chunks: string[][] = [];
  for (let i = 0; i < clientIds.length; i += STATUS_CHUNK) chunks.push(clientIds.slice(i, i + STATUS_CHUNK));
  try {
    const results = await Promise.all(
      chunks.map(async (ids) => {
        const { data, error } = await client().rpc("mi_jd_account_details", { p_client_ids: ids });
        if (error) throw new Error(error.message);
        return (data ?? []) as Array<Record<string, unknown>>;
      }),
    );
    const details: Record<string, MiJdAccountDetails> = {};
    for (const row of results.flat()) {
      details[String(row.client_id)] = {
        clientId: String(row.client_id),
        activatedAt: (row.activated_at as string) ?? null,
        lastLoginAt: (row.last_login_at as string) ?? null,
        activationExpiresAt: (row.activation_expires_at as string) ?? null,
        codePending: Boolean(row.code_pending),
        blockedAt: (row.blocked_at as string) ?? null,
        failedAttempts: Number(row.failed_attempts ?? 0),
        lockedUntil: (row.locked_until as string) ?? null,
        devices: Number(row.devices ?? 0),
      };
    }
    return { details, manageable: true };
  } catch {
    const basic = await getMiJdStatus(clientIds);
    const details: Record<string, MiJdAccountDetails> = {};
    for (const [id, status] of Object.entries(basic)) {
      details[id] = { ...status, blockedAt: null, failedAttempts: 0, lockedUntil: null, devices: 0 };
    }
    return { details, manageable: false };
  }
}

async function accountAction(fn: string, args: Record<string, unknown>) {
  const { error } = await client().rpc(fn, args);
  if (error) {
    if (/function|schema cache/i.test(error.message)) throw new Error("Falta aplicar la migración 20261209e_mi_jd_usuarios.sql en Supabase.");
    throw new Error(error.message);
  }
}

/** Suspende (o reactiva) el acceso. Suspender cierra sus sesiones y le saca los avisos. */
export function setMiJdBlocked(clientId: string, blocked: boolean) {
  return accountAction("mi_jd_set_blocked", { p_client_id: clientId, p_blocked: blocked });
}

/** Cierra la sesion en todos sus celulares; la contrasena sigue igual. */
export function closeMiJdSessions(clientId: string) {
  return accountAction("mi_jd_close_sessions", { p_client_id: clientId });
}

/** Saca el bloqueo de 15 minutos por intentos fallidos. */
export function unlockMiJd(clientId: string) {
  return accountAction("mi_jd_unlock", { p_client_id: clientId });
}

export type MiJdActivity = {
  requests: ClientRequest[];
  records: Array<ServiceRecordSummary & { descripcion: string | null }>;
  favorites: Array<{ price_list_id: string; created_at: string; unit: { brand: string; unit: string; year_label: string | null } | null }>;
};

/** Lo que hizo un cliente en la app: solicitudes, cargas en la libreta y favoritos. */
export async function getMiJdActivity(clientId: string): Promise<MiJdActivity> {
  const db = client();
  const [requests, records, favorites] = await Promise.all([
    db.from("gestion_jd_client_requests")
      .select("*, unit:gestion_jd_lista_precios(id,brand,unit,year_label,cash_price,list_price,currency)")
      .eq("client_id", clientId)
      .order("created_at", { ascending: false })
      .limit(30),
    db.from("gestion_jd_service_records")
      .select("vehicle_id,fecha,kilometros,tipo,source,created_at,descripcion")
      .eq("client_id", clientId)
      .eq("source", "cliente")
      .order("created_at", { ascending: false })
      .limit(30),
    db.from("gestion_jd_favorites")
      .select("price_list_id,created_at,unit:gestion_jd_lista_precios(brand,unit,year_label)")
      .eq("client_id", clientId)
      .order("created_at", { ascending: false })
      .limit(30),
  ]);
  for (const result of [requests, records, favorites]) if (result.error) throw new Error(result.error.message);
  return {
    requests: (requests.data ?? []) as ClientRequest[],
    records: (records.data ?? []) as MiJdActivity["records"],
    favorites: (favorites.data ?? []) as unknown as MiJdActivity["favorites"],
  };
}

/** Genera un codigo nuevo (invalida el anterior y cierra las sesiones abiertas del cliente). */
export async function issueMiJdCode(clientId: string): Promise<{ code: string; expiresAt: string }> {
  const { data, error } = await client().rpc("mi_jd_issue_activation", { p_client_id: clientId });
  if (error) throw new Error(error.message);
  const row = (Array.isArray(data) ? data[0] : data) as { code: string; expires_at: string } | undefined;
  if (!row?.code) throw new Error("No se pudo generar el código.");
  return { code: row.code, expiresAt: row.expires_at };
}

// Libreta -------------------------------------------------------------------------------------

export async function listServiceRecords(vehicleId: string): Promise<ServiceRecord[]> {
  const { data, error } = await client()
    .from("gestion_jd_service_records")
    .select("*")
    .eq("vehicle_id", vehicleId)
    .order("fecha", { ascending: false })
    .order("created_at", { ascending: false });
  if (error) throw new Error(error.message);
  return (data ?? []) as ServiceRecord[];
}

export async function addServiceRecord(input: Omit<ServiceRecord, "id" | "created_at" | "source" | "client_id" | "storage_path">) {
  const { error } = await client().from("gestion_jd_service_records").insert({ ...input, source: "agencia" });
  if (error) throw new Error(error.message);
}

export async function deleteServiceRecord(id: string) {
  const { error } = await client().from("gestion_jd_service_records").delete().eq("id", id);
  if (error) throw new Error(error.message);
}

export async function setDocumentVisibleToClient(documentId: string, visible: boolean) {
  const { error } = await client().from("vehicle_documents").update({ visible_cliente: visible }).eq("id", documentId);
  if (error) throw new Error(error.message);
}

// Solicitudes ---------------------------------------------------------------------------------

const REQUEST_SELECT =
  "*, client:gestion_jd_clients(id,nombre,dni,celular,telefono), vehicle:gestion_jd_vehicles(id,brand,model,license_plate,year), unit:gestion_jd_lista_precios(id,brand,unit,year_label,cash_price,list_price,currency,photo_url)";

export async function listClientRequests(): Promise<ClientRequest[]> {
  const { data, error } = await client()
    .from("gestion_jd_client_requests")
    .select(REQUEST_SELECT)
    .order("created_at", { ascending: false })
    .limit(300);
  if (error) throw new Error(error.message);
  return (data ?? []) as ClientRequest[];
}

export async function countOpenClientRequests(): Promise<number> {
  if (!supabase) return 0;
  const { count, error } = await supabase
    .from("gestion_jd_client_requests")
    .select("id", { count: "exact", head: true })
    .eq("estado", "nueva");
  if (error) return 0;
  return count ?? 0;
}

export async function updateClientRequest(
  id: string,
  patch: Partial<Pick<ClientRequest, "estado" | "respuesta" | "notas_internas" | "asignado_a" | "price_list_id">>,
) {
  const { error } = await client().from("gestion_jd_client_requests").update(patch).eq("id", id);
  if (error) throw new Error(error.message);
  // Si hay respuesta nueva, se le avisa al cliente por push (si tiene la app con avisos activados).
  if (patch.respuesta) {
    await fetch("/api/mi/aviso", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ request_id: id }),
    }).catch(() => undefined);
  }
}

export function requestPhotoUrl(path: string) {
  if (!supabase) return "";
  return supabase.storage.from("vehicle-files").getPublicUrl(path).data.publicUrl;
}

/** Lo que la agencia confirma (o corrige) antes de publicar un auto en consignacion. */
export type ConsignmentApproval = {
  brand: string;
  unit: string;
  version: string;
  yearLabel: string;
  kmLabel: string;
  color: string;
  fuel: string;
  gearbox: string;
  price: number | null;
  currency: PriceCurrency;
  respuesta: string;
};

/**
 * Aprueba una consignacion de Mi JD: crea la unidad en la lista de precios (publica, asi aparece
 * en el catalogo de la app), le pone las fotos del cliente y deja la solicitud resuelta apuntando
 * a esa unidad. El cliente recibe la respuesta por push.
 */
export async function approveConsignment(request: ClientRequest, input: ConsignmentApproval) {
  if (!input.brand.trim() || !input.unit.trim()) throw new Error("Completá marca y modelo.");
  const db = client();
  // Se relee la solicitud: si otra pestaña (u otro vendedor) ya la publico, no se duplica.
  const fresh = await db.from("gestion_jd_client_requests").select("price_list_id").eq("id", request.id).maybeSingle();
  if (fresh.error) throw new Error(fresh.error.message);
  if (request.price_list_id || fresh.data?.price_list_id) throw new Error("Esta consignación ya está publicada. Tocá Actualizar.");

  const photos = (request.fotos ?? []).map(requestPhotoUrl).filter(Boolean);
  // La portada de la unidad es la primera foto del cliente y se guarda junto con el alta. Si un intento
  // anterior creo la unidad y fallo despues, se la encuentra por esa foto y se reusa en vez de crear otra.
  let unitId: string | null = null;
  if (photos[0]) {
    const previous = await db.from("gestion_jd_lista_precios").select("id").eq("photo_url", photos[0]).limit(1);
    if (previous.error) throw new Error(previous.error.message);
    unitId = previous.data?.[0]?.id ? String(previous.data[0].id) : null;
  }
  if (!unitId) {
    const created = await createPriceListItem({
      ...emptyPriceListItem(input.brand.trim().toUpperCase()),
      unit: input.unit.trim(),
      version: input.version.trim(),
      yearLabel: input.yearLabel.trim(),
      kmLabel: input.kmLabel.trim(),
      color: input.color.trim(),
      fuel: input.fuel.trim(),
      gearbox: input.gearbox.trim(),
      cashPrice: input.price,
      currency: input.currency,
      controlMark: "Disponible",
      photoUrl: photos[0] ?? "",
      isPublic: true,
      sortOrder: 9999,
    });
    if (!created.persisted) throw new Error("No se pudo crear la unidad en la base. Probá de nuevo.");
    unitId = created.item.id;
  }
  if (photos.length) await updatePriceListPhotos(unitId, photos);
  await updateClientRequest(request.id, {
    estado: "resuelta",
    price_list_id: unitId,
    respuesta: input.respuesta.trim() || "¡Listo! Tu auto ya está publicado en el catálogo de Mi JD.",
  });
  return { unitId };
}

export const REQUEST_STATE_LABELS: Record<ClientRequestState, string> = {
  nueva: "Nueva",
  en_curso: "En curso",
  resuelta: "Resuelta",
  descartada: "Descartada",
};

// Panel Mi JD ---------------------------------------------------------------------------------

/** Mismo criterio que la API (soldUnitIds): una unidad "vendida" no aparece en el catalogo. */
export function isSoldMark(controlMark: string | null | undefined) {
  return /vendid/i.test(controlMark ?? "");
}

export type MiJdSummary = {
  clientes: number;
  nuevas: number;
  enCurso: number;
  activas: number;
  pendientes: number;
  catalogo: number;
  sinFotos: number;
  autos: number;
  autosConRegistros: number;
  /** Clientes con un auto comprado (operacion finalizada). */
  compradores: number;
  /** De esos, cuantos todavia no activaron la app. */
  compradoresSinApp: number;
  /** Ultimas activaciones de la app, para la actividad reciente. */
  activaciones: Array<{ clientId: string; nombre: string; at: string }>;
};

async function countRequests(estado: ClientRequestState) {
  const { count, error } = await client()
    .from("gestion_jd_client_requests")
    .select("id", { count: "exact", head: true })
    .eq("estado", estado);
  if (error) throw new Error(error.message);
  return count ?? 0;
}

/** Numeros para el resumen de Mi JD (y el contador del menu). */
export async function getMiJdSummary(): Promise<MiJdSummary> {
  const db = client();
  const [nuevas, enCurso, clients, units, ops, records] = await Promise.all([
    countRequests("nueva"),
    countRequests("en_curso"),
    db.from("gestion_jd_clients").select("id,nombre").eq("app_source", "gestion_jd"),
    db.from("gestion_jd_lista_precios").select("id,control_mark,photos,photo_url").eq("is_public", true),
    db.from("gestion_jd_operations").select("vehicle_id,client_id").eq("app_source", "gestion_jd").eq("status", "finalizada").not("vehicle_id", "is", null),
    db.from("gestion_jd_service_records").select("vehicle_id").limit(5000),
  ]);
  for (const result of [clients, units, ops, records]) if (result.error) throw new Error(result.error.message);
  const clientIds = (clients.data ?? []).map((row) => String(row.id));
  const accounts = Object.values(await getMiJdStatus(clientIds));
  const shown = (units.data ?? []).filter((row) => !isSoldMark(row.control_mark as string | null));
  const vehicles = new Set((ops.data ?? []).map((row) => String(row.vehicle_id)));
  const withRecords = new Set((records.data ?? []).map((row) => String(row.vehicle_id)));
  const names = new Map((clients.data ?? []).map((row) => [String(row.id), String(row.nombre ?? "")]));
  const activated = new Set(accounts.filter((a) => a.activatedAt).map((a) => a.clientId));
  const buyers = new Set((ops.data ?? []).map((row) => String(row.client_id ?? "")).filter((id) => names.has(id)));
  return {
    clientes: clientIds.length,
    nuevas,
    enCurso,
    activas: accounts.filter((a) => a.activatedAt).length,
    pendientes: accounts.filter((a) => !a.activatedAt && a.codePending).length,
    catalogo: shown.length,
    sinFotos: shown.filter((row) => !((row.photos as string[] | null)?.length || row.photo_url)).length,
    autos: vehicles.size,
    autosConRegistros: [...vehicles].filter((id) => withRecords.has(id)).length,
    compradores: buyers.size,
    compradoresSinApp: [...buyers].filter((id) => !activated.has(id)).length,
    activaciones: accounts
      .filter((a) => a.activatedAt)
      .sort((a, b) => String(b.activatedAt).localeCompare(String(a.activatedAt)))
      .slice(0, 8)
      .map((a) => ({ clientId: a.clientId, nombre: names.get(a.clientId) ?? "Cliente", at: a.activatedAt as string })),
  };
}

export type MiJdFeedEntry =
  | { kind: "request"; at: string; clientId: string; clientName: string; request: ClientRequest }
  | { kind: "record"; at: string; clientId: string; clientName: string; vehicleId: string; tipo: ServiceRecordType; kilometros: number | null }
  | { kind: "favorite"; at: string; clientId: string; clientName: string; unitId: string; unitLabel: string }
  | { kind: "activation"; at: string; clientId: string; clientName: string };

type Named = { id: string; nombre: string } | null;

/** Lo ultimo que hicieron los clientes en la app (sin las activaciones, que vienen en el resumen). */
export async function getMiJdFeed(): Promise<MiJdFeedEntry[]> {
  const db = client();
  const [requests, records, favorites] = await Promise.all([
    db.from("gestion_jd_client_requests").select(REQUEST_SELECT).order("created_at", { ascending: false }).limit(12),
    db.from("gestion_jd_service_records")
      .select("vehicle_id,tipo,kilometros,created_at,client:gestion_jd_clients(id,nombre)")
      .eq("source", "cliente")
      .order("created_at", { ascending: false })
      .limit(8),
    db.from("gestion_jd_favorites")
      .select("price_list_id,created_at,client:gestion_jd_clients(id,nombre),unit:gestion_jd_lista_precios(brand,unit,year_label)")
      .order("created_at", { ascending: false })
      .limit(8),
  ]);
  for (const result of [requests, records, favorites]) if (result.error) throw new Error(result.error.message);
  const out: MiJdFeedEntry[] = [];
  for (const r of (requests.data ?? []) as ClientRequest[]) {
    out.push({ kind: "request", at: r.created_at, clientId: r.client_id, clientName: r.client?.nombre ?? "Cliente", request: r });
  }
  for (const row of (records.data ?? []) as unknown as Array<{ vehicle_id: string; tipo: ServiceRecordType; kilometros: number | null; created_at: string; client: Named }>) {
    if (!row.client) continue;
    out.push({ kind: "record", at: row.created_at, clientId: row.client.id, clientName: row.client.nombre, vehicleId: row.vehicle_id, tipo: row.tipo, kilometros: row.kilometros });
  }
  for (const row of (favorites.data ?? []) as unknown as Array<{ price_list_id: string; created_at: string; client: Named; unit: { brand: string; unit: string; year_label: string | null } | null }>) {
    if (!row.client) continue;
    out.push({
      kind: "favorite",
      at: row.created_at,
      clientId: row.client.id,
      clientName: row.client.nombre,
      unitId: row.price_list_id,
      unitLabel: row.unit ? [row.unit.brand, row.unit.unit, row.unit.year_label].filter(Boolean).join(" ") : "una unidad",
    });
  }
  return out;
}

export type ServiceRecordSummary = Pick<ServiceRecord, "vehicle_id" | "fecha" | "kilometros" | "tipo" | "source" | "created_at">;

/** Todo lo cargado en las libretas (agencia y clientes), lo mas nuevo primero. */
export async function listAllServiceRecords(): Promise<ServiceRecordSummary[]> {
  const { data, error } = await client()
    .from("gestion_jd_service_records")
    .select("vehicle_id,fecha,kilometros,tipo,source,created_at")
    .order("fecha", { ascending: false })
    .order("created_at", { ascending: false })
    .limit(5000);
  if (error) throw new Error(error.message);
  return (data ?? []) as ServiceRecordSummary[];
}

/** Cuantos clientes guardaron cada unidad en favoritos. */
export async function countFavoritesByUnit(): Promise<Record<string, number>> {
  const { data, error } = await client().from("gestion_jd_favorites").select("price_list_id");
  if (error) throw new Error(error.message);
  const out: Record<string, number> = {};
  for (const row of data ?? []) {
    const id = String(row.price_list_id);
    out[id] = (out[id] ?? 0) + 1;
  }
  return out;
}

/** Cuantas consultas por unidad mandaron los clientes desde la app. */
export async function countInquiriesByUnit(): Promise<Record<string, number>> {
  const { data, error } = await client()
    .from("gestion_jd_client_requests")
    .select("price_list_id")
    .eq("tipo", "consulta_unidad")
    .not("price_list_id", "is", null);
  if (error) throw new Error(error.message);
  const out: Record<string, number> = {};
  for (const row of data ?? []) {
    const id = String(row.price_list_id);
    out[id] = (out[id] ?? 0) + 1;
  }
  return out;
}

// Configuracion -------------------------------------------------------------------------------

const CONFIG_TABLE = "gestion_jd_mi_config";
const CONFIG_ID = "mi_jd";

function lines(value: unknown) {
  return Array.isArray(value) ? value.map((v) => String(v ?? "").trim()).filter(Boolean) : [];
}

/** Completa con los valores por defecto lo que falte o venga mal (mismo criterio que la API). */
export function normalizeMiJdConfig(raw: unknown): MiJdConfig {
  const data = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
  const positive = (value: unknown, fallback: number) => {
    const n = Number(value);
    return Number.isFinite(n) && n > 0 ? Math.round(n) : fallback;
  };
  const prices: MiJdCatalogPrice[] = ["contado", "lista", "ambos"];
  const sucursales: MiJdSucursal[] = (Array.isArray(data.sucursales) ? data.sucursales : [])
    .map((s) => (s && typeof s === "object" ? (s as Record<string, unknown>) : {}))
    .map((s) => ({
      nombre: String(s.nombre ?? "").trim(),
      direccion: String(s.direccion ?? "").trim(),
      mapa: String(s.mapa ?? "").trim(),
      horarios: lines(s.horarios),
      telefonos: lines(s.telefonos),
    }))
    .filter((s) => s.nombre || s.direccion);
  return {
    whatsapp: String(data.whatsapp ?? "").replace(/\D/g, ""),
    sucursales,
    service_km: positive(data.service_km, DEFAULT_MI_JD_CONFIG.service_km),
    service_meses: positive(data.service_meses, DEFAULT_MI_JD_CONFIG.service_meses),
    precio_catalogo: prices.includes(data.precio_catalogo as MiJdCatalogPrice)
      ? (data.precio_catalogo as MiJdCatalogPrice)
      : DEFAULT_MI_JD_CONFIG.precio_catalogo,
    apk_url: /^https:\/\//i.test(String(data.apk_url ?? "").trim()) ? String(data.apk_url).trim() : "",
    apk_version: /^\d{1,3}(\.\d{1,3}){0,2}$/.test(String(data.apk_version ?? "").trim()) ? String(data.apk_version).trim() : "",
    respuestas: (Array.isArray(data.respuestas) ? data.respuestas : [])
      .map((r) => (r && typeof r === "object" ? (r as Record<string, unknown>) : {}))
      .map((r) => ({
        titulo: String(r.titulo ?? "").trim(),
        texto: String(r.texto ?? "").trim(),
        tipo: (Object.keys(CLIENT_REQUEST_LABELS).includes(String(r.tipo)) ? r.tipo : "") as MiJdQuickReply["tipo"],
      }))
      .filter((r) => r.titulo && r.texto),
  };
}

const MISSING_CONFIG_TABLE = "Falta aplicar la migración 20261209d_mi_jd_config.sql en Supabase.";

function configError(message: string) {
  return /gestion_jd_mi_config|schema cache|does not exist/i.test(message) ? MISSING_CONFIG_TABLE : message;
}

export async function getMiJdConfig(): Promise<{ config: MiJdConfig; updatedAt: string | null; missingTable: boolean }> {
  const { data, error } = await client().from(CONFIG_TABLE).select("data,updated_at").eq("id", CONFIG_ID).maybeSingle();
  if (error) {
    if (configError(error.message) === MISSING_CONFIG_TABLE) return { config: DEFAULT_MI_JD_CONFIG, updatedAt: null, missingTable: true };
    throw new Error(error.message);
  }
  return { config: normalizeMiJdConfig(data?.data), updatedAt: (data?.updated_at as string) ?? null, missingTable: false };
}

export async function saveMiJdConfig(config: MiJdConfig) {
  const clean = normalizeMiJdConfig(config);
  const { error } = await client().from(CONFIG_TABLE).upsert({ id: CONFIG_ID, data: clean });
  if (error) throw new Error(configError(error.message));
  return clean;
}

// Uso de la app (MI-JD > Uso) ---------------------------------------------------------------

export type MiJdAppError = {
  id: string;
  mensaje: string;
  detalle: string | null;
  pantalla: string | null;
  fatal: boolean;
  plataforma: string | null;
  sistema: string | null;
  modelo: string | null;
  version_app: string | null;
  client_id: string | null;
  veces: number;
  resuelta: boolean;
  created_at: string;
  last_at: string;
};

export type MiJdRanked = { key: string; label: string; count: number; to?: string };

export type MiJdUsage = {
  missingTables: boolean;
  days: number;
  activeClients: number;
  activeClients7: number;
  opens: number;
  unitViews: number;
  whatsapp: number;
  shares: number;
  byDay: { date: string; clients: number }[];
  platforms: { ios: number; android: number; other: number };
  topUnits: MiJdRanked[];
  topSearches: MiJdRanked[];
  topScreens: MiJdRanked[];
  topClients: MiJdRanked[];
  savedSearches: MiJdRanked[];
  savedSearchesTotal: number;
  errors: MiJdAppError[];
};

const SCREEN_LABELS: Record<string, string> = {
  "/": "Inicio",
  "/auto": "Mi auto",
  "/catalogo": "Catálogo",
  "/consultas": "Consultas",
  "/mas": "Cuenta",
  "/unidad": "Ficha de una unidad",
  "/favoritos": "Favoritos",
  "/busquedas": "Búsquedas guardadas",
  "/registro": "Cargar en la libreta",
  "/nueva-consulta": "Nueva consulta",
  "/consignar": "Consignación",
  "/recordatorios": "Recordatorios",
  "/sucursales": "Sucursales",
  "/reportar": "Reportar un problema",
};

function isMissingTableError(error: { code?: string; message?: string } | null) {
  return Boolean(error && (["42P01", "PGRST205", "PGRST200"].includes(error.code ?? "") || /does not exist|Could not find/i.test(error.message ?? "")));
}

function ranked(counts: Map<string, number>, limit: number, label: (key: string) => string = (k) => k, to?: (key: string) => string): MiJdRanked[] {
  return [...counts.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, limit)
    .map(([key, count]) => ({ key, count, label: label(key), to: to?.(key) }));
}

function bump(map: Map<string, number>, key: string | null | undefined) {
  if (!key) return;
  map.set(key, (map.get(key) ?? 0) + 1);
}

function localDay(iso: string) {
  const d = new Date(iso);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

/** Qué usan los clientes en la app en los últimos días (eventos que manda la app, migración 20261210c). */
export async function getMiJdUsage(days = 30): Promise<MiJdUsage> {
  const since = new Date(Date.now() - days * 86400000).toISOString();
  // "aviso" son los recordatorios que manda la rutina diaria, no algo que hizo el cliente.
  const [events, errors, searches] = await Promise.all([
    client().from("gestion_jd_app_events").select("client_id,evento,ref,plataforma,created_at").neq("evento", "aviso").gte("created_at", since).order("created_at", { ascending: false }).limit(20000),
    client().from("gestion_jd_app_errors").select("*").order("last_at", { ascending: false }).limit(50),
    client().from("gestion_jd_saved_searches").select("texto,marca"),
  ]);
  const empty: MiJdUsage = {
    missingTables: true, days, activeClients: 0, activeClients7: 0, opens: 0, unitViews: 0, whatsapp: 0, shares: 0, byDay: [],
    platforms: { ios: 0, android: 0, other: 0 }, topUnits: [], topSearches: [], topScreens: [], topClients: [], savedSearches: [], savedSearchesTotal: 0, errors: [],
  };
  if (isMissingTableError(events.error)) return empty;
  if (events.error) throw new Error(events.error.message);

  const rows = (events.data ?? []) as { client_id: string | null; evento: string; ref: string | null; plataforma: string | null; created_at: string }[];
  const week = Date.now() - 7 * 86400000;
  const clients = new Set<string>();
  const clients7 = new Set<string>();
  const perDay = new Map<string, Set<string>>();
  const platformOf = new Map<string, string>();
  const units = new Map<string, number>();
  const searchCounts = new Map<string, number>();
  const screens = new Map<string, number>();
  const perClient = new Map<string, number>();
  let opens = 0;
  let unitViews = 0;
  let whatsapp = 0;
  let shares = 0;

  for (const row of rows) {
    if (row.client_id) {
      clients.add(row.client_id);
      if (Date.parse(row.created_at) >= week) clients7.add(row.client_id);
      const day = localDay(row.created_at);
      if (!perDay.has(day)) perDay.set(day, new Set());
      perDay.get(day)!.add(row.client_id);
      if (row.plataforma && !platformOf.has(row.client_id)) platformOf.set(row.client_id, row.plataforma);
      bump(perClient, row.client_id);
    }
    if (row.evento === "abrir") opens += 1;
    else if (row.evento === "unidad") {
      unitViews += 1;
      bump(units, row.ref);
    } else if (row.evento === "busqueda") bump(searchCounts, row.ref?.trim().toLowerCase());
    else if (row.evento === "pantalla") bump(screens, row.ref);
    else if (row.evento === "whatsapp") whatsapp += 1;
    else if (row.evento === "compartir") shares += 1;
  }

  const byDay: { date: string; clients: number }[] = [];
  for (let i = 13; i >= 0; i -= 1) {
    const date = localDay(new Date(Date.now() - i * 86400000).toISOString());
    byDay.push({ date, clients: perDay.get(date)?.size ?? 0 });
  }

  const platforms = { ios: 0, android: 0, other: 0 };
  for (const p of platformOf.values()) {
    if (p === "ios") platforms.ios += 1;
    else if (p === "android") platforms.android += 1;
    else platforms.other += 1;
  }

  // Nombres de las unidades y de los clientes más activos.
  const topUnitIds = ranked(units, 8).map((u) => u.key);
  const topClientIds = ranked(perClient, 8).map((c) => c.key);
  const [unitRows, clientRows] = await Promise.all([
    topUnitIds.length ? client().from("gestion_jd_lista_precios").select("id,brand,unit,year_label").in("id", topUnitIds) : Promise.resolve({ data: [], error: null }),
    topClientIds.length ? client().from("gestion_jd_clients").select("id,nombre").in("id", topClientIds) : Promise.resolve({ data: [], error: null }),
  ]);
  const unitName = new Map(((unitRows.data ?? []) as { id: string; brand: string; unit: string; year_label: string | null }[]).map((u) => [u.id, [u.brand, u.unit, u.year_label].filter(Boolean).join(" ")]));
  const clientName = new Map(((clientRows.data ?? []) as { id: string; nombre: string }[]).map((c) => [c.id, c.nombre]));

  const savedCounts = new Map<string, number>();
  for (const s of (searches.data ?? []) as { texto: string; marca: string }[]) {
    bump(savedCounts, [s.marca, s.texto].filter(Boolean).join(" ").toLowerCase());
  }

  return {
    missingTables: false,
    days,
    activeClients: clients.size,
    activeClients7: clients7.size,
    opens,
    unitViews,
    whatsapp,
    shares,
    byDay,
    platforms,
    topUnits: ranked(units, 8, (id) => unitName.get(id) ?? "Unidad que ya no está", (id) => `/lista-precios?unidad=${id}`),
    topSearches: ranked(searchCounts, 10),
    topScreens: ranked(screens, 8, (path) => SCREEN_LABELS[path] ?? path),
    topClients: ranked(perClient, 8, (id) => clientName.get(id) ?? "Cliente", (id) => `/ventas/clientes/${id}`),
    savedSearches: ranked(savedCounts, 10),
    savedSearchesTotal: (searches.data ?? []).length,
    errors: isMissingTableError(errors.error) ? [] : ((errors.data ?? []) as MiJdAppError[]),
  };
}

export async function setMiJdErrorResolved(id: string, resolved: boolean) {
  const { error } = await client().from("gestion_jd_app_errors").update({ resuelta: resolved }).eq("id", id);
  if (error) throw new Error(error.message);
}
