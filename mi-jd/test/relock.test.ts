import { test } from "node:test";
import assert from "node:assert/strict";
import { RELOCK_MINUTES, shouldRelock } from "../src/lib/relock.ts";

test("no vuelve a pedir la huella por un rato corto en segundo plano", () => {
  const now = Date.now();
  assert.equal(shouldRelock(now - 30_000, now), false);
  assert.equal(shouldRelock(null, now), false);
});

test("la pide de nuevo despues de unos minutos afuera", () => {
  const now = Date.now();
  assert.equal(shouldRelock(now - RELOCK_MINUTES * 60_000, now), true);
  assert.equal(shouldRelock(now - 60 * 60_000, now), true);
});
