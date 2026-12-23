// Rutina diaria: corre sola todas las mañanas (cron de Vercel, ver vercel.json).
//
// 1. Crea los seguimientos de postventa y de credito que falten para los autos vendidos.
// 2. Arma el resumen "Que hacer hoy" (leads sin contestar, cumpleaños, seguimientos vencidos,
//    presupuestos sin cerrar, ventas con datos faltantes y pendientes).
// 3. Si hay un canal configurado (Telegram), manda ese resumen al celular.
//
// Las reglas son las mismas que usa la pantalla de Inicio (src/services/todayService.ts):
// si cambia una, hay que cambiar la otra.

const APP_SOURCE = "gestion_jd";
const QUOTE_MIN_DAYS = 3;
const QUOTE_MAX_DAYS = 45;
const MAX_LINES_PER_SECTION = 5;
const POST_SALE_GRACE_DAYS = 7;
const BIRTHDAY_WINDOW_DAYS = 2;

const ALERT_TYPE_LABELS = {
  credit_installment_10: "crédito, cuota 10",
  post_sale_7_days: "postventa 7 días",
  post_sale_30_days: "postventa 30 días",
  post_sale_6_months: "postventa 6 meses",
  post_sale_12_months: "postventa 12 meses",
  renewal_18_months: "renovación 18 meses",
  km_update: "pedir km",
  service_due: "service próximo",
  price_drop: "bajó un favorito",
};

// Mi JD: mismas reglas que mi-jd/src/lib/reminders.ts (si cambia una, cambiar la otra).
// La regla de service por defecto; la agencia la cambia en CRM > MI-JD > Configuración.
const SERVICE_RULE = { km: 10000, months: 12 };
const SERVICE_NOTICE_DAYS = 15;
const KM_UPDATE_DAYS = 90;
const REQUEST_TYPE_LABELS = { postventa: "postventa", reclamo: "reclamo", tasacion: "tasación", consulta_unidad: "consulta por unidad", consignacion: "consignación", problema: "problema con la app" };

function getConfig() {
  return {
    supabaseUrl: (process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL || "").replace(/\/$/, ""),
    supabaseKey: process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.SUPABASE_ANON_KEY || process.env.VITE_SUPABASE_ANON_KEY || "",
    cronSecret: process.env.CRON_SECRET || "",
    telegramToken: process.env.TELEGRAM_BOT_TOKEN || "",
    telegramChats: (process.env.TELEGRAM_CHAT_ID || "").split(",").map((id) => id.trim()).filter(Boolean),
    appUrl: (process.env.APP_URL || "").replace(/\/$/, ""),
  };
}

async function db(path, { method = "GET", body, prefer } = {}) {
  const { supabaseUrl, supabaseKey } = getConfig();
  const response = await fetch(`${supabaseUrl}/rest/v1/${path}`, {
    method,
    headers: {
      apikey: supabaseKey,
      Authorization: `Bearer ${supabaseKey}`,
      "Content-Type": "application/json",
      ...(prefer ? { Prefer: prefer } : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
  });

  if (!response.ok) {
    const detail = await response.text().catch(() => "");
    throw new Error(`Supabase respondio ${response.status} en ${path.split("?")[0]}. ${detail.slice(0, 200)}`);
  }

  if (response.status === 204) return [];
  return response.json().catch(() => []);
}

/** Regla de service configurada en Mi JD. Sin la tabla (migracion 20261209d) o sin datos, la de siempre. */
async function serviceRule() {
  try {
    const rows = await db("gestion_jd_mi_config?id=eq.mi_jd&select=data");
    const data = rows?.[0]?.data || {};
    const km = Number(data.service_km);
    const months = Number(data.service_meses);
    return {
      km: Number.isFinite(km) && km > 0 ? Math.round(km) : SERVICE_RULE.km,
      months: Number.isFinite(months) && months > 0 ? Math.round(months) : SERVICE_RULE.months,
    };
  } catch {
    return SERVICE_RULE;
  }
}

/** Una fuente que falla no tira abajo el resto del resumen. */
async function safe(label, promise, errors) {
  try {
    return await promise;
  } catch (error) {
    errors.push(`${label}: ${error instanceof Error ? error.message : "error"}`);
    return [];
  }
}

function text(value) {
  return typeof value === "string" ? value.trim() : "";
}

function todayIso() {
  return new Date().toISOString().slice(0, 10);
}

function daysSince(value) {
  const time = new Date(value).getTime();
  if (Number.isNaN(time)) return 0;
  return Math.max(0, Math.floor((Date.now() - time) / 86400000));
}

function ago(days) {
  if (days <= 0) return "hoy";
  if (days === 1) return "hace 1 día";
  return `hace ${days} días`;
}

/** La fecha de hoy en Argentina: el servidor corre en UTC y a la noche ya esta en el dia siguiente. */
function todayInArgentina() {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "America/Argentina/Buenos_Aires" }).format(new Date());
}

