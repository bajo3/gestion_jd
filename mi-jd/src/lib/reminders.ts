import { KM_UPDATE_DAYS, REMINDER_WINDOW, SERVICE_RULE } from "./rules.ts";
import type { Vehicle } from "./types.ts";
import { km, miles } from "./format.ts";

export type Reminder = {
  id: string;
  vehicleId: string;
  title: string;
  detail: string;
  level: "vencido" | "pronto" | "info";
  action?: "km" | "service";
  dueDate?: string;
};

const DAY = 86400000;

function addMonths(iso: string, months: number) {
  const d = new Date(`${iso.slice(0, 10)}T12:00:00`);
  d.setMonth(d.getMonth() + months);
  return d.toISOString().slice(0, 10);
}

export function daysUntil(iso: string) {
  return Math.round((new Date(`${iso.slice(0, 10)}T12:00:00`).getTime() - Date.now()) / DAY);
}

/** Km actuales: el mayor entre la ficha y la libreta. */
export function currentKm(vehicle: Vehicle) {
  return Math.max(vehicle.kilometers ?? 0, ...vehicle.records.map((r) => r.kilometros ?? 0)) || null;
}

/** Mismo calculo que usa /api/daily (crm) para el seguimiento service_due. */
export function nextService(vehicle: Vehicle) {
  const last = vehicle.records.find((r) => r.tipo === "service");
  const baseDate = last?.fecha || vehicle.delivered_at;
  if (!baseDate) return null;
  const baseKm = last ? last.kilometros : vehicle.records.length ? null : vehicle.kilometers;
  return {
    dueDate: addMonths(baseDate, SERVICE_RULE.months),
    dueKm: baseKm !== null && baseKm !== undefined ? baseKm + SERVICE_RULE.km : null,
    fromLastService: Boolean(last),
  };
}

/**
 * Proxima cuota: el dia de vencimiento de este mes o del que viene, mientras dure el credito.
 * Mismo calculo que nextInstallment de api/_mi/recordatorios.js (los avisos push).
 */
export function nextInstallment(vehicle: Vehicle, now = new Date()) {
  if (!vehicle.has_credit || !vehicle.credit_due_day) return null;
  const on = (offset: number) => {
    // Vence el 31 y el mes tiene 30: vence el ultimo dia.
    const last = new Date(now.getFullYear(), now.getMonth() + offset + 1, 0).getDate();
    return new Date(now.getFullYear(), now.getMonth() + offset, Math.min(vehicle.credit_due_day!, last), 12);
  };
  const start = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const due = on(0) < start ? on(1) : on(0);
  if (vehicle.credit_start_date) {
    const from = new Date(`${vehicle.credit_start_date.slice(0, 10)}T00:00:00`);
    const total = vehicle.credit_total_installments ?? 0;
    if (due < from) return null;
    if (total && due > new Date(`${addMonths(vehicle.credit_start_date, total)}T23:59:59`)) return null;
  }
  return due;
}

