import { isArchivedLeadStatus, LEAD_STATUS_LABELS, type LeadStatus } from "@/lib/leadStatus";
import type { CrmTask, Opportunity, OpportunityStage, TaskKind } from "@/types/crm";

export const STAGE_LABELS: Record<OpportunityStage, string> = {
  nuevo: "Nuevo",
  contactado: "Contactado",
  interesado: "Interesado",
  test_drive: "Test drive",
  negociacion: "Negociación",
  reserva: "Reserva",
  ganado: "Vendido",
  perdido: "Perdido",
};

export const STAGE_TONES: Record<OpportunityStage, string> = {
  nuevo: "border-slate-200 bg-slate-100 text-slate-600",
  contactado: "border-sky-200 bg-sky-50 text-sky-700",
  interesado: "border-emerald-200 bg-emerald-50 text-emerald-700",
  test_drive: "border-violet-200 bg-violet-50 text-violet-700",
  negociacion: "border-amber-200 bg-amber-50 text-amber-700",
  reserva: "border-fuchsia-200 bg-fuchsia-50 text-fuchsia-700",
  ganado: "border-blue-200 bg-blue-50 text-blue-700",
  perdido: "border-red-200 bg-red-50 text-red-600",
};

export const OPEN_STAGES: OpportunityStage[] = ["nuevo", "contactado", "interesado", "test_drive", "negociacion", "reserva"];

export const LOST_REASONS = [
  "Compró en otro lado",
  "Precio",
  "No le dieron el crédito",
  "No contesta más",
  "Buscaba otro auto",
  "Desistió de comprar",
  "Otro",
];

export const TASK_KIND_LABELS: Record<TaskKind, string> = {
  llamar: "Llamar",
  whatsapp: "WhatsApp",
  visita: "Visita",
  test_drive: "Test drive",
  otro: "Otro",
};

export function isOpenStage(stage: OpportunityStage) {
  return OPEN_STAGES.includes(stage);
}

/** Etapa que corresponde a un lead que todavía no se movió en el tablero. */
export function stageFromLeadStatus(status: LeadStatus): OpportunityStage {
  if (status === "sin_contactar") return "nuevo";
  if (status === "interesado") return "interesado";
  if (status === "cerrado") return "ganado";
  if (status === "no_interesado") return "perdido";
  return "contactado"; // contactado, recontactar, no_contesta
}

/**
 * Estado del lead (con emoji, como lo guarda meli_leads) al mover la oportunidad. null = no
 * se toca: por ejemplo "contactado" no pisa un "No contesta" o "Recontactar" que ya tenía.
 */
export function leadStatusForStage(stage: OpportunityStage, current: LeadStatus): string | null {
  if (stage === "nuevo") return current === "sin_contactar" ? null : LEAD_STATUS_LABELS.sin_contactar;
  if (stage === "contactado") {
    return ["contactado", "recontactar", "no_contesta"].includes(current) ? null : LEAD_STATUS_LABELS.contactado;
  }
  if (stage === "ganado") return current === "cerrado" ? null : LEAD_STATUS_LABELS.cerrado;
  if (stage === "perdido") return current === "no_interesado" ? null : LEAD_STATUS_LABELS.no_interesado;
  return current === "interesado" ? null : LEAD_STATUS_LABELS.interesado;
}

export type PipelineLead = {
  id: string;
  source: string;
  nombre: string;
  auto: string;
  telefono: string;
  status: LeadStatus;
  notas: string;
  fechaLead: string;
  isRequest: boolean;
};

/**
 * Junta las oportunidades guardadas con los leads activos que todavía no tienen una: esos
 * aparecen en la etapa que sale de su estado, sin guardar nada hasta que alguien los toca.
 */
export function mergePipeline(opportunities: Opportunity[], leads: PipelineLead[]): Opportunity[] {
  const byLead = new Set(opportunities.map((item) => item.leadKey).filter(Boolean));
  const virtual = leads
    .filter((lead) => !lead.isRequest && !isArchivedLeadStatus(lead.status) && !byLead.has(lead.id))
    .map<Opportunity>((lead) => {
      const date = lead.fechaLead || new Date(0).toISOString();
      return {
        id: `lead:${lead.id}`,
        leadKey: lead.id,
        clientId: null,
        vehicleId: null,
        name: lead.nombre,
        phone: lead.telefono,
        interest: lead.auto,
        source: lead.source,
        stage: stageFromLeadStatus(lead.status),
        value: null,
        lostReason: null,
        notes: lead.notas,
        stageChangedAt: date,
        closedAt: null,
        createdAt: date,
        updatedAt: date,
        virtual: true,
      };
    });
  return [...opportunities, ...virtual];
}

export function localToday(now = new Date()) {
  const pad = (value: number) => String(value).padStart(2, "0");
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
}

export type TaskBucket = "vencida" | "hoy" | "proxima" | "sin_fecha" | "hecha";

export function taskBucket(task: Pick<CrmTask, "dueDate" | "doneAt">, today = localToday()): TaskBucket {
  if (task.doneAt) return "hecha";
  if (!task.dueDate) return "sin_fecha";
  if (task.dueDate < today) return "vencida";
  if (task.dueDate === today) return "hoy";
  return "proxima";
}

/** La próxima tarea pendiente de una oportunidad (la de fecha más cercana). */
export function nextTaskFor(opportunityId: string, tasks: CrmTask[]) {
  return (
    tasks
      .filter((task) => task.opportunityId === opportunityId && !task.doneAt)
      .sort((a, b) => (a.dueDate || "9999").localeCompare(b.dueDate || "9999"))[0] ?? null
  );
}

export function addDays(isoDate: string, days: number) {
  const [year, month, day] = isoDate.split("-").map(Number);
  return localToday(new Date(year, month - 1, day + days));
}

/** Días que lleva la oportunidad en su etapa actual. */
export function daysInStage(opportunity: Pick<Opportunity, "stageChangedAt">, now = new Date()) {
  const time = new Date(opportunity.stageChangedAt).getTime();
  if (Number.isNaN(time)) return 0;
  return Math.max(0, Math.floor((now.getTime() - time) / 86_400_000));
}
