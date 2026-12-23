// Avisos push de service, VTV y cuota: cuando salen, que no se repitan y que digan lo mismo que la app.
import { test } from "node:test";
import assert from "node:assert/strict";

process.env.SUPABASE_URL = "http://fake";
process.env.SUPABASE_SERVICE_ROLE_KEY = "service";
process.env.MI_JD_SESSION_SECRET = "secret-de-prueba";

const { nextInstallment, runReminderNotices, todayInArgentina, vehicleNotices } = await import("../api/_mi/recordatorios.js");

const TODAY = "2026-12-23";
const rule = { km: 10000, months: 12 };
const day = (n, from = TODAY) => new Date(Date.parse(`${from}T12:00:00Z`) + n * 86400000).toISOString().slice(0, 10);
const car = (extra = {}) => ({ id: "v1", brand: "Toyota", model: "Corolla", kilometers: 20000, delivered_at: day(-100), records: [], ...extra });
const service = (fecha, kilometros = 20000) => ({ tipo: "service", fecha, kilometros, vencimiento: null });
const keys = (vehicle, today = TODAY) => vehicleNotices(vehicle, { today, rule }).map((n) => n.key.split(":").slice(0, -1).join(":"));

test("service: avisa un mes antes, por km y cuando vence", () => {
  assert.deepEqual(keys(car({ records: [service(day(-200))] })), []);
  assert.deepEqual(keys(car({ records: [service(day(-340))] })), [`service-pronto:${day(-340)}`]);
  assert.deepEqual(keys(car({ kilometers: 29200, records: [service(day(-100))] })), [`service-pronto:${day(-100)}`]);
  assert.deepEqual(keys(car({ records: [service(day(-400))] })), [`service-vencido:${day(-400)}`]);
  const [late] = vehicleNotices(car({ kilometers: 31500, records: [service(day(-100))] }), { today: TODAY, rule });
  assert.match(late.body, /1\.500 km/);
  // Nunca cargo un service: no se da por vencido, se le pregunta.
  const [ask] = vehicleNotices(car({ delivered_at: day(-900) }), { today: TODAY, rule });
  assert.match(ask.title, /¿Ya le hiciste el service/);
});

test("VTV: un mes antes, la ultima semana y recien vencida", () => {
  const vtv = (n) => car({ records: [{ tipo: "vtv", fecha: day(-300), kilometros: null, vencimiento: day(n) }] });
  assert.deepEqual(keys(vtv(45)), []);
  assert.deepEqual(keys(vtv(20)), [`vtv-mes:${day(20)}`]);
  assert.deepEqual(keys(vtv(5)), [`vtv-semana:${day(5)}`]);
  assert.deepEqual(keys(vtv(-3)), [`vtv-vencida:${day(-3)}`]);
  assert.deepEqual(keys(vtv(-200)), []);
  assert.match(vehicleNotices(vtv(1), { today: TODAY, rule })[0].title, /vence mañana/);
  assert.match(vehicleNotices(vtv(3), { today: TODAY, rule })[0].title, /vence el sábado 26\/12/);
});

test("cuota: tres dias antes, mientras dure el credito", () => {
  const credit = (extra) => car({ has_credit: true, credit_due_day: 26, credit_start_date: "2026-03-26", credit_total_installments: 24, ...extra });
  assert.deepEqual(keys(credit()), ["cuota:2026-12-26"]);
  assert.deepEqual(keys(credit({ credit_due_day: 28 })), []);
  assert.deepEqual(keys(credit({ credit_total_installments: 6 })), []);
  assert.deepEqual(keys(credit({ has_credit: false })), []);
  // Dia 31 en un mes de 30: vence el ultimo dia.
  assert.equal(nextInstallment({ has_credit: true, credit_due_day: 31 }, "2026-11-29"), "2026-11-30");
  assert.equal(nextInstallment({ has_credit: true, credit_due_day: 5 }, "2026-12-23"), "2027-01-05");
});

