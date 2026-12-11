// Tablero de oportunidades y tareas (src/lib/pipeline.ts).
import { register } from "node:module";
import { test } from "node:test";
import assert from "node:assert/strict";

register("./alias-loader.mjs", import.meta.url);
const { mergePipeline, stageFromLeadStatus, leadStatusForStage, taskBucket, nextTaskFor, addDays } = await import("../src/lib/pipeline.ts");

const lead = (id, status, extra = {}) => ({
  id,
  source: "mercadolibre",
  nombre: `Cliente ${id}`,
  auto: "Hilux",
  telefono: "3434000000",
  status,
  notas: "",
  fechaLead: "2026-12-01T10:00:00Z",
  isRequest: false,
  ...extra,
});

test("los leads activos sin oportunidad aparecen en la etapa de su estado", () => {
  const merged = mergePipeline([], [lead("a", "sin_contactar"), lead("b", "no_contesta"), lead("c", "interesado")]);
  assert.deepEqual(
    merged.map((item) => [item.leadKey, item.stage, item.virtual]),
    [
      ["a", "nuevo", true],
      ["b", "contactado", true],
      ["c", "interesado", true],
    ],
  );
});

test("no duplica leads que ya tienen oportunidad, ni muestra archivados ni encargos", () => {
  const saved = { id: "o1", leadKey: "a", stage: "test_drive" };
  const merged = mergePipeline([saved], [lead("a", "sin_contactar"), lead("b", "cerrado"), lead("c", "interesado", { isRequest: true })]);
  assert.equal(merged.length, 1);
  assert.equal(merged[0].stage, "test_drive");
});

test("estado del lead al mover: no pisa matices que ya tenía", () => {
  assert.equal(leadStatusForStage("contactado", "no_contesta"), null);
  assert.equal(leadStatusForStage("contactado", "sin_contactar"), "💬 Contactado");
  assert.equal(leadStatusForStage("test_drive", "contactado"), "✅ Interesado");
  assert.equal(leadStatusForStage("reserva", "interesado"), null);
  assert.equal(leadStatusForStage("ganado", "interesado"), "🤝 Cerrado");
  assert.equal(leadStatusForStage("perdido", "contactado"), "🚫 No interesado");
  assert.equal(stageFromLeadStatus("recontactar"), "contactado");
});

test("tareas: vencida, hoy, próxima, sin fecha y hecha", () => {
  const today = "2026-12-11";
  assert.equal(taskBucket({ dueDate: "2026-12-10" }, today), "vencida");
  assert.equal(taskBucket({ dueDate: today }, today), "hoy");
  assert.equal(taskBucket({ dueDate: "2026-12-12" }, today), "proxima");
  assert.equal(taskBucket({ dueDate: null }, today), "sin_fecha");
  assert.equal(taskBucket({ dueDate: "2026-12-01", doneAt: "x" }, today), "hecha");
});

test("la próxima tarea es la pendiente más cercana", () => {
  const tasks = [
    { id: "1", opportunityId: "o", dueDate: "2026-12-20" },
    { id: "2", opportunityId: "o", dueDate: "2026-12-12" },
    { id: "3", opportunityId: "o", dueDate: "2026-12-01", doneAt: "x" },
    { id: "4", opportunityId: "otra", dueDate: "2026-11-01" },
  ];
  assert.equal(nextTaskFor("o", tasks).id, "2");
});

test("addDays cruza meses en hora local", () => {
  assert.equal(addDays("2026-12-30", 3), "2027-01-02");
});