/** "2025-03-10" + 7 dias -> "2025-03-17" */
function addDays(dateOnly, days) {
  const date = new Date(`${dateOnly}T00:00:00Z`);
  if (Number.isNaN(date.getTime())) return "";
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}

/** "2025-03-10" + 12 meses -> "2026-03-10" */
function addMonths(dateOnly, months) {
  const date = new Date(`${dateOnly}T00:00:00Z`);
  if (Number.isNaN(date.getTime())) return "";
  date.setUTCMonth(date.getUTCMonth() + months);
  return date.toISOString().slice(0, 10);
}

// --- Leads -----------------------------------------------------------------

function leadStatus(raw) {
  const value = text(raw)
    .toLowerCase()
    .normalize("NFD")
    .replace(/[^a-z\s]/g, "")
    .replace(/\s+/g, " ")
    .trim();
  if (/\bsin contactar\b/.test(value)) return "sin_contactar";
  if (/\bno contesta\b/.test(value)) return "no_contesta";
  if (/\bno interesad/.test(value)) return "no_interesado";
  if (/\brecontactar\b/.test(value)) return "recontactar";
  if (/\binteresad/.test(value)) return "interesado";
  if (/\bcontactad/.test(value)) return "contactado";
  if (/\bcerrad/.test(value)) return "cerrado";
  return "sin_contactar";
}

function leadsNeedingReply(rows) {
  return rows
    .filter((row) => {
      const raw = row.raw_json && typeof row.raw_json === "object" ? row.raw_json : {};
      if (row.source === "encargo" || raw.tipo === "encargo") return false;
      const status = leadStatus(row.status);
      if (status === "cerrado" || status === "no_interesado") return false;
      const contact = text(raw.fecha_contacto);
      if (!contact) return true;
      if (status === "sin_contactar" || status === "recontactar") return true;
      return status === "no_contesta" && daysSince(contact || row.date_created) >= 3;
    })
    .map((row) => ({ name: text(row.buyer_name) || "Lead sin nombre", days: daysSince(row.date_created) }))
    .sort((a, b) => b.days - a.days);
}

// --- Ventas con datos faltantes ---------------------------------------------

function missingSaleFields(vehicle) {
  if (vehicle.status !== "vendido" && vehicle.status !== "reservado") return [];
  const missing = [];
  if (!text(vehicle.buyer_name)) missing.push("comprador");
  if (!text(vehicle.buyer_phone)) missing.push("teléfono");
  if (vehicle.status === "vendido") {
    if (!text(vehicle.brand)) missing.push("marca");
    if (!text(vehicle.model)) missing.push("modelo");
    if (!text(vehicle.license_plate)) missing.push("patente");
    if (!vehicle.exit_date) missing.push("fecha de venta");
    if (!vehicle.sale_price) missing.push("precio");
    if (vehicle.has_credit) {
      if (!vehicle.credit_start_date) missing.push("inicio del crédito");
      if (!vehicle.credit_total_installments) missing.push("cuotas");
    }
  }
  return missing;
}

function vehicleName(vehicle) {
  return [vehicle.brand, vehicle.model, vehicle.license_plate].map(text).filter(Boolean).join(" ") || "Auto sin datos";
}

// --- Seguimientos que faltan crear -------------------------------------------

