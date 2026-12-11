// Venta guiada: plantilla, progreso y tildado de pasos (src/lib/saleProcess.ts).
import { test } from "node:test";
import assert from "node:assert/strict";

const lib = await import("../src/lib/saleProcess.ts");
const { DEFAULT_SALE_STEPS, normalizeTemplate, stepsFromTemplate, saleProgress, toggleChecklistItem, setStepDone, setStepSkipped, saleStepHints, slugStepKey } = lib;

test("una plantilla rota o vacía cae en los pasos por defecto", () => {
  assert.deepEqual(normalizeTemplate(null), DEFAULT_SALE_STEPS);
  assert.deepEqual(normalizeTemplate([{ label: "  " }, 3]), DEFAULT_SALE_STEPS);
});

test("normalizeTemplate limpia líneas vacías y repara claves repetidas", () => {
  const steps = normalizeTemplate([
    { key: "a", label: "Seña", checklist: ["Recibo", "", "  "] },
    { key: "a", label: "Seña otra vez", required: false, link: "http://afuera" },
  ]);
  assert.equal(steps.length, 2);
  assert.deepEqual(steps[0].checklist, ["Recibo"]);
  assert.notEqual(steps[0].key, steps[1].key);
  assert.equal(steps[1].required, false);
  assert.equal(steps[1].link, undefined);
});

test("progreso: próximo paso, obligatorios pendientes y cierre", () => {
  const process = { steps: stepsFromTemplate(DEFAULT_SALE_STEPS) };
  let progress = saleProgress(process);
  assert.equal(progress.done, 0);
  assert.equal(progress.nextStep.key, "sena");
  assert.equal(progress.canComplete, false);

  process.steps = process.steps.map((step) => (step.required ? setStepDone(step, true) : step));
  progress = saleProgress(process);
  assert.equal(progress.canComplete, true);
  assert.equal(progress.nextStep.key, "postventa");
});

test("tildar todo el checklist completa el paso y destildar lo reabre", () => {
  let step = stepsFromTemplate([{ key: "x", label: "X", description: "", required: true, checklist: ["a", "b"] }])[0];
  step = toggleChecklistItem(step, 0, "2026-12-11T10:00:00Z");
  assert.equal(step.done, false);
  step = toggleChecklistItem(step, 1, "2026-12-11T10:00:00Z");
  assert.equal(step.done, true);
  assert.equal(step.doneAt, "2026-12-11T10:00:00Z");
  step = toggleChecklistItem(step, 1);
  assert.equal(step.done, false);
  assert.equal(step.doneAt, null);
});

test("un paso salteado cuenta como resuelto", () => {
  const steps = stepsFromTemplate(DEFAULT_SALE_STEPS);
  steps[0] = setStepSkipped(steps[0], true);
  assert.equal(saleProgress({ steps }).nextStep.key, "comprador");
});

test("las pistas salen de los adjuntos del auto", () => {
  const hints = saleStepHints({
    buyerName: "Juan",
    buyerPhone: "",
    status: "reservado",
    exitDate: "",
    files: [{ category: "boleto" }, { category: "titulo" }],
  });
  assert.ok(hints.sena);
  assert.ok(hints.comprador);
  assert.ok(hints.boleto);
  assert.ok(hints.documentacion);
  assert.equal(hints["08"], undefined);
});

test("slugStepKey arma claves sin acentos y únicas", () => {
  assert.equal(slugStepKey("Señá y Depósito"), "sena_y_deposito");
  assert.equal(slugStepKey("Seña", ["sena"]), "sena_2");
});
