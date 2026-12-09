import { supabase } from "@/services/supabaseClient";
import { createPriceListItem, updatePriceListPhotos } from "@/services/priceListService";
import { emptyPriceListItem, type PriceCurrency } from "@/types/priceList";
import {
  DEFAULT_MI_JD_CONFIG,
  type ClientRequest,
  type ClientRequestState,
  type MiJdCatalogPrice,
  type MiJdConfig,
  type MiJdSucursal,
  type ServiceRecord,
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

export async function listClientRequests(): Promise<ClientRequest[]> {
  const { data, error } = await client()
    .from("gestion_jd_client_requests")
    .select("*, client:gestion_jd_clients(id,nombre,dni,celular,telefono), vehicle:gestion_jd_vehicles(id,brand,model,license_plate,year), unit:gestion_jd_lista_precios(id,brand,unit,year_label,cash_price,list_price,currency)")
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
  if (request.price_list_id) throw new Error("Esta consignación ya está publicada.");
  if (!input.brand.trim() || !input.unit.trim()) throw new Error("Completá marca y modelo.");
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
    isPublic: true,
    sortOrder: 9999,
  });
  if (!created.persisted) throw new Error("No se pudo crear la unidad en la base. Probá de nuevo.");
  const photos = (request.fotos ?? []).map(requestPhotoUrl).filter(Boolean);
  if (photos.length) await updatePriceListPhotos(created.item.id, photos);
  await updateClientRequest(request.id, {
    estado: "resuelta",
    price_list_id: created.item.id,
    respuesta: input.respuesta.trim() || "¡Listo! Tu auto ya está publicado en el catálogo de Mi JD.",
  });
  return created;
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
    db.from("gestion_jd_clients").select("id").eq("app_source", "gestion_jd"),
    db.from("gestion_jd_lista_precios").select("id,control_mark,photos,photo_url").eq("is_public", true),
    db.from("gestion_jd_operations").select("vehicle_id").eq("app_source", "gestion_jd").eq("status", "finalizada").not("vehicle_id", "is", null),
    db.from("gestion_jd_service_records").select("vehicle_id").limit(5000),
  ]);
  for (const result of [clients, units, ops, records]) if (result.error) throw new Error(result.error.message);
  const clientIds = (clients.data ?? []).map((row) => String(row.id));
  const accounts = Object.values(await getMiJdStatus(clientIds));
  const shown = (units.data ?? []).filter((row) => !isSoldMark(row.control_mark as string | null));
  const vehicles = new Set((ops.data ?? []).map((row) => String(row.vehicle_id)));
  const withRecords = new Set((records.data ?? []).map((row) => String(row.vehicle_id)));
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
  };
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
