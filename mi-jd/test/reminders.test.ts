// node --test test/  (Node 22.18+ corre TypeScript sin compilar)
import { test } from "node:test";
import assert from "node:assert/strict";
import { currentKm, nextService, remindersFor } from "../src/lib/reminders.ts";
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
