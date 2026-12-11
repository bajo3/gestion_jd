import { test } from "node:test";
import assert from "node:assert/strict";
import { isOlderVersion } from "../src/lib/version.ts";

test("avisa solo si la APK instalada es más vieja que la publicada", () => {
  assert.equal(isOlderVersion("0.1.0", "0.2.0"), true);
  assert.equal(isOlderVersion("0.2.0", "0.2.0"), false);
  assert.equal(isOlderVersion("0.10.0", "0.9.5"), false);
  assert.equal(isOlderVersion("0.2", "0.2.1"), true);
  assert.equal(isOlderVersion("1.0.0", "0.9.0"), false);
  assert.equal(isOlderVersion(null, "0.2.0"), false);
  assert.equal(isOlderVersion("0.1.0", ""), false);
});