/**
 * Hoy los seguimientos se crean cuando alguien guarda el auto. Esta pasada asegura que
 * ningun auto vendido se quede sin su escalera de postventa (7 dias, 30 dias, 6 y 12 meses)
 * ni su aviso de credito (cuota 10). No toca los que ya existen, esten pendientes,
 * contactados o descartados. Los contactos cortos que ya quedaron viejos no se crean.
 */
function postSaleSteps(saleDate, today) {
  const oldestAllowed = addDays(today, -POST_SALE_GRACE_DAYS);
  return [
    { type: "post_sale_7_days", date: addDays(saleDate, 7) },
    { type: "post_sale_30_days", date: addDays(saleDate, 30) },
    { type: "post_sale_6_months", date: addMonths(saleDate, 6) },
    { type: "post_sale_12_months", date: addMonths(saleDate, 12) },
    { type: "renewal_18_months", date: addMonths(saleDate, 18) },
  ].filter((step) => step.date && (step.type === "post_sale_12_months" || step.type === "renewal_18_months" || step.date >= oldestAllowed));
}

/**
 * Seguimientos que dependen de la libreta de Mi JD (se repiten: uno abierto por auto a la vez).
 * - km_update: hace KM_UPDATE_DAYS que no hay km cargados (ni desde la entrega), y el ultimo pedido fue hace mas de eso.
 * - service_due: con al menos un service en la libreta, el proximo vence por fecha o por km.
 */
function libretaAlerts(vehicle, records, alerts, today, name, phone, rule = SERVICE_RULE) {
  const created = [];
  const own = alerts.filter((alert) => alert.vehicle_id === vehicle.id);
  const open = (type) => own.some((alert) => alert.alert_type === type && (alert.status === "pending" || alert.status === "postponed"));
  const lastOf = (type) => own.filter((alert) => alert.alert_type === type).map((alert) => alert.alert_date).sort().pop() || "";
  const mine = records.filter((record) => record.vehicle_id === vehicle.id).sort((a, b) => (a.fecha < b.fecha ? 1 : -1));
  const delivered = vehicle.exit_date ? String(vehicle.exit_date).slice(0, 10) : "";

  const lastKm = mine.find((record) => record.kilometros !== null && record.kilometros !== undefined);
  const kmBase = lastKm?.fecha || delivered;
  const lastAsk = lastOf("km_update");
  if (kmBase && addDays(kmBase, KM_UPDATE_DAYS) <= today && !open("km_update") && (!lastAsk || addDays(lastAsk, KM_UPDATE_DAYS) <= today)) {
    created.push({ vehicle_id: vehicle.id, client_name: name, client_phone: phone, alert_type: "km_update", alert_date: today, status: "pending" });
  }

  const lastService = mine.find((record) => record.tipo === "service");
  if (lastService && !open("service_due")) {
    const dueDate = addMonths(lastService.fecha, rule.months);
    const currentKm = Math.max(Number(vehicle.kilometers) || 0, ...mine.map((record) => Number(record.kilometros) || 0));
    const kmDue = lastService.kilometros !== null && lastService.kilometros !== undefined && currentKm >= lastService.kilometros + rule.km - 1000;
    const notice = addDays(dueDate, -SERVICE_NOTICE_DAYS);
    const alreadyForThisService = lastOf("service_due") >= lastService.fecha;
    if (!alreadyForThisService && (kmDue || notice <= today)) {
      created.push({ vehicle_id: vehicle.id, client_name: name, client_phone: phone, alert_type: "service_due", alert_date: kmDue ? today : notice, status: "pending" });
    }
  }
  return created;
}

