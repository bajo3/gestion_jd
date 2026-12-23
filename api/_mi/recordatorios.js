// Avisos push de service, VTV y cuota del credito (rutina diaria, api/daily.js).
// Mismas reglas que la pantalla Recordatorios de la app (mi-jd/src/lib/reminders.ts): si cambia
// una, cambiar la otra. tests/mi-jd-recordatorios.test.js compara las dos.
//
// Cada aviso sale una sola vez: lo que se mando queda en gestion_jd_app_events con evento
// "aviso" y la clave en ref. Sin esa tabla no se manda nada, para no repetirlo todos los dias.
import { agencyConfig, db, enc, isMissingSchema, sendPush } from "./lib.js";
import { carLabels } from "./unidades.js";

export const EVENTO_AVISO = "aviso";
const WINDOW = { km: 1000, days: 30 };
const VTV_SOON_DAYS = 7;
/** Una VTV vencida hace mas que esto no se avisa: la carga vieja no es una novedad. */
const VTV_LATE_DAYS = 30;
const CUOTA_DAYS = 3;
const DAY = 86400000;

const WEEKDAYS = ["domingo", "lunes", "martes", "miércoles", "jueves", "viernes", "sábado"];
const utc = (iso) => Date.parse(`${String(iso).slice(0, 10)}T00:00:00Z`);
const isoDay = (time) => new Date(time).toISOString().slice(0, 10);
const daysBetween = (from, to) => Math.round((utc(to) - utc(from)) / DAY);
const miles = (n) => String(Math.round(Math.abs(n))).replace(/\B(?=(\d{3})+(?!\d))/g, ".");

function addMonths(iso, months) {
  const d = new Date(utc(iso));
  d.setUTCMonth(d.getUTCMonth() + months);
  return isoDay(d.getTime());
}

/** "26/12" */
const shortDate = (iso) => `${iso.slice(8, 10)}/${iso.slice(5, 7)}`;
/** "hoy", "mañana" o "el viernes 26/12" */
function dayText(today, iso) {
  const days = daysBetween(today, iso);
  if (days === 0) return "hoy";
  if (days === 1) return "mañana";
  return `el ${WEEKDAYS[new Date(utc(iso)).getUTCDay()]} ${shortDate(iso)}`;
}

function carName(vehicle) {
  const { brand, model } = carLabels(vehicle);
  return [brand, model].filter(Boolean).join(" ") || "tu auto";
}

export function todayInArgentina() {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "America/Argentina/Buenos_Aires" }).format(new Date());
}

/** Proxima cuota: el dia de vencimiento de este mes o del que viene, mientras dure el credito. */
export function nextInstallment(vehicle, today) {
  const day = Number(vehicle.credit_due_day);
  if (!vehicle.has_credit || !day) return null;
  const [year, month] = today.split("-").map(Number);
  const on = (offset) => {
    const last = new Date(Date.UTC(year, month - 1 + offset + 1, 0)).getUTCDate();
    return isoDay(Date.UTC(year, month - 1 + offset, Math.min(day, last)));
  };
  const due = on(0) < today ? on(1) : on(0);
  const start = vehicle.credit_start_date ? String(vehicle.credit_start_date).slice(0, 10) : "";
  const total = Number(vehicle.credit_total_installments) || 0;
  if (start && due < start) return null;
  if (start && total && due > addMonths(start, total)) return null;
  return due;
}

/** Que avisarle hoy al dueño de este auto. vehicle.records: libreta, de la mas nueva a la mas vieja. */
export function vehicleNotices(vehicle, { today, rule }) {
  const out = [];
  const records = vehicle.records || [];
  const car = carName(vehicle);
  const add = (key, title, body) => out.push({ key: `${key}:${vehicle.id}`, vehicleId: vehicle.id, title, body, data: { screen: "recordatorios" } });

  const last = records.find((r) => r.tipo === "service");
  const base = last?.fecha || vehicle.delivered_at;
  if (base) {
    const baseDay = String(base).slice(0, 10);
    const dueDate = addMonths(baseDay, rule.months);
    const baseKm = last ? last.kilometros : records.length ? null : vehicle.kilometers;
    const kmNow = Math.max(Number(vehicle.kilometers) || 0, ...records.map((r) => Number(r.kilometros) || 0)) || null;
    const kmLeft = baseKm !== null && baseKm !== undefined && kmNow !== null ? baseKm + rule.km - kmNow : null;
    const days = daysBetween(today, dueDate);
    if (days < 0 || (kmLeft !== null && kmLeft <= 0)) {
      if (last) {
        const why = kmLeft !== null && kmLeft <= 0 ? (kmLeft === 0 ? "Ya llegaste a los km." : `Te pasaste por ${miles(kmLeft)} km.`) : `Venció el ${shortDate(dueDate)}.`;
        add(`service-vencido:${baseDay}`, `Tocó el service de ${car}`, `${why} Pedí turno desde la app.`);
      } else {
        add(`service-vencido:${baseDay}`, `¿Ya le hiciste el service a ${car}?`, "Anotalo en la libreta y te avisamos cuándo toca el próximo.");
      }
    } else if (days <= WINDOW.days || (kmLeft !== null && kmLeft <= WINDOW.km)) {
      const why = kmLeft !== null && kmLeft <= WINDOW.km ? `Faltan ${miles(kmLeft)} km.` : `Vence ${dayText(today, dueDate)}.`;
      add(`service-pronto:${baseDay}`, `Se acerca el service de ${car}`, `${why} Pedí turno desde la app.`);
    }
  }

  const vtv = records.find((r) => r.tipo === "vtv" && r.vencimiento);
  if (vtv) {
    const due = String(vtv.vencimiento).slice(0, 10);
    const days = daysBetween(today, due);
    if (days < 0 && days >= -VTV_LATE_DAYS) add(`vtv-vencida:${due}`, `Se venció la VTV de ${car}`, `Venció el ${shortDate(due)}. Cuando la renueves, cargala en la libreta.`);
    else if (days >= 0 && days <= VTV_SOON_DAYS) add(`vtv-semana:${due}`, `La VTV de ${car} vence ${dayText(today, due)}`, "Si ya la renovaste, cargala en la libreta y te avisamos la próxima.");
    else if (days > 0 && days <= WINDOW.days) add(`vtv-mes:${due}`, `En ${days} días vence la VTV de ${car}`, `Vence el ${shortDate(due)}. Sacá turno con tiempo.`);
  }

  const cuota = nextInstallment(vehicle, today);
  if (cuota && daysBetween(today, cuota) <= CUOTA_DAYS) {
    add(`cuota:${cuota}`, `La cuota de ${car} vence ${dayText(today, cuota)}`, "Si ya la pagaste, no hace falta que hagas nada.");
  }
  return out;
}

