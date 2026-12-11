import { DEFAULT_SALE_STEPS, normalizeTemplate, stepsFromTemplate } from "@/lib/saleProcess";
import { readStorage, writeStorage } from "@/lib/storage";
import { generateId } from "@/lib/utils";
import { isSupabaseConfigured, supabase } from "@/services/supabaseClient";
import type { SaleProcess, SaleProcessStatus, SaleStepState, SaleStepTemplate } from "@/types/saleProcess";

const TABLE = "gestion_jd_sale_processes";
const CONFIG_TABLE = "gestion_jd_crm_config";
const TEMPLATE_ID = "venta_guiada";
const APP_SOURCE = "gestion_jd";
const STORAGE_KEY = "gestion-jd-ventas-guiadas";
const TEMPLATE_STORAGE_KEY = "gestion-jd-venta-guiada-pasos";

type DbSaleProcess = {
  id: string;
  vehicle_id: string;
  client_id?: string | null;
  operation_id?: string | null;
  status: SaleProcessStatus;
  steps: SaleStepState[] | null;
  notes?: string | null;
  started_at: string;
  completed_at?: string | null;
  created_at: string;
  updated_at: string;
};

function mapDb(row: DbSaleProcess): SaleProcess {
  return {
    id: row.id,
    vehicleId: row.vehicle_id,
    clientId: row.client_id ?? null,
    operationId: row.operation_id ?? null,
    status: row.status,
    steps: Array.isArray(row.steps) ? row.steps : [],
    notes: row.notes ?? "",
    startedAt: row.started_at,
    completedAt: row.completed_at ?? null,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function toDb(process: SaleProcess) {
  return {
    id: process.id,
    app_source: APP_SOURCE,
    vehicle_id: process.vehicleId,
    client_id: process.clientId || null,
    operation_id: process.operationId || null,
    status: process.status,
    steps: process.steps,
    notes: process.notes || null,
    started_at: process.startedAt,
    completed_at: process.completedAt || null,
  };
}

function readLocal() {
  const stored = readStorage<SaleProcess[]>(STORAGE_KEY, []);
  return Array.isArray(stored) ? stored : [];
}

function writeLocal(items: SaleProcess[]) {
  writeStorage(STORAGE_KEY, items);
}

function upsertLocal(process: SaleProcess) {
  writeLocal([process, ...readLocal().filter((item) => item.id !== process.id)]);
}

/** null = la base no responde o falta la tabla (se trabaja con la copia local). */
async function fetchRemote(): Promise<SaleProcess[] | null> {
  if (!isSupabaseConfigured || !supabase) return null;
  try {
    const { data, error } = await supabase
      .from(TABLE)
      .select("*")
      .eq("app_source", APP_SOURCE)
      .order("updated_at", { ascending: false });
    if (error || !data) return null;
    return (data as DbSaleProcess[]).map(mapDb);
  } catch {
    return null;
  }
}

async function saveRemote(process: SaleProcess) {
  if (!isSupabaseConfigured || !supabase) return null;
  try {
    const { data, error } = await supabase.from(TABLE).upsert(toDb(process)).select("*").single();
    if (error || !data) return null;
    return mapDb(data as DbSaleProcess);
  } catch {
    return null;
  }
}

export async function listSaleProcesses() {
  const remote = await fetchRemote();
  if (remote === null) return readLocal().sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));

  // Lo que se creo sin conexion se sube la primera vez que la base responde.
  const remoteIds = new Set(remote.map((item) => item.id));
  const uploaded: SaleProcess[] = [];
  for (const item of readLocal().filter((local) => !remoteIds.has(local.id))) {
    const saved = await saveRemote(item);
    if (saved) uploaded.push(saved);
  }
  const all = [...uploaded, ...remote].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  writeLocal(all);
  return all;
}

/** El proceso abierto del auto o, si no hay, el último que tuvo. */
export async function getSaleProcessForVehicle(vehicleId: string) {
  const forVehicle = (await listSaleProcesses()).filter((item) => item.vehicleId === vehicleId);
  return forVehicle.find((item) => item.status === "en_curso") ?? forVehicle[0] ?? null;
}

export async function saveSaleProcess(process: SaleProcess) {
  const next = { ...process, updatedAt: new Date().toISOString() };
  upsertLocal(next);
  const saved = await saveRemote(next);
  if (saved) upsertLocal(saved);
  return { process: saved ?? next, persisted: Boolean(saved) };
}

export async function startSaleProcess(input: { vehicleId: string; clientId?: string | null; operationId?: string | null }) {
  const existing = (await listSaleProcesses()).find(
    (item) => item.vehicleId === input.vehicleId && item.status === "en_curso",
  );
  if (existing) {
    // Si ya habia uno (por ejemplo, desde la reserva), se le suma el cliente y la operacion.
    if ((!existing.clientId && input.clientId) || (!existing.operationId && input.operationId)) {
      return (
        await saveSaleProcess({
          ...existing,
          clientId: existing.clientId || input.clientId || null,
          operationId: existing.operationId || input.operationId || null,
        })
      ).process;
    }
    return existing;
  }

  const template = await getSaleTemplate();
  const now = new Date().toISOString();
  const process: SaleProcess = {
    id: generateId(),
    vehicleId: input.vehicleId,
    clientId: input.clientId ?? null,
    operationId: input.operationId ?? null,
    status: "en_curso",
    steps: stepsFromTemplate(template),
    notes: "",
    startedAt: now,
    completedAt: null,
    createdAt: now,
    updatedAt: now,
  };
  return (await saveSaleProcess(process)).process;
}

/** Igual que startSaleProcess pero nunca corta el flujo que la llama (venta, reserva). */
export async function ensureSaleProcess(input: { vehicleId: string; clientId?: string | null; operationId?: string | null }) {
  try {
    return await startSaleProcess(input);
  } catch {
    return null;
  }
}

export async function getSaleTemplate(): Promise<SaleStepTemplate[]> {
  const local = readStorage<SaleStepTemplate[] | null>(TEMPLATE_STORAGE_KEY, null);
  if (isSupabaseConfigured && supabase) {
    try {
      const { data, error } = await supabase.from(CONFIG_TABLE).select("data").eq("id", TEMPLATE_ID).maybeSingle();
      if (!error) {
        const steps = (data?.data as { steps?: unknown } | undefined)?.steps;
        const template = steps ? normalizeTemplate(steps) : DEFAULT_SALE_STEPS;
        writeStorage(TEMPLATE_STORAGE_KEY, template);
        return template;
      }
    } catch {
      // sin base: copia local
    }
  }
  return local ? normalizeTemplate(local) : DEFAULT_SALE_STEPS;
}

export async function saveSaleTemplate(steps: SaleStepTemplate[]) {
  const template = normalizeTemplate(steps);
  writeStorage(TEMPLATE_STORAGE_KEY, template);
  if (!isSupabaseConfigured || !supabase) return { template, persisted: false };
  try {
    const { error } = await supabase.from(CONFIG_TABLE).upsert({ id: TEMPLATE_ID, data: { steps: template } });
    return { template, persisted: !error };
  } catch {
    return { template, persisted: false };
  }
}
