// Lo que se puede calcular con la libreta: gastos y ritmo de km. Sin dependencias de Expo.
import { currentKm, daysUntil, nextService } from "./reminders.ts";
import type { RecordType, Vehicle } from "./types.ts";

const DAY = 86400000;
const time = (iso: string) => new Date(`${iso.slice(0, 10)}T12:00:00`).getTime();

export type Expenses = {
  total: number;
  /** Mayor a menor. */
  byType: { tipo: RecordType; total: number }[];
  count: number;
};

/** Gastos de los últimos 12 meses (los registros con costo cargado). */
export function yearExpenses(vehicle: Vehicle, now = Date.now()): Expenses | null {
  const from = now - 365 * DAY;
  const list = vehicle.records.filter((r) => (r.costo ?? 0) > 0 && time(r.fecha) >= from);
  if (!list.length) return null;
  const totals = new Map<RecordType, number>();
  for (const r of list) totals.set(r.tipo, (totals.get(r.tipo) ?? 0) + (r.costo ?? 0));
  const byType = [...totals].map(([tipo, total]) => ({ tipo, total })).sort((a, b) => b.total - a.total);
  return { total: byType.reduce((sum, t) => sum + t.total, 0), byType, count: list.length };
}

const MIN_DAYS = 21;

/** Km por mes según los km cargados en el último año. null si no hay dos datos separados. */
export function monthlyKm(vehicle: Vehicle, now = Date.now()) {
  const points = vehicle.records.filter((r) => r.kilometros !== null).map((r) => ({ t: time(r.fecha), km: r.kilometros! }));
  if (vehicle.delivered_at && vehicle.kilometers !== null) points.push({ t: time(vehicle.delivered_at), km: vehicle.kilometers });
  points.sort((a, b) => a.t - b.t);
  const last = points.at(-1);
  if (!last) return null;
  const first = points.find((p) => p.t >= now - 365 * DAY && p.km < last.km);
  if (!first || last.t - first.t < MIN_DAYS * DAY) return null;
  return Math.round(((last.km - first.km) / ((last.t - first.t) / DAY)) * 30.44);
}

/** Fecha estimada del service por km, si llega antes que el vencimiento por tiempo. */
export function serviceForecast(vehicle: Vehicle, now = Date.now()) {
  const pace = monthlyKm(vehicle, now);
  const next = nextService(vehicle);
  const kmNow = currentKm(vehicle);
  if (!pace || !next || next.dueKm === null || kmNow === null || kmNow >= next.dueKm) return null;
  // Se cuenta desde el día en que cargó los km, no desde hoy.
  const lastKm = vehicle.records.filter((r) => r.kilometros === kmNow).map((r) => time(r.fecha));
  const from = lastKm.length ? Math.max(...lastKm) : vehicle.delivered_at ? time(vehicle.delivered_at) : now;
  const t = Math.max(now, from + ((next.dueKm - kmNow) / pace) * 30.44 * DAY);
  const date = new Date(t).toISOString().slice(0, 10);
  return daysUntil(date) < daysUntil(next.dueDate) ? { date, pace } : null;
}