const chunks = (list, size) => Array.from({ length: Math.ceil(list.length / size) }, (_, i) => list.slice(i * size, (i + 1) * size));
const inList = (values) => `in.(${values.map((v) => enc(`"${v}"`)).join(",")})`;

async function inChunks(values, size, path) {
  const out = [];
  for (const part of chunks(values, size)) out.push(...((await db(path(inList(part)))) || []));
  return out;
}

export async function runReminderNotices({ dryRun = false, today = todayInArgentina() } = {}) {
  const result = { reminders: 0 };
  const tokens = await db("gestion_jd_client_push_tokens?select=client_id");
  const withPush = [...new Set((tokens || []).map((t) => t.client_id))];
  if (!withPush.length) return result;

  const blocked = new Set((await inChunks(withPush, 60, (list) => `gestion_jd_client_accounts?client_id=${list}&select=*`)).filter((a) => a.blocked_at).map((a) => a.client_id));
  const clients = withPush.filter((id) => !blocked.has(id));
  const ops = await inChunks(clients, 60, (list) => `gestion_jd_operations?client_id=${list}&status=eq.finalizada&vehicle_id=not.is.null&select=client_id,vehicle_id,fecha,data`);
  if (!ops.length) return result;
  const vehicleIds = [...new Set(ops.map((op) => op.vehicle_id))];
  const [vehicles, records, config] = await Promise.all([
    inChunks(vehicleIds, 60, (list) => `gestion_jd_vehicles?id=${list}&select=id,brand,model,kilometers,exit_date,has_credit,credit_start_date,credit_total_installments,credit_due_day`),
    inChunks(vehicleIds, 20, (list) => `gestion_jd_service_records?vehicle_id=${list}&select=vehicle_id,fecha,kilometros,tipo,vencimiento,created_at&order=fecha.desc,created_at.desc`),
    agencyConfig(),
  ]);

  const byId = new Map(vehicles.map((v) => [v.id, v]));
  const notices = [];
  const seen = new Set();
  for (const op of ops) {
    const vehicle = byId.get(op.vehicle_id);
    if (!vehicle || seen.has(`${op.client_id}|${vehicle.id}`)) continue;
    seen.add(`${op.client_id}|${vehicle.id}`);
    const full = {
      ...vehicle,
      delivered_at: op.data?.ventaFinalizada?.fecha || op.fecha || vehicle.exit_date || null,
      records: records.filter((r) => r.vehicle_id === vehicle.id),
    };
    for (const notice of vehicleNotices(full, { today, rule: { km: config.service_km, months: config.service_meses } })) {
      notices.push({ ...notice, clientId: op.client_id });
    }
  }
  if (!notices.length) return result;

  let sent;
  try {
    sent = await inChunks([...new Set(notices.map((n) => n.key))], 40, (list) => `gestion_jd_app_events?evento=eq.${EVENTO_AVISO}&ref=${list}&select=client_id,ref`);
  } catch (err) {
    if (isMissingSchema(err)) return { ...result, skipped: true };
    throw err;
  }
  const done = new Set(sent.map((row) => `${row.client_id}|${row.ref}`));
  const pending = notices.filter((n) => !done.has(`${n.clientId}|${n.key}`));
  if (dryRun) return { reminders: pending.length, dryRun: true };

  for (const notice of pending) {
    // Primero se anota y despues se manda: si algo falla, preferible un aviso menos que uno por dia.
    try {
      await db("gestion_jd_app_events", { method: "POST", prefer: "return=minimal", body: { client_id: notice.clientId, evento: EVENTO_AVISO, ref: notice.key } });
      if (await sendPush(notice.clientId, notice)) result.reminders += 1;
    } catch (err) {
      console.error("[mi-jd] recordatorio", notice.key, err?.message);
    }
  }
  return result;
}
