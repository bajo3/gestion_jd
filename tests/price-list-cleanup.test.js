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

// --- assignSheetRows: emparejar filas con registros por auto, no por numero de fila ---------

import { assignSheetRows } from "../src/lib/priceListCleanup.ts";

const C = {
  bmw: { brand: "BMW", unit: "320I", version: "", yearLabel: "2008", kmLabel: "180000" },
  crv: { brand: "HONDA", unit: "CRV", version: "lx", yearLabel: "2017", kmLabel: "69000" },
  soul: { brand: "KIA", unit: "kia soul", version: "ex", yearLabel: "2015", kmLabel: "156000" },
  fe: { brand: "HYUNDAI", unit: "SANTA FE 7A", version: "GLS", yearLabel: "2012", kmLabel: "195000" },
  tcross: { brand: "VOLKSWAGEN", unit: "t cross", version: "comfortline", yearLabel: "0km f y f", kmLabel: "0km" },
  hilux: { brand: "TOYOTA", unit: "hilux", version: "srx", yearLabel: "2022", kmLabel: "40000" },
};
const rowsOf = (list) => list.map(([sheetRow, car]) => ({ ...car, sheetRow }));
const itemsOf = (list) => list.map(([id, sheetRow, car]) => ({ ...car, id, sheetRow }));
const plain = (a) => ({ byRow: Object.fromEntries(a.byRow), identityEdits: a.identityEdits, newRows: a.newRows, missing: a.missing });

test("sin cambios cada registro se queda en su fila", () => {
  const a = assignSheetRows(rowsOf([[2, C.bmw], [3, C.crv]]), itemsOf([["b", 2, C.bmw], ["c", 3, C.crv]]));
  assert.deepEqual(plain(a), { byRow: { 2: "b", 3: "c" }, identityEdits: [], newRows: [], missing: [] });
});

test("insertar una fila arriba corre a todos y nadie toma los datos del de al lado", () => {
  const items = itemsOf([["b", 2, C.bmw], ["c", 3, C.crv], ["k", 4, C.soul]]);
  const rows = rowsOf([[2, C.hilux], [3, C.bmw], [4, C.crv], [5, C.soul]]);
  assert.deepEqual(plain(assignSheetRows(rows, items)), {
    byRow: { 3: "b", 4: "c", 5: "k" },
    identityEdits: [],
    newRows: [2],
    missing: [],
  });
});

test("borrar una fila sube a los de abajo y el borrado queda sin fila", () => {
  const items = itemsOf([["b", 2, C.bmw], ["c", 3, C.crv], ["k", 4, C.soul], ["f", 5, C.fe]]);
  const rows = rowsOf([[2, C.bmw], [3, C.soul], [4, C.fe]]);
  assert.deepEqual(plain(assignSheetRows(rows, items)), {
    byRow: { 2: "b", 3: "k", 4: "f" },
    identityEdits: [],
    newRows: [],
    missing: ["c"],
  });
});

test("autos iguales corridos se reparten en el mismo orden y la fila nueva es alta", () => {
  const items = itemsOf([["t1", 10, C.tcross], ["t2", 11, C.tcross], ["t3", 12, C.tcross]]);
  const rows = rowsOf([[10, C.hilux], [11, C.tcross], [12, C.tcross], [13, C.tcross]]);
  const a = plain(assignSheetRows(rows, items));
  assert.deepEqual(a.byRow, { 11: "t1", 12: "t2", 13: "t3" });
  assert.deepEqual(a.newRows, [10]);
  assert.deepEqual(a.identityEdits, []);
});

test("autos iguales de otro modelo debajo de una fila borrada suben en orden", () => {
  const items = itemsOf([["c", 9, C.crv], ["t1", 10, C.tcross], ["t2", 11, C.tcross]]);
  const rows = rowsOf([[9, C.tcross], [10, C.tcross]]);
  const a = plain(assignSheetRows(rows, items));
  assert.deepEqual(a.byRow, { 9: "t1", 10: "t2" });
  assert.deepEqual(a.missing, ["c"]);
});

test("editar km o precio en la misma fila no es otro auto", () => {
  const a = assignSheetRows(rowsOf([[2, { ...C.bmw, kmLabel: "190000" }]]), itemsOf([["b", 2, C.bmw]]));
  assert.deepEqual(plain(a), { byRow: { 2: "b" }, identityEdits: [], newRows: [], missing: [] });
});

test("cambiar el auto escrito en una fila sin que aparezca en otra es una edicion de ese registro", () => {
  const a = assignSheetRows(rowsOf([[2, C.hilux]]), itemsOf([["b", 2, C.bmw]]));
  assert.deepEqual(plain(a), { byRow: { 2: "b" }, identityEdits: [2], newRows: [], missing: [] });
});

test("una copia vieja cuya fila quedo vacia no le gana la fila al vigente", () => {
  const items = itemsOf([["old", 92, C.bmw], ["live", 94, C.bmw]]);
  const a = assignSheetRows(rowsOf([[94, C.bmw]]), items);
  assert.deepEqual(plain(a), { byRow: { 94: "live" }, identityEdits: [], newRows: [], missing: ["old"] });
});

test("gemelos sin cambios se quedan cada uno en su fila", () => {
  const items = itemsOf([["b1", 92, C.bmw], ["b2", 94, C.bmw]]);
  const a = plain(assignSheetRows(rowsOf([[92, C.bmw], [94, C.bmw]]), items));
  assert.deepEqual(a.byRow, { 92: "b1", 94: "b2" });
});

test("insertar arriba de gemelos y otros autos no mezcla a nadie", () => {
  const items = itemsOf([["b1", 5, C.bmw], ["b2", 6, C.bmw], ["c", 7, C.crv], ["k", 8, C.soul]]);
  const rows = rowsOf([[5, C.fe], [6, C.bmw], [7, C.bmw], [8, C.crv], [9, C.soul]]);
  const a = plain(assignSheetRows(rows, items));
  assert.deepEqual(a.byRow, { 6: "b1", 7: "b2", 8: "c", 9: "k" });
  assert.deepEqual(a.newRows, [5]);
  assert.deepEqual(a.identityEdits, []);
});
