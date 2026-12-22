import { test } from "node:test";
import assert from "node:assert/strict";
import { monthlyKm, serviceForecast, yearExpenses } from "../src/lib/usage.ts";
import type { ServiceRecord, Vehicle } from "../src/lib/types.ts";

const day = (n: number) => new Date(Date.now() - n * 86400000).toISOString().slice(0, 10);
const rec = (over: Partial<ServiceRecord>) => ({ id: "r", vehicle_id: "v", fecha: day(0), kilometros: null, tipo: "km", descripcion: null, taller: null, costo: null, vencimiento: null, source: "cliente", photo_url: null, created_at: day(0), ...over }) as ServiceRecord;
const car = (records: ServiceRecord[], over: Partial<Vehicle> = {}) => ({ id: "v", kilometers: null, delivered_at: null, records, documents: [], ...over }) as unknown as Vehicle;

test("gastos: solo el ultimo año, agrupados y de mayor a menor", () => {
  const e = yearExpenses(car([
    rec({ tipo: "vtv", costo: 50, fecha: day(10) }),
    rec({ tipo: "service", costo: 100, fecha: day(20) }),
    rec({ tipo: "service", costo: 200, fecha: day(200) }),
    rec({ tipo: "service", costo: 999, fecha: day(500) }),
    rec({ tipo: "km" }),
  ]));
  assert.deepEqual(e, { total: 350, count: 3, byType: [{ tipo: "service", total: 300 }, { tipo: "vtv", total: 50 }] });
  assert.equal(yearExpenses(car([rec({})])), null);
});

test("ritmo de km", () => {
  const pace = monthlyKm(car([rec({ fecha: day(0), kilometros: 13000 }), rec({ fecha: day(90), kilometros: 10000 })]));
  assert.ok(pace && pace > 1000 && pace < 1030);
  assert.equal(monthlyKm(car([rec({ kilometros: 13000 })])), null);
  assert.equal(monthlyKm(car([rec({ fecha: day(0), kilometros: 13000 }), rec({ fecha: day(3), kilometros: 10000 })])), null);
});

test("el pronostico aparece solo si los km llegan antes que la fecha", () => {
  const fast = car([rec({ fecha: day(0), kilometros: 18000 }), rec({ tipo: "service", fecha: day(60), kilometros: 10000 })]);
  assert.ok(serviceForecast(fast));
  const slow = car([rec({ fecha: day(0), kilometros: 10300 }), rec({ tipo: "service", fecha: day(60), kilometros: 10000 })]);
  assert.equal(serviceForecast(slow), null);
});
