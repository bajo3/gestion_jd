// node --test test/  (Node 22.18+ corre TypeScript sin compilar)
import { test } from "node:test";
import assert from "node:assert/strict";
import { currentKm, nextInstallment, nextService, remindersFor, serviceStatus } from "../src/lib/reminders.ts";
import { SERVICE_RULE, setServiceRule } from "../src/lib/rules.ts";
import type { ServiceRecord, Vehicle } from "../src/lib/types.ts";

function iso(daysAgo: number) {
  return new Date(Date.now() - daysAgo * 86400000).toISOString().slice(0, 10);
}

function vehicle(records: Partial<ServiceRecord>[] = [], extra: Partial<Vehicle> = {}): Vehicle {
  return {
    id: "v1", brand: "VW", model: "Gol", license_plate: "AA123BB", year: 2020, vin: null, color: null,
    kilometers: 30000, exit_date: null, delivered_at: iso(30), has_credit: false, credit_start_date: null,
    credit_total_installments: null, credit_due_day: null, credit_installments_text: null, documents: [],
    records: records.map((r, i) => ({
      id: `r${i}`, vehicle_id: "v1", fecha: iso(0), kilometros: null, tipo: "km", descripcion: null, taller: null,
      costo: null, vencimiento: null, source: "cliente", photo_url: null, created_at: "", ...r,
    })) as ServiceRecord[],
    ...extra,
  };
}

test("km actual es el mayor entre ficha y libreta", () => {
  assert.equal(currentKm(vehicle([{ kilometros: 35000 }])), 35000);
  assert.equal(currentKm(vehicle([{ kilometros: 1000 }])), 30000);
});

test("primer service: 12 meses desde la entrega o +10.000 km de la entrega", () => {
  const s = nextService(vehicle())!;
  assert.equal(s.fromLastService, false);
  assert.equal(s.dueKm, 40000);
});

test("service vencido por km", () => {
  const v = vehicle([
    { tipo: "km", kilometros: 41000, fecha: iso(1) },
    { tipo: "service", kilometros: 30000, fecha: iso(100) },
  ]);
  const r = remindersFor(v).find((x) => x.id === "v1-service")!;
  assert.equal(r.level, "vencido");
});

test("VTV vencida y pedido de km a los 90 dias", () => {
  const v = vehicle([{ tipo: "vtv", vencimiento: iso(5), fecha: iso(400) }], { delivered_at: iso(200) });
  const list = remindersFor(v);
  assert.equal(list.find((x) => x.id === "v1-vtv")?.level, "vencido");
  assert.ok(list.some((x) => x.id === "v1-km"));
});

test("sin pedido de km si se cargaron hace poco", () => {
  const v = vehicle([{ tipo: "km", kilometros: 31000, fecha: iso(10) }], { delivered_at: iso(200) });
  assert.ok(!remindersFor(v).some((x) => x.id === "v1-km"));
});

test("barra de service: toma lo que este mas cerca (km o tiempo)", () => {
  // Service hace 30 dias a los 30.000 km, hoy tiene 38.000: el km manda (80%).
  const s = serviceStatus(
    vehicle([
      { tipo: "km", kilometros: 38000, fecha: iso(1) },
      { tipo: "service", kilometros: 30000, fecha: iso(30) },
    ]),
  )!;
  assert.equal(s.level, "ok");
  assert.ok(s.progress > 0.79 && s.progress < 0.81);
  assert.match(s.detail, /Faltan 2\.000 km/);
  assert.equal(s.title, "Próximo service");
  // Sin libreta: primer service, cuenta desde la entrega.
  assert.equal(serviceStatus(vehicle())!.title, "Primer service");
});

test("barra de service vencida por km avisa cuanto se paso", () => {
  const s = serviceStatus(
    vehicle([
      { tipo: "km", kilometros: 41500, fecha: iso(1) },
      { tipo: "service", kilometros: 30000, fecha: iso(100) },
    ]),
  )!;
  assert.equal(s.level, "vencido");
  assert.equal(s.progress, 1);
  assert.match(s.detail, /1\.500 km/);
});

test("la regla de service que configura la agencia cambia el proximo service", () => {
  const before = { ...SERVICE_RULE };
  try {
    setServiceRule({ km: 5000, months: 6 });
    const s = nextService(vehicle([{ tipo: "service", fecha: "2026-01-15", kilometros: 20000 }]))!;
    assert.equal(s.dueDate, "2026-07-15");
    assert.equal(s.dueKm, 25000);
    setServiceRule({ km: 0, months: -1 }); // valores invalidos no cambian nada
    assert.deepEqual({ ...SERVICE_RULE }, { km: 5000, months: 6 });
  } finally {
    setServiceRule(before);
  }
});

test("la cuota vence el ultimo dia si el mes es mas corto y no sigue despues de la ultima", () => {
  const day = (v: Vehicle, now: Date) => {
    const due = nextInstallment(v, now);
    return due ? [due.getFullYear(), due.getMonth() + 1, due.getDate()].join("-") : null;
  };
  const v = vehicle([], { has_credit: true, credit_due_day: 31, credit_start_date: null, credit_total_installments: null });
  assert.equal(day(v, new Date(2027, 1, 10)), "2027-2-28");
  assert.equal(day({ ...v, credit_due_day: 10 }, new Date(2026, 11, 11)), "2027-1-10");
  assert.equal(day({ ...v, credit_due_day: 10 }, new Date(2026, 11, 10, 23)), "2026-12-10");
  const short = { ...v, credit_due_day: 10, credit_start_date: "2026-01-10", credit_total_installments: 6 };
  assert.equal(day(short, new Date(2026, 5, 20)), "2026-7-10");
  assert.equal(day(short, new Date(2026, 6, 20)), null);
  assert.equal(day({ ...v, has_credit: false }, new Date(2026, 5, 20)), null);
});