export function alertsToCreate(vehicles, alerts, today, records = [], rule = SERVICE_RULE) {
  const existing = new Set(alerts.filter((alert) => alert.vehicle_id).map((alert) => `${alert.vehicle_id}|${alert.alert_type}`));
  const created = [];

  for (const vehicle of vehicles) {
    if (vehicle.status !== "vendido") continue;
    const name = text(vehicle.buyer_name);
    const phone = text(vehicle.buyer_phone);

    if (name && phone && vehicle.exit_date) {
      for (const step of postSaleSteps(String(vehicle.exit_date).slice(0, 10), today)) {
        if (existing.has(`${vehicle.id}|${step.type}`)) continue;
        created.push({ vehicle_id: vehicle.id, client_name: name, client_phone: phone, alert_type: step.type, alert_date: step.date, status: "pending" });
      }
    }

    if (vehicle.has_credit && vehicle.credit_start_date && name && phone && !existing.has(`${vehicle.id}|credit_installment_10`)) {
      const date = addMonths(String(vehicle.credit_start_date).slice(0, 10), 9);
      if (date) created.push({ vehicle_id: vehicle.id, client_name: name, client_phone: phone, alert_type: "credit_installment_10", alert_date: date, status: "pending" });
    }

    if (name && phone) created.push(...libretaAlerts(vehicle, records, alerts, today, name, phone, rule));
  }

  return created;
}

// --- Cumpleaños ---------------------------------------------------------------

/** Clientes que cumplen hoy o cumplieron en los ultimos dias (por si cayo fin de semana). */
function birthdaysToGreet(clients, today) {
  const year = Number(today.slice(0, 4));
  const isLeap = (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;
  const result = [];

  for (const client of clients) {
    const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(text(client.fecha_nacimiento));
    if (!match) continue;
    const day = match[2] === "02" && match[3] === "29" && !isLeap ? "28" : match[3];
    const birthday = `${year}-${match[2]}-${day}`;
    if (birthday > today) continue;
    const days = Math.round((Date.parse(`${today}T00:00:00Z`) - Date.parse(`${birthday}T00:00:00Z`)) / 86400000);
    if (days > BIRTHDAY_WINDOW_DAYS) continue;
    result.push({ name: text(client.nombre) || "Cliente sin nombre", days });
  }

  return result.sort((a, b) => a.days - b.days);
}

// --- Resumen ------------------------------------------------------------------

function section(title, lines) {
  if (!lines.length) return [];
  const shown = lines.slice(0, MAX_LINES_PER_SECTION).map((line) => `• ${line}`);
  const rest = lines.length - shown.length;
  return ["", `${title} (${lines.length})`, ...shown, ...(rest > 0 ? [`• y ${rest} más`] : [])];
}

function buildMessage(summary, appUrl) {
  const total = (summary.appRequests?.length || 0) + summary.leads.length + summary.birthdays.length + summary.followups.length + summary.quotes.length + summary.missingSales.length + summary.pendings.length;
  const date = new Intl.DateTimeFormat("es-AR", { weekday: "long", day: "numeric", month: "long", timeZone: "America/Argentina/Buenos_Aires" }).format(new Date());

  if (!total) {
    return [`Jesús Díaz Automotores · ${date}`, "", "Estás al día: no hay leads sin contestar, seguimientos vencidos ni ventas con datos faltantes."].join("\n");
  }

  return [
    `Jesús Díaz Automotores · ${date}`,
    `Qué hacer hoy: ${total} ${total === 1 ? "tarea" : "tareas"}`,
    ...section("Solicitudes de Mi JD sin atender", (summary.appRequests || []).map((item) => `${item.name} · ${item.type} (${ago(item.days)})`)),
    ...section("Leads sin contestar", summary.leads.map((lead) => `${lead.name} (${ago(lead.days)})`)),
    ...section("Cumpleaños", summary.birthdays.map((item) => `${item.name} (${item.days === 0 ? "hoy" : item.days === 1 ? "ayer" : `hace ${item.days} días`})`)),
    ...section("Seguimientos vencidos", summary.followups.map((item) => `${item.name} · ${item.type} (venció ${ago(item.days)})`)),
    ...section("Presupuestos sin cerrar", summary.quotes.map((quote) => `${quote.name}${quote.car ? ` · ${quote.car}` : ""} (${ago(quote.days)})`)),
    ...section("Ventas con datos faltantes", summary.missingSales.map((item) => `${item.name}: falta ${item.missing.join(", ")}`)),
    ...section("Pendientes", summary.pendings.map((item) => item.title)),
    ...(summary.createdAlerts ? ["", `Se programaron ${summary.createdAlerts} seguimientos nuevos.`] : []),
    ...(appUrl ? ["", `Abrir la app: ${appUrl}`] : []),
  ].join("\n");
}

async function sendTelegram(message) {
  const { telegramToken, telegramChats } = getConfig();
  if (!telegramToken || !telegramChats.length) return { sent: false, reason: "Telegram no esta configurado." };

  const failures = [];
  for (const chatId of telegramChats) {
    const response = await fetch(`https://api.telegram.org/bot${telegramToken}/sendMessage`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ chat_id: chatId, text: message, disable_web_page_preview: true }),
    });
    if (!response.ok) {
      const detail = await response.json().catch(() => ({}));
      failures.push(detail?.description || `Telegram respondio ${response.status}`);
    }
  }

  return failures.length ? { sent: false, reason: failures.join(" · ") } : { sent: true };
}

