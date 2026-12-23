import { test } from "node:test";
import assert from "node:assert/strict";
import { hasReplies, threadOf } from "../src/lib/thread.ts";

const base = { mensaje: "Hola, ¿sigue disponible?", respuesta: null, datos: null, created_at: "2026-12-01T10:00:00Z", updated_at: "2026-12-02T10:00:00Z" };

test("una consulta sin contestar es un solo mensaje, y sin texto ninguno", () => {
  assert.deepEqual(threadOf(base).map((m) => m.de), ["cliente"]);
  assert.deepEqual(threadOf({ ...base, mensaje: null }), []);
  assert.equal(hasReplies(base), false);
});

test("la conversacion va en orden: la pregunta, lo que siguio y la ultima respuesta", () => {
  const request = {
    ...base,
    respuesta: "Dale, a las 10.",
    datos: { hilo: [
      { de: "agencia" as const, texto: "Sí, ¿querés venir?", at: "2026-12-01T12:00:00Z" },
      { de: "cliente" as const, texto: "El sábado", at: "2026-12-01T13:00:00Z" },
    ] },
  };
  const thread = threadOf(request);
  assert.deepEqual(thread.map((m) => m.texto), ["Hola, ¿sigue disponible?", "Sí, ¿querés venir?", "El sábado", "Dale, a las 10."]);
  assert.equal(thread.at(-1)?.at, base.updated_at);
  assert.equal(hasReplies(request), true);
});
