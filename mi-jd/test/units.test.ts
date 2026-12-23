import { test } from "node:test";
import assert from "node:assert/strict";
import { brandLabel, colorText, engineText, fuelText, gearboxText, isZeroKm, kmText, kmValue, paperwork, specParts, tractionText, unitTitle, versionLabel } from "../src/lib/units.ts";
import type { CatalogItem } from "../src/lib/types.ts";

const unit = (over: Partial<CatalogItem>) => ({ id: "x", brand: "FIAT", unit: "Toro", year_label: null, km_label: null, version: null, color: null, fuel: null, gearbox: null, cash_price: null, list_price: null, currency: "ARS", photo_url: null, sort_order: 0, ...over }) as CatalogItem;

test("unitTitle empareja mayusculas y no repite la marca", () => {
  const t = (brand: string, u: string) => unitTitle({ brand, unit: u });
  assert.equal(t("KIA", "kia soul"), "KIA Soul");
  assert.equal(t("RAM", "RAM"), "RAM");
  assert.equal(t("CASA RODANTES", "CASA RODANTE"), "Casa Rodante");
  assert.equal(t("VOLKSWAGEN", "t cross"), "Volkswagen T-Cross");
  assert.equal(t("VOLKSWAGEN", "gol trend"), "Volkswagen Gol Trend");
  assert.equal(t("BYD", "DOLFHIN"), "BYD Dolphin");
  assert.equal(t("CHEVROLET", "S10"), "Chevrolet S10");
  assert.equal(t("HYUNDAI", "SANTA FE 7A"), "Hyundai Santa Fe 7 asientos");
  assert.equal(t("FORD", "ka"), "Ford Ka");
  assert.equal(brandLabel("MERCEDES-BENZ"), "Mercedes-Benz");
  assert.equal(brandLabel("nissan"), "Nissan");
  assert.equal(brandLabel("bmw"), "BMW");
});

test("versionLabel descarta notas de stock y repeticiones", () => {
  assert.equal(versionLabel({ unit: "SEAL U", version: "F Y F" }), "");
  assert.equal(versionLabel({ unit: "TERA", version: "0km salon" }), "");
  assert.equal(versionLabel({ unit: "TIGGO 7 PRO", version: "tiggo 7 pro" }), "");
  assert.equal(versionLabel({ unit: "corolla", version: "xei hev" }), "XEI HEV");
  assert.equal(versionLabel({ unit: "S10", version: "wt 4*4" }), "WT 4x4");
  assert.equal(versionLabel({ unit: "BJ 30", version: "4 X 2" }), "4x2");
  assert.equal(versionLabel({ unit: "COMMANDER", version: "Limited/7A" }), "Limited 7 asientos");
});

test("km: miles con coma o punto, 0 km y texto suelto", () => {
  assert.equal(kmValue({ km_label: "125,000" }), 125000);
  assert.equal(kmValue({ km_label: "28.000 km" }), 28000);
  assert.equal(kmValue({ km_label: "0km salon" }), 0);
  assert.equal(kmValue({ km_label: "consignacion" }), null);
  assert.equal(kmText(unit({ km_label: "0KM" })), "0 km");
  assert.equal(kmText(unit({ km_label: "a esperar", year_label: "a llegar" })), "0 km");
  assert.equal(kmText(unit({ km_label: "consignacion", year_label: "2014" })), "");
});

test("un auto con km cargados no es 0 km aunque sea del año", () => {
  assert.equal(isZeroKm(unit({ year_label: "2026", km_label: "5000" })), false);
  assert.equal(isZeroKm(unit({ year_label: "fac abierta", km_label: "consignacion" })), true);
  assert.equal(isZeroKm(unit({ year_label: "2015", km_label: null })), false);
});

test("ficha: combustible, caja, traccion, color y motor", () => {
  assert.equal(fuelText("nafta/gas"), "Nafta y GNC");
  assert.equal(fuelText("NAFTA/HIBRID"), "Híbrido");
  assert.equal(fuelText("hibrid enchufable"), "Híbrido enchufable");
  assert.equal(fuelText("diesel v6"), "Diésel");
  assert.equal(gearboxText("at"), "Automática");
  assert.equal(gearboxText("Mt"), "Manual");
  assert.equal(gearboxText("CVT"), "Automática CVT");
  assert.equal(tractionText({ traction: "trasera 4*4", version: null }), "4x4");
  assert.equal(tractionText({ traction: "delantero", version: null }), "Delantera");
  assert.equal(colorText("blanca"), "Blanco");
  assert.equal(colorText("a definir"), "");
  assert.equal(engineText("1.3T"), "1.3 Turbo");
  assert.equal(engineText("1.0 T"), "1.0 Turbo");
  assert.equal(engineText("3.0 v 6"), "3.0 V6");
  assert.equal(engineText("1.6vti"), "1.6 VTI");
  assert.equal(engineText("1.2 16v"), "1.2 16v");
  assert.equal(engineText("electrico"), "");
});

test("la linea de datos no muestra notas internas", () => {
  assert.deepEqual(specParts(unit({ year_label: "fac abierta", km_label: "0km salon", gearbox: "AT" })), ["0 km", "Automática"]);
  assert.deepEqual(specParts(unit({ year_label: "2015", km_label: "125,000", gearbox: "mt" })), ["2015", "125.000 km", "Manual"]);
  assert.equal(paperwork(unit({ year_label: "fac abierta" })), "Factura abierta");
  assert.equal(paperwork(unit({ year_label: "0KM FYF" })), "F y F");
  assert.equal(paperwork(unit({ year_label: "2015", km_label: "125,000" })), "");
});