/**
 * @param {{ dryRun?: boolean, send?: boolean }} options
 *   dryRun: calcula todo pero no crea seguimientos ni manda nada.
 *   send:   false para no mandar el mensaje aunque haya canal.
 */
export async function runDailyRoutine(options = {}) {
  const { supabaseUrl, supabaseKey, appUrl } = getConfig();
  if (!supabaseUrl || !supabaseKey) {
    return { ok: false, skipped: true, error: "Falta configurar Supabase en el servidor." };
  }

  const dryRun = Boolean(options.dryRun);
  const errors = [];
  const source = `app_source=eq.${APP_SOURCE}`;

  const [vehicles, alerts, leads, quotes, operations, clients, pendings, serviceRecords, appRequests, rule] = await Promise.all([
    safe("autos", db(`gestion_jd_vehicles?select=id,brand,model,license_plate,status,exit_date,sale_price,buyer_name,buyer_phone,has_credit,credit_start_date,credit_total_installments&${source}`), errors),
    safe("seguimientos", db("commercial_alerts?select=id,vehicle_id,client_name,alert_type,alert_date,status"), errors),
    safe("leads", db("meli_leads?select=lead_key,source,buyer_name,status,date_created,raw_json"), errors),
    safe("presupuestos", db(`gestion_jd_documents?select=id,client_id,operation_id,data,updated_at&${source}&document_type=eq.presupuesto_cliente&order=updated_at.desc&limit=100`), errors),
    safe("operaciones", db(`gestion_jd_operations?select=id,status&${source}`), errors),
    safe("clientes", db(`gestion_jd_clients?select=id,nombre,fecha_nacimiento&${source}`), errors),
    safe("pendientes", db(`gestion_jd_pendientes?select=id,title,completed_at&${source}`), errors),
    safe("libreta", db("gestion_jd_service_records?select=vehicle_id,fecha,kilometros,tipo"), errors),
    safe("solicitudes", db("gestion_jd_client_requests?select=id,tipo,created_at,client:gestion_jd_clients(nombre)&estado=eq.nueva&order=created_at.asc"), errors),
    serviceRule(),
  ]);

  // 1. Seguimientos que faltan.
  const newAlerts = alertsToCreate(vehicles, alerts, todayInArgentina(), serviceRecords, rule);
  let createdAlerts = 0;
  if (newAlerts.length && !dryRun) {
    try {
      await db("commercial_alerts", { method: "POST", body: newAlerts, prefer: "return=minimal" });
      createdAlerts = newAlerts.length;
    } catch (error) {
      errors.push(`crear seguimientos: ${error instanceof Error ? error.message : "error"}`);
    }
  }

  // 2. Resumen del dia.
  const today = todayIso();
  const operationStatus = new Map(operations.map((operation) => [operation.id, operation.status]));
  const clientName = new Map(clients.map((client) => [client.id, text(client.nombre)]));
  const latestQuote = new Map();
  for (const quote of quotes) {
    const current = latestQuote.get(quote.operation_id);
    if (!current || quote.updated_at > current.updated_at) latestQuote.set(quote.operation_id, quote);
  }

  const summary = {
    leads: leadsNeedingReply(leads),
    birthdays: birthdaysToGreet(clients, todayInArgentina()),
    followups: alerts
      .filter((alert) => (alert.status === "pending" || alert.status === "postponed") && alert.alert_date <= today)
      .map((alert) => ({
        name: text(alert.client_name) || "Cliente sin nombre",
        type: ALERT_TYPE_LABELS[alert.alert_type] || "seguimiento",
        days: daysSince(alert.alert_date),
      }))
      .sort((a, b) => b.days - a.days),
    quotes: [...latestQuote.values()]
      .filter((quote) => {
        const status = operationStatus.get(quote.operation_id);
        const days = daysSince(quote.updated_at);
        return status !== "finalizada" && status !== "cancelada" && days >= QUOTE_MIN_DAYS && days <= QUOTE_MAX_DAYS;
      })
      .map((quote) => ({
        name: clientName.get(quote.client_id) || text(quote.data?.nombre) || "Presupuesto sin nombre",
        car: text(quote.data?.vehModelo),
        days: daysSince(quote.updated_at),
      })),
    missingSales: vehicles
      .map((vehicle) => ({ name: vehicleName(vehicle), missing: missingSaleFields(vehicle) }))
      .filter((item) => item.missing.length),
    pendings: pendings.filter((item) => !item.completed_at).map((item) => ({ title: text(item.title) })),
    appRequests: appRequests.map((item) => ({
      name: text(item.client?.nombre) || "Cliente",
      type: REQUEST_TYPE_LABELS[item.tipo] || "consulta",
      days: daysSince(item.created_at),
    })),
    createdAlerts,
  };

  // Avisos de Mi JD a los clientes: bajas de precio de favoritos, búsquedas guardadas, y service,
  // VTV y cuota de su auto.
  let miJd = null;
  if (process.env.SUPABASE_SERVICE_ROLE_KEY) {
    try {
      const { runMiJdNotices } = await import("./_mi/avisos.js");
      miJd = await runMiJdNotices({ dryRun });
    } catch (error) {
      errors.push(`avisos Mi JD: ${error instanceof Error ? error.message : "error"}`);
    }
    try {
      const { runReminderNotices } = await import("./_mi/recordatorios.js");
      miJd = { ...miJd, ...(await runReminderNotices({ dryRun, today: todayInArgentina() })) };
    } catch (error) {
      errors.push(`recordatorios Mi JD: ${error instanceof Error ? error.message : "error"}`);
    }
  }

  const message = buildMessage(summary, appUrl);

  // 3. Aviso al celular.
  const delivery = dryRun || options.send === false ? { sent: false, reason: "Prueba: no se envio." } : await sendTelegram(message);

  return {
    ok: true,
    dryRun,
    counts: {
      leads: summary.leads.length,
      birthdays: summary.birthdays.length,
      followups: summary.followups.length,
      quotes: summary.quotes.length,
      missingSales: summary.missingSales.length,
      pendings: summary.pendings.length,
      appRequests: summary.appRequests.length,
      alertsToCreate: newAlerts.length,
      alertsCreated: createdAlerts,
    },
    delivery,
    miJd,
    message,
    errors,
  };
}

export default async function handler(request, response) {
  const { cronSecret } = getConfig();

  // El resumen tiene nombres de clientes: sin la clave del cron nadie de afuera lo puede pedir.
  if (!cronSecret) {
    response.status(503).json({ ok: false, error: "Falta configurar CRON_SECRET en Vercel para habilitar la rutina diaria." });
    return;
  }
  if (request.headers?.authorization !== `Bearer ${cronSecret}`) {
    response.status(401).json({ ok: false, error: "No autorizado." });
    return;
  }

  try {
    const dryRun = request.query?.dryRun === "1";
    const result = await runDailyRoutine({ dryRun });
    // Hacia afuera van solo los numeros: el detalle viaja por el canal privado.
    response.status(result.ok ? 200 : 500).json({
      ok: result.ok,
      dryRun: result.dryRun,
      counts: result.counts,
      delivery: result.delivery,
      errors: result.errors,
      error: result.error,
    });
  } catch (error) {
    response.status(500).json({ ok: false, error: error instanceof Error ? error.message : "Error inesperado." });
  }
}
