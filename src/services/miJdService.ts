import { supabase } from "@/services/supabaseClient";
import { createPriceListItem, updatePriceListPhotos } from "@/services/priceListService";
import { emptyPriceListItem, type PriceCurrency } from "@/types/priceList";
import type { ClientRequest, ClientRequestState, ServiceRecord } from "@/types/miJd";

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

export async function getMiJdStatus(clientIds: string[]): Promise<Record<string, MiJdAccountStatus>> {
  if (!clientIds.length) return {};
  const { data, error } = await client().rpc("mi_jd_account_status", { p_client_ids: clientIds });
  if (error) throw new Error(error.message);
  const out: Record<string, MiJdAccountStatus> = {};
  for (const row of (data ?? []) as Array<Record<string, unknown>>) {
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

// Autos de clientes (los que ve cada cliente en su libreta) -------------------------------------

export type MiJdDeliveredVehicle = {
  vehicleId: string;
  clientId: string;
  clientName: string;
  label: string;
  plate: string;
  deliveredAt: string | null;
  records: number;
};

function chunks<T>(list: T[], size = 150) {
  const out: T[][] = [];
  for (let i = 0; i < list.length; i += size) out.push(list.slice(i, i + size));
  return out;
}

/** Igual que la app: un auto es del cliente si tiene una operación finalizada con él. */
export async function listDeliveredVehicles(): Promise<MiJdDeliveredVehicle[]> {
  const db = client();
  const { data: ops, error } = await db
    .from("gestion_jd_operations")
    .select("client_id,vehicle_id,fecha")
    .eq("status", "finalizada")
    .not("vehicle_id", "is", null)
    .not("client_id", "is", null);
  if (error) throw new Error(error.message);
  const rows = (ops ?? []) as Array<{ client_id: string; vehicle_id: string; fecha: string | null }>;
  const vehicleIds = [...new Set(rows.map((r) => r.vehicle_id))];
  const clientIds = [...new Set(rows.map((r) => r.client_id))];

  const vehicles = new Map<string, { brand: string; model: string; license_plate: string; year: number | null }>();
  const clients = new Map<string, string>();
  const counts = new Map<string, number>();
  for (const ids of chunks(vehicleIds)) {
    const [v, r] = await Promise.all([
      db.from("gestion_jd_vehicles").select("id,brand,model,license_plate,year").in("id", ids),
      db.from("gestion_jd_service_records").select("vehicle_id").in("vehicle_id", ids),
    ]);
    if (v.error) throw new Error(v.error.message);
    for (const row of v.data ?? []) vehicles.set(row.id, row);
    for (const row of (r.data ?? []) as Array<{ vehicle_id: string }>) counts.set(row.vehicle_id, (counts.get(row.vehicle_id) ?? 0) + 1);
  }
  for (const ids of chunks(clientIds)) {
    const { data, error: e } = await db.from("gestion_jd_clients").select("id,nombre").in("id", ids);
    if (e) throw new Error(e.message);
    for (const row of data ?? []) clients.set(row.id, row.nombre);
  }

  const seen = new Set<string>();
  return rows
    .filter((r) => {
      const key = `${r.client_id}:${r.vehicle_id}`;
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    })
    .map((r) => {
      const v = vehicles.get(r.vehicle_id);
      return {
        vehicleId: r.vehicle_id,
        clientId: r.client_id,
        clientName: clients.get(r.client_id) ?? "",
        label: (v ? [v.brand, v.model, v.year].filter(Boolean).join(" ") : "") || "Auto sin datos",
        plate: v?.license_plate ?? "",
        deliveredAt: r.fecha,
        records: counts.get(r.vehicle_id) ?? 0,
      };
    })
    .sort((a, b) => (b.deliveredAt ?? "").localeCompare(a.deliveredAt ?? ""));
}

/** Estado de Mi JD de muchos clientes, en tandas para no armar URLs gigantes. */
export async function getMiJdStatusMany(clientIds: string[]) {
  const out: Record<string, MiJdAccountStatus> = {};
  for (const ids of chunks(clientIds, 200)) Object.assign(out, await getMiJdStatus(ids));
  return out;
}
