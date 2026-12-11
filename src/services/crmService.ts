import { leadStatusForStage, isOpenStage } from "@/lib/pipeline";
import { parseLeadStatus } from "@/lib/leadStatus";
import { readStorage, writeStorage } from "@/lib/storage";
import { generateId, localIsoDate } from "@/lib/utils";
import { isSupabaseConfigured, supabase } from "@/services/supabaseClient";
import type { CrmTask, Opportunity, OpportunityStage } from "@/types/crm";

const APP_SOURCE = "gestion_jd";
const OPPORTUNITIES_TABLE = "gestion_jd_opportunities";
const TASKS_TABLE = "gestion_jd_tasks";
const OPPORTUNITIES_KEY = "gestion-jd-oportunidades";
const TASKS_KEY = "gestion-jd-tareas";

type Row = Record<string, unknown>;

const str = (value: unknown) => (typeof value === "string" ? value : "");
const strOrNull = (value: unknown) => (typeof value === "string" && value ? value : null);

function mapOpportunity(row: Row): Opportunity {
  return {
    id: String(row.id),
    leadKey: strOrNull(row.lead_key),
    clientId: strOrNull(row.client_id),
    vehicleId: strOrNull(row.vehicle_id),
    name: str(row.name),
    phone: str(row.phone),
    interest: str(row.interest),
    source: str(row.source),
    stage: (str(row.stage) || "nuevo") as OpportunityStage,
    value: row.value === null || row.value === undefined ? null : Number(row.value),
    lostReason: strOrNull(row.lost_reason),
    notes: str(row.notes),
    stageChangedAt: str(row.stage_changed_at) || str(row.created_at),
    closedAt: strOrNull(row.closed_at),
    createdAt: str(row.created_at),
    updatedAt: str(row.updated_at),
  };
}

function opportunityRow(item: Opportunity) {
  return {
    id: item.id,
    app_source: APP_SOURCE,
    lead_key: item.leadKey || null,
    client_id: item.clientId || null,
    vehicle_id: item.vehicleId || null,
    name: item.name,
    phone: item.phone,
    interest: item.interest,
    source: item.source,
    stage: item.stage,
    value: item.value ?? null,
    lost_reason: item.lostReason || null,
    notes: item.notes || null,
    stage_changed_at: item.stageChangedAt,
    closed_at: item.closedAt || null,
    created_at: item.createdAt,
  };
}

function mapTask(row: Row): CrmTask {
  return {
    id: String(row.id),
    title: str(row.title),
    kind: (str(row.kind) || "otro") as CrmTask["kind"],
    dueDate: strOrNull(row.due_date),
    doneAt: strOrNull(row.done_at),
    opportunityId: strOrNull(row.opportunity_id),
    clientId: strOrNull(row.client_id),
    vehicleId: strOrNull(row.vehicle_id),
    notes: str(row.notes),
    createdAt: str(row.created_at),
    updatedAt: str(row.updated_at),
  };
}

function taskRow(task: CrmTask) {
  return {
    id: task.id,
    app_source: APP_SOURCE,
    title: task.title,
    kind: task.kind,
    due_date: task.dueDate || null,
    done_at: task.doneAt || null,
    opportunity_id: task.opportunityId || null,
    client_id: task.clientId || null,
    vehicle_id: task.vehicleId || null,
    notes: task.notes || null,
    created_at: task.createdAt,
  };
}

/**
 * Tabla con copia local: si la base no responde (o falta la migracion) se trabaja en el
 * navegador y lo pendiente se sube la proxima vez que la base conteste.
 */
function repository<T extends { id: string; updatedAt: string }>(config: {
  table: string;
  storageKey: string;
  fromRow: (row: Row) => T;
  toRow: (item: T) => Row;
}) {
  const readLocal = () => {
    const stored = readStorage<T[]>(config.storageKey, []);
    return Array.isArray(stored) ? stored : [];
  };
  const writeLocal = (items: T[]) => writeStorage(config.storageKey, items);
  const upsertLocal = (item: T) => writeLocal([item, ...readLocal().filter((other) => other.id !== item.id)]);

  async function saveRemote(item: T) {
    if (!isSupabaseConfigured || !supabase) return null;
    try {
      const { data, error } = await supabase.from(config.table).upsert(config.toRow(item)).select("*").single();
      return error || !data ? null : config.fromRow(data as Row);
    } catch {
      return null;
    }
  }

  return {
    async list(): Promise<{ items: T[]; remote: boolean }> {
      if (isSupabaseConfigured && supabase) {
        try {
          const { data, error } = await supabase
            .from(config.table)
            .select("*")
            .eq("app_source", APP_SOURCE)
            .order("updated_at", { ascending: false });
          if (!error && data) {
            const remote = (data as Row[]).map(config.fromRow);
            const ids = new Set(remote.map((item) => item.id));
            const uploaded: T[] = [];
            for (const item of readLocal().filter((local) => !ids.has(local.id))) {
              const saved = await saveRemote(item);
              if (saved) uploaded.push(saved);
            }
            const all = [...uploaded, ...remote];
            writeLocal(all);
            return { items: all, remote: true };
          }
        } catch {
          // copia local
        }
      }
      return { items: readLocal(), remote: false };
    },
    async save(item: T) {
      const next = { ...item, updatedAt: new Date().toISOString() };
      upsertLocal(next);
      const saved = await saveRemote(next);
      if (saved) upsertLocal(saved);
      return { item: saved ?? next, persisted: Boolean(saved) };
    },
    async remove(id: string) {
      writeLocal(readLocal().filter((item) => item.id !== id));
      if (!isSupabaseConfigured || !supabase) return;
      try {
        await supabase.from(config.table).delete().eq("id", id).eq("app_source", APP_SOURCE);
      } catch {
        // ya se saco de la copia local
      }
    },
  };
}