export function remindersFor(vehicle: Vehicle): Reminder[] {
  const out: Reminder[] = [];
  const kmNow = currentKm(vehicle);

  const service = nextService(vehicle);
  if (service) {
    const days = daysUntil(service.dueDate);
    const kmLeft = service.dueKm !== null && kmNow !== null ? service.dueKm - kmNow : null;
    const overdue = days < 0 || (kmLeft !== null && kmLeft <= 0);
    const soon = days <= REMINDER_WINDOW.days || (kmLeft !== null && kmLeft <= REMINDER_WINDOW.km);
    const parts = [`antes del ${service.dueDate.split("-").reverse().join("/")}`];
    if (service.dueKm !== null) parts.push(`o a los ${km(service.dueKm)}`);
    out.push({
      id: `${vehicle.id}-service`,
      vehicleId: vehicle.id,
      title: overdue ? "Service vencido" : "Próximo service",
      detail: `${service.fromLastService ? "" : "Primer service: "}${parts.join(" ")}, lo que llegue primero.`,
      level: overdue ? "vencido" : soon ? "pronto" : "info",
      action: "service",
      dueDate: service.dueDate,
    });
  }

  const vtv = vehicle.records.find((r) => r.tipo === "vtv" && r.vencimiento);
  if (vtv?.vencimiento) {
    const days = daysUntil(vtv.vencimiento);
    out.push({
      id: `${vehicle.id}-vtv`,
      vehicleId: vehicle.id,
      title: days < 0 ? "VTV vencida" : "VTV",
      detail: `Vence el ${vtv.vencimiento.split("-").reverse().join("/")}.`,
      level: days < 0 ? "vencido" : days <= REMINDER_WINDOW.days ? "pronto" : "info",
      dueDate: vtv.vencimiento,
    });
  }

  const lastKm = vehicle.records.find((r) => r.kilometros !== null);
  const kmBase = lastKm?.fecha || vehicle.delivered_at;
  if (kmBase && -daysUntil(kmBase) >= KM_UPDATE_DAYS) {
    out.push({
      id: `${vehicle.id}-km`,
      vehicleId: vehicle.id,
      title: "¿Cuántos km tiene?",
      detail: "Actualizá el kilometraje para que te avisemos a tiempo del próximo service.",
      level: "info",
      action: "km",
    });
  }

  const due = nextInstallment(vehicle);
  if (due) {
    const days = Math.round((due.getTime() - Date.now()) / DAY);
    if (days <= 7) {
      out.push({
        id: `${vehicle.id}-cuota`,
        vehicleId: vehicle.id,
        title: "Cuota del crédito",
        detail: days <= 0 ? "Vence hoy." : days === 1 ? "Vence mañana." : `Vence el ${due.getDate()}/${due.getMonth() + 1}.`,
        level: "pronto",
      });
    }
  }

  const order = { vencido: 0, pronto: 1, info: 2 };
  return out.sort((a, b) => order[a.level] - order[b.level]);
}

export type ServiceStatus = {
  /** 0 a 1: cuanto del intervalo ya se uso (por tiempo o por km, lo que este mas cerca). */
  progress: number;
  level: "ok" | "pronto" | "vencido";
  title: string;
  detail: string;
  dueDate: string;
  dueKm: number | null;
  /** Km que faltan (negativo si se paso); null si no hay km de referencia. */
  kmLeft: number | null;
  /** Dias que faltan (negativo si vencio). */
  days: number;
  /** Lo que esta mas cerca: los km o el tiempo. */
  by: "km" | "time";
};

function plural(n: number, one: string, many: string) {
  return `${miles(n)} ${n === 1 ? one : many}`;
}

/** Estado del proximo service para la barra de progreso. */
export function serviceStatus(vehicle: Vehicle): ServiceStatus | null {
  const next = nextService(vehicle);
  if (!next) return null;
  const kmNow = currentKm(vehicle);
  const days = daysUntil(next.dueDate);
  const kmLeft = next.dueKm !== null && kmNow !== null ? next.dueKm - kmNow : null;
  const totalDays = SERVICE_RULE.months * 30.44;
  const byTime = 1 - days / totalDays;
  const byKm = kmLeft !== null ? 1 - kmLeft / SERVICE_RULE.km : 0;
  const progress = Math.max(0, Math.min(1, Math.max(byTime, byKm)));

  const overdue = days < 0 || (kmLeft !== null && kmLeft <= 0);
  const soon = days <= REMINDER_WINDOW.days || (kmLeft !== null && kmLeft <= REMINDER_WINDOW.km);
  const dateText = next.dueDate.split("-").reverse().join("/");

  let detail: string;
  if (overdue) {
    detail = kmLeft !== null && kmLeft <= 0 ? `Te pasaste por ${plural(-kmLeft, "km", "km")}. Pedí turno cuando puedas.` : `Venció el ${dateText}. Pedí turno cuando puedas.`;
  } else {
    const time = days > 60 ? plural(Math.round(days / 30.44), "mes", "meses") : plural(days, "día", "días");
    detail = kmLeft !== null ? `Faltan ${plural(kmLeft, "km", "km")} o ${time}, lo que llegue primero.` : `Faltan ${time}.`;
  }

  return {
    progress,
    level: overdue ? "vencido" : soon ? "pronto" : "ok",
    title: overdue ? "Service vencido" : next.fromLastService ? "Próximo service" : "Primer service",
    detail,
    dueDate: next.dueDate,
    dueKm: next.dueKm,
    kmLeft,
    days,
    by: kmLeft !== null && byKm >= byTime ? "km" : "time",
  };
}
