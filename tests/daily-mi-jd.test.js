// Rutina diaria: seguimientos de Mi JD (renovacion 18 meses, pedir km, service) y solicitudes en el resumen.
import { test } from "node:test";
import assert from "node:assert/strict";

process.env.SUPABASE_URL = "http://fake";
process.env.SUPABASE_SERVICE_ROLE_KEY = "service";

const { alertsToCreate, runDailyRoutine } = await import("../api/daily.js");

const TODAY = "2026-12-09";
function daysAgo(n) {
  return new Date(Date.parse(`${TODAY}T12:00:00Z`) - n * 86400000).toISOString().slice(0, 10);
}
const vehicle = (id, exit, extra = {}) => ({ id, status: "vendido", exit_date: exit, buyer_name: "Juan", buyer_phone: "2494", ...extra });
const keys = (alerts) => alerts.map((a) => `${a.vehicle_id}|${a.alert_type}`).sort();

test("renovacion a los 18 meses aunque la fecha haya pasado", () => {
  const out = alertsToCreate([vehicle("v1", daysAgo(600))], [], TODAY);
  assert.ok(keys(out).includes("v1|renewal_18_months"));
});

test("pide km si pasaron 90 dias sin datos y no repite si hay uno abierto", () => {
  const v = vehicle("v1", daysAgo(100));
  assert.ok(keys(alertsToCreate([v], [], TODAY)).includes("v1|km_update"));
  const open = [{ vehicle_id: "v1", alert_type: "km_update", alert_date: daysAgo(5), status: "pending" }];
  assert.ok(!keys(alertsToCreate([v], open, TODAY)).includes("v1|km_update"));
  const recentKm = [{ vehicle_id: "v1", fecha: daysAgo(20), kilometros: 5000, tipo: "km" }];
  assert.ok(!keys(alertsToCreate([v], [], TODAY, recentKm)).includes("v1|km_update"));
});

test("service por fecha (12 meses) o por km (10.000)", () => {
  const byDate = [{ vehicle_id: "v1", fecha: daysAgo(355), kilometros: 20000, tipo: "service" }];
  assert.ok(keys(alertsToCreate([vehicle("v1", daysAgo(400))], [], TODAY, byDate)).includes("v1|service_due"));
  const byKm = [
    { vehicle_id: "v2", fecha: daysAgo(100), kilometros: 20000, tipo: "service" },
    { vehicle_id: "v2", fecha: daysAgo(3), kilometros: 29500, tipo: "km" },
  ];
  assert.ok(keys(alertsToCreate([vehicle("v2", daysAgo(400))], [], TODAY, byKm)).includes("v2|service_due"));
  const notYet = [{ vehicle_id: "v3", fecha: daysAgo(100), kilometros: 20000, tipo: "service" }];
  assert.ok(!keys(alertsToCreate([vehicle("v3", daysAgo(400))], [], TODAY, notYet)).includes("v3|service_due"));
  const done = [{ vehicle_id: "v1", alert_type: "service_due", alert_date: daysAgo(1), status: "contacted" }];
  assert.ok(!keys(alertsToCreate([vehicle("v1", daysAgo(400))], done, TODAY, byDate)).includes("v1|service_due"));
});

test("la regla de service configurada en Mi JD adelanta el aviso", () => {
  const recs = [{ vehicle_id: "v1", fecha: daysAgo(170), kilometros: 20000, tipo: "service" }];
  assert.ok(!keys(alertsToCreate([vehicle("v1", daysAgo(400))], [], TODAY, recs)).includes("v1|service_due"));
  assert.ok(keys(alertsToCreate([vehicle("v1", daysAgo(400))], [], TODAY, recs, { km: 10000, months: 6 })).includes("v1|service_due"));
});

test("el resumen incluye las solicitudes nuevas de Mi JD", async () => {
  globalThis.fetch = async (url) => {
    const table = new URL(url).pathname.replace("/rest/v1/", "");
    const data = { gestion_jd_client_requests: [{ id: "r1", tipo: "tasacion", created_at: new Date().toISOString(), client: { nombre: "Ana" } }] };
    return new Response(JSON.stringify(data[table] ?? []), { status: 200 });
  };
  const result = await runDailyRoutine({ dryRun: true });
  assert.match(result.message, /Solicitudes de Mi JD sin atender/);
  assert.match(result.message, /Ana · tasación/);
  assert.equal(result.counts.appRequests, 1);
});
