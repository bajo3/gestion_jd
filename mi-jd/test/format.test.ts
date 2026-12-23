import { test } from "node:test";
import assert from "node:assert/strict";
import { kmLabel, money, savedAt } from "../src/lib/format.ts";

test("kmLabel formatea los km que vienen como numero pelado", () => {
  assert.equal(kmLabel("70000"), "70.000 km");
  assert.equal(kmLabel("70.000"), "70.000 km");
  assert.equal(kmLabel("0"), "0 km");
});

test("kmLabel deja igual lo que ya trae texto", () => {
  assert.equal(kmLabel("0km salon"), "0km salon");
  assert.equal(kmLabel("45.000 km"), "45.000 km");
  assert.equal(kmLabel(""), "");
  assert.equal(kmLabel(null), "");
});

test("money usa el prefijo de la moneda", () => {
  assert.equal(money(18500, "USD"), "US$ 18.500");
  assert.equal(money(25000000, "ARS"), "$ 25.000.000");
});

test("miles agrupa con punto sin depender del Intl del telefono", async () => {
  const { miles, milesInput, onlyDigits } = await import("../src/lib/format.ts");
  assert.equal(miles(0), "0");
  assert.equal(miles(999), "999");
  assert.equal(miles(1000), "1.000");
  assert.equal(miles(1000000), "1.000.000");
  assert.equal(miles(-25000), "-25.000");
  assert.equal(miles(1234.6), "1.235");
  assert.equal(miles(null), "");
  assert.equal(milesInput("45000"), "45.000");
  assert.equal(milesInput("25000000"), "25.000.000");
  assert.equal(milesInput("0045"), "45");
  assert.equal(milesInput(""), "");
  assert.equal(onlyDigits("25.000.000"), "25000000");
});

test("sin conexion se dice de cuando son los datos", () => {
  const now = new Date(2026, 11, 23, 15, 0);
  assert.equal(savedAt(new Date(2026, 11, 23, 9, 5).toISOString(), now), "de hoy a las 9:05");
  assert.equal(savedAt(new Date(2026, 11, 22, 23, 50).toISOString(), now), "de ayer a las 23:50");
  assert.match(savedAt(new Date(2026, 11, 1, 12).toISOString(), now), /^del /);
  assert.equal(savedAt("nada", now), "de antes");
});
