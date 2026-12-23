// Los nombres de los avisos y del link compartido tienen que ser los mismos que muestra la app.
import { test } from "node:test";
import assert from "node:assert/strict";
import { carLabels, itemTitle, specs, unitTitle } from "../api/_mi/unidades.js";
import * as app from "../mi-jd/src/lib/units.ts";

const samples = [
  { brand: "BYD", unit: "DOLFHIN", version: "gs", year_label: "2026", km_label: "5,000", gearbox: "AT", fuel: "Electrico", color: "amarillo" },
  { brand: "KIA", unit: "kia soul", version: "kia soul ex", year_label: "2012", km_label: "125,000", gearbox: "mt", fuel: "nafta/gnc", color: "ROJA" },
  { brand: "VOLKSWAGEN", unit: "t cross", version: "fac abierta", year_label: "fac abierta", km_label: "0km salon", gearbox: "CVT", fuel: "nafta/hev", color: "a definir" },
  { brand: "MERCEDES-BENZ", unit: "clase a", version: "200 5p", year_label: "2013", km_label: "83.000 km", gearbox: "automatica", fuel: "gasoil", color: "bordo" },
  { brand: "CASA RODANTES", unit: "CASA RODANTE", version: null, year_label: null, km_label: null, gearbox: null, fuel: null, color: null },
  { brand: "nissan", unit: "sentra", version: "SR", year_label: "2019", km_label: "60000", gearbox: "at", fuel: "nafta", color: "gris" },
  { brand: "TOYOTA", unit: "hilux", version: "srv 4*4", year_label: "a llegar", km_label: "", gearbox: "secuencial", fuel: "hibrido enchufable", color: "gris plata" },
];

test("mismo nombre y misma ficha que en la app", () => {
  for (const item of samples) {
    assert.equal(unitTitle(item), app.unitTitle(item));
    const expected = [app.versionLabel(item), app.kmText(item), app.gearboxText(item.gearbox), app.fuelText(item.fuel), app.colorText(item.color)].filter(Boolean);
    assert.deepEqual(specs(item), expected);
  }
});

test("el titulo lleva el año solo si es un año", () => {
  assert.deepEqual(samples.slice(0, 3).map(itemTitle), ["BYD Dolphin 2026", "KIA Soul 2012", "Volkswagen T-Cross"]);
});

test("el auto del cliente se nombra igual aunque en el CRM este en minusculas o con la marca repetida", () => {
  assert.deepEqual(carLabels({ brand: "nissan", model: "sentra" }), { brand: "Nissan", model: "Sentra" });
  assert.deepEqual(carLabels({ brand: "KIA", model: "kia soul ex" }), { brand: "KIA", model: "Soul EX" });
  assert.deepEqual(carLabels({ brand: "Toyota", model: "Corolla Cross XEI" }), { brand: "Toyota", model: "Corolla Cross XEI" });
  assert.deepEqual(carLabels({ brand: null, model: "" }), { brand: null, model: null });
});