const opportunitiesRepo = repository<Opportunity>({
  table: OPPORTUNITIES_TABLE,
  storageKey: OPPORTUNITIES_KEY,
  fromRow: mapOpportunity,
  toRow: opportunityRow,
});

const tasksRepo = repository<CrmTask>({
  table: TASKS_TABLE,
  storageKey: TASKS_KEY,
  fromRow: mapTask,
  toRow: taskRow,
});

export const listOpportunities = () => opportunitiesRepo.list();
export const listCrmTasks = () => tasksRepo.list();

export function newOpportunity(input: Partial<Opportunity>): Opportunity {
  const now = new Date().toISOString();
  return {
    id: generateId(),
    leadKey: null,
    clientId: null,
    vehicleId: null,
    name: "",
    phone: "",
    interest: "",
    source: "local",
    stage: "nuevo",
    value: null,
    lostReason: null,
    notes: "",
    stageChangedAt: now,
    closedAt: null,
    createdAt: now,
    updatedAt: now,
    ...input,
    virtual: false,
  };
}

/** Guarda la oportunidad; una armada desde un lead pasa a tener id propio. */
export async function saveOpportunity(item: Opportunity) {
  const base = item.virtual ? { ...item, id: generateId(), virtual: false } : item;
  const clean: Opportunity = { ...base };
  delete clean.virtual;
  return opportunitiesRepo.save(clean);
}

/** Cambia la etapa y deja el lead de meli_leads con el estado equivalente. */
export async function moveOpportunity(item: Opportunity, stage: OpportunityStage, extra: Partial<Opportunity> = {}) {
  const now = new Date().toISOString();
  const result = await saveOpportunity({
    ...item,
    ...extra,
    stage,
    stageChangedAt: stage === item.stage ? item.stageChangedAt : now,
    closedAt: isOpenStage(stage) ? null : item.closedAt || now,
  });
  if (item.leadKey) await syncLeadStatus(item.leadKey, stage);
  return result;
}

async function syncLeadStatus(leadKey: string, stage: OpportunityStage) {
  if (!isSupabaseConfigured || !supabase) return;
  try {
    const { data } = await supabase.from("meli_leads").select("status, raw_json").eq("lead_key", leadKey).maybeSingle();
    if (!data) return;
    const row = data as { status?: string; raw_json?: Record<string, unknown> | null };
    const status = leadStatusForStage(stage, parseLeadStatus(row.status));
    if (!status) return;
    const raw = row.raw_json && typeof row.raw_json === "object" ? row.raw_json : {};
    await supabase
      .from("meli_leads")
      .update({
        status,
        raw_json: stage === "nuevo" || raw.fecha_contacto ? raw : { ...raw, fecha_contacto: localIsoDate() },
      })
      .eq("lead_key", leadKey);
  } catch {
    // El tablero ya quedo guardado; el estado del lead se puede corregir desde Leads.
  }
}

export function newTask(input: Partial<CrmTask> & { title: string }): CrmTask {
  const now = new Date().toISOString();
  return {
    id: generateId(),
    kind: "otro",
    dueDate: localIsoDate(),
    doneAt: null,
    opportunityId: null,
    clientId: null,
    vehicleId: null,
    notes: "",
    createdAt: now,
    updatedAt: now,
    ...input,
  };
}

export const saveCrmTask = (task: CrmTask) => tasksRepo.save(task);
export const deleteCrmTask = (id: string) => tasksRepo.remove(id);

export async function completeCrmTask(task: CrmTask, done = true) {
  return tasksRepo.save({ ...task, doneAt: done ? new Date().toISOString() : null });
}

export async function completeCrmTaskById(id: string) {
  const { items } = await tasksRepo.list();
  const task = items.find((item) => item.id === id);
  if (!task) return false;
  return (await completeCrmTask(task)).persisted;
}