test("mismas fechas que la pantalla Recordatorios de la app", async () => {
  const { remindersFor } = await import("../mi-jd/src/lib/reminders.ts");
  const today = todayInArgentina();
  const levels = { "service-pronto": "pronto", "service-vencido": "vencido", "vtv-mes": "pronto", "vtv-semana": "pronto", "vtv-vencida": "vencido" };
  for (const n of [-400, -370, -345, -200, -20]) {
    const vehicle = car({ records: [service(day(n, today), 15000), { tipo: "vtv", fecha: day(-350, today), kilometros: null, vencimiento: day(n + 365, today) }] });
    const app = remindersFor(vehicle);
    for (const notice of vehicleNotices(vehicle, { today, rule })) {
      const kind = notice.key.split(":")[0];
      const shown = app.find((r) => r.id === `v1-${kind.split("-")[0]}`);
      assert.equal(shown?.level, levels[kind], `${kind} a ${n} dias`);
    }
    const quiet = app.filter((r) => r.level === "info").map((r) => r.id);
    assert.ok(!vehicleNotices(vehicle, { today, rule }).some((x) => quiet.includes(`v1-${x.key.split("-")[0]}`)));
  }
});

test("manda una sola vez, solo a quien tiene la app y no esta suspendido", async () => {
  const events = [];
  const pushes = [];
  const tables = {
    gestion_jd_client_push_tokens: [{ client_id: "c1", token: "ExponentPushToken[a]" }, { client_id: "c1", token: "ExponentPushToken[b]" }, { client_id: "c2", token: "ExponentPushToken[c]" }],
    gestion_jd_client_accounts: [{ client_id: "c1", blocked_at: null }, { client_id: "c2", blocked_at: "2026-12-01" }],
    gestion_jd_operations: [{ client_id: "c1", vehicle_id: "v1", fecha: day(-400), data: {} }, { client_id: "c2", vehicle_id: "v2", fecha: day(-400), data: {} }],
    gestion_jd_vehicles: [{ id: "v1", brand: "Toyota", model: "Corolla", kilometers: 20000 }, { id: "v2", brand: "Fiat", model: "Uno", kilometers: 1 }],
    gestion_jd_service_records: [{ vehicle_id: "v1", ...service(day(-350)) }],
    gestion_jd_mi_config: [],
    gestion_jd_app_events: events,
  };
  globalThis.fetch = async (url, init = {}) => {
    const u = new URL(url);
    if (u.host === "exp.host") {
      pushes.push(...JSON.parse(init.body));
      return new Response(JSON.stringify({ data: [] }));
    }
    const rows = tables[u.pathname.replace("/rest/v1/", "")];
    if (init.method === "POST") {
      rows.push(JSON.parse(init.body));
      return new Response(null, { status: 201 });
    }
    const inside = (col) => {
      const raw = u.searchParams.get(col);
      if (!raw) return () => true;
      if (raw.startsWith("eq.")) return (row) => String(row[col]) === raw.slice(3);
      if (raw.startsWith("in.(")) return (row) => raw.slice(4, -1).split(",").map((v) => v.replace(/"/g, "")).includes(String(row[col]));
      return () => true;
    };
    const cols = ["client_id", "vehicle_id", "id", "ref", "evento"].map(inside);
    return new Response(JSON.stringify(rows.filter((row) => cols.every((ok) => ok(row)))));
  };

  assert.deepEqual(await runReminderNotices({ dryRun: true, today: TODAY }), { reminders: 1, dryRun: true });
  assert.equal(pushes.length, 0);
  assert.deepEqual(await runReminderNotices({ today: TODAY }), { reminders: 1 });
  assert.deepEqual(pushes.map((p) => p.to), ["ExponentPushToken[a]", "ExponentPushToken[b]"]);
  assert.deepEqual(pushes[0].data, { screen: "recordatorios" });
  assert.equal(events.length, 1);
  assert.deepEqual(await runReminderNotices({ today: day(1) }), { reminders: 0 });
  assert.equal(pushes.length, 2);
});
