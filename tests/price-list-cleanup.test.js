import { test } from "node:test";
import assert from "node:assert/strict";
import { canAutoClean, findOnlyMatch, isSameCar } from "../src/lib/priceListCleanup.ts";

const car = (over = {}) => ({ brand: "BMW", unit: "320I", version: "", yearLabel: "2019", kmLabel: "85.000", ...over });

test("misma marca, unidad y año con km parecido es el mismo auto", () => {
  assert.equal(isSameCar(car(), car({ kmLabel: "86000", unit: "320i" })), true);
  assert.equal(isSameCar(car({ brand: "Peugeot", unit: "208 GT" }), car({ brand: "PEUGEOT", unit: "208 gt" })), true);
});

test("version vacia vale para cualquiera, distinta no", () => {
  assert.equal(isSameCar(car({ version: "" }), car({ version: "Sport" })), true);
  assert.equal(isSameCar(car({ version: "Sport" }), car({ version: "Luxury" })), false);
});

test("año distinto o km muy distinto es otro auto", () => {
  assert.equal(isSameCar(car(), car({ yearLabel: "2020" })), false);
  assert.equal(isSameCar(car(), car({ kmLabel: "120.000" })), false);
});

test("sin unidad no se afirma nada", () => {
  assert.equal(isSameCar(car({ unit: "" }), car({ unit: "" })), false);
});

test("findOnlyMatch decide solo con un candidato", () => {
  const a = { id: "a", ...car() };
  const b = { id: "b", ...car({ kmLabel: "85500" }) };
  const c = { id: "c", ...car({ unit: "X1" }) };
  assert.equal(findOnlyMatch(car(), [a, c])?.id, "a");
  assert.equal(findOnlyMatch(car(), [a, b, c]), null);
  assert.equal(findOnlyMatch(car({ unit: "Hilux" }), [a, b, c]), null);
});

test("no limpia solo cuando faltan demasiadas filas de golpe", () => {
  assert.equal(canAutoClean(0, 0), true);
  assert.equal(canAutoClean(12, 90), true);
  assert.equal(canAutoClean(3, 5), true);
  assert.equal(canAutoClean(40, 90), false);
  assert.equal(canAutoClean(2, 0), false);
});
