import { test } from "node:test";
import assert from "node:assert/strict";
import { countFilters, matches, newestFirst, NO_FILTERS, sortCatalog, type Filters } from "../src/lib/filters.ts";
import type { CatalogItem } from "../src/lib/types.ts";

const unit = (id: string, over: Partial<CatalogItem>) => ({ id, brand: "FIAT", unit: "Toro", year_label: null, km_label: null, version: null, color: null, fuel: null, gearbox: null, cash_price: null, list_price: null, currency: "ARS", photo_url: null, sort_order: 0, ...over }) as CatalogItem;
const items = [
  unit("usd", { currency: "USD", cash_price: 20000, year_label: "2020", km_label: "93,000", gearbox: "at", fuel: "nafta" }),
  unit("sin", { year_label: "2010", km_label: "215000" }),
  unit("caro", { cash_price: 40_000_000, year_label: "fac abierta", km_label: "0km salon", gearbox: "MT", fuel: "ELECTRICO" }),
  unit("barato", { cash_price: 12_000_000, year_label: "2011", km_label: "202000", gearbox: "mt", fuel: "diesel", traction: "4*4" }),
];
const ids = (list: CatalogItem[]) => list.map((i) => i.id);
const only = (f: Partial<Filters>) => ids(items.filter((i) => matches(i, { ...NO_FILTERS, ...f })));

test("el precio no mezcla pesos con dolares y deja al final los que no tienen", () => {
  assert.deepEqual(ids(sortCatalog(items, "precio_asc")), ["barato", "caro", "sin", "usd"]);
  assert.deepEqual(ids(sortCatalog(items, "precio_desc")), ["caro", "barato", "sin", "usd"]);
});

test("menos km y mas nuevos: primero los 0 km, y la coma es de miles", () => {
  assert.deepEqual(ids(sortCatalog(items, "km_asc")), ["caro", "usd", "barato", "sin"]);
  assert.deepEqual(ids(sortCatalog(items, "anio_desc")), ["caro", "usd", "barato", "sin"]);
});

test("filtros", () => {
  assert.deepEqual(only({}), ["usd", "sin", "caro", "barato"]);
  assert.deepEqual(only({ estado: "0km" }), ["caro"]);
  assert.deepEqual(only({ estado: "usado" }), ["usd", "sin", "barato"]);
  assert.deepEqual(only({ moneda: "ARS", precioMax: 20_000_000 }), ["barato"]);
  assert.deepEqual(only({ anioMin: 2018 }), ["usd", "caro"]);
  assert.deepEqual(only({ kmMax: 100_000 }), ["usd", "caro"]);
  assert.deepEqual(only({ combustibles: ["electrico", "diesel"] }), ["caro", "barato"]);
  assert.deepEqual(only({ caja: "manual", cuatroPorCuatro: true }), ["barato"]);
  assert.equal(countFilters({ ...NO_FILTERS, moneda: "USD", precioMax: 20000, caja: "manual" }), 2);
});

test("en Inicio va primero lo ultimo que entro, con las que no tienen fotos al final", () => {
  const list = [
    unit("vieja", { created_at: "2026-12-01", photo_url: "a.jpg" }),
    unit("sinfoto", { created_at: "2026-12-20", photos: [] }),
    unit("nueva", { created_at: "2026-12-10", photos: ["b.jpg"] }),
  ];
  assert.deepEqual(ids(newestFirst(list)), ["nueva", "vieja", "sinfoto"]);
});
