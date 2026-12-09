// Login del CRM en el servidor y token para Supabase (api/crm-login.js, api/_crm/session.js).
import { test, afterEach } from "node:test";
import assert from "node:assert/strict";
import { createHmac } from "node:crypto";

const { crmLogin } = await import("../api/crm-login.js");
const { requireCrmSession, signCrmToken, verifyCrmToken } = await import("../api/_crm/session.js");

const SECRET = "jwt-secret-de-prueba-de-al-menos-32-caracteres";

afterEach(() => {
  delete process.env.SUPABASE_JWT_SECRET;
  delete process.env.CRM_USERNAME;
  delete process.env.CRM_PASSWORD;
});

function fakeResponse() {
  return {
    statusCode: 200,
    body: null,
    status(code) {
      this.statusCode = code;
      return this;
    },
    json(data) {
      this.body = data;
      return this;
    },
  };
}

test("el token es un JWT HS256 que valida PostgREST: rol authenticated, firma con el secreto", () => {
  const { token, expiresAt } = signCrmToken(SECRET, Date.parse("2026-12-09T12:00:00Z"));
  const [header, payload, signature] = token.split(".");
  assert.deepEqual(JSON.parse(Buffer.from(header, "base64url")), { alg: "HS256", typ: "JWT" });
  const data = JSON.parse(Buffer.from(payload, "base64url"));
  assert.equal(data.role, "authenticated");
  assert.equal(data.aud, "authenticated");
  assert.equal(data.sub, undefined);
  assert.equal(data.exp * 1000, expiresAt);
  assert.equal(signature, createHmac("sha256", SECRET).update(`${header}.${payload}`).digest("base64url"));
});

test("verifyCrmToken rechaza firma ajena y token vencido", () => {
  const now = Date.parse("2026-12-09T12:00:00Z");
  const { token } = signCrmToken(SECRET, now);
  assert.ok(verifyCrmToken(SECRET, token, now + 60_000));
  assert.equal(verifyCrmToken("otro-secreto", token, now), null);
  assert.equal(verifyCrmToken(SECRET, token, now + 13 * 3600_000), null);
  assert.equal(verifyCrmToken(SECRET, "basura", now), null);
});

test("login: clave mala no da token; clave buena da token si hay secreto", async () => {
  process.env.SUPABASE_JWT_SECRET = SECRET;
  assert.equal((await crmLogin({ username: "admin", password: "mal" })).ok, false);
  const result = await crmLogin({ username: " admin ", password: "2025" });
  assert.equal(result.ok, true);
  assert.ok(verifyCrmToken(SECRET, result.token));
});

test("login: usuario y clave desde Vercel reemplazan a los de siempre", async () => {
  process.env.CRM_USERNAME = "jd";
  process.env.CRM_PASSWORD = "nueva";
  assert.equal((await crmLogin({ username: "admin", password: "2025" })).ok, false);
  assert.equal((await crmLogin({ username: "jd", password: "nueva" })).ok, true);
});

test("modo transicion: sin secreto el login no firma y los endpoints no piden sesion", async () => {
  const result = await crmLogin({ username: "admin", password: "2025" });
  assert.deepEqual(result, { ok: true, token: null, expiresAt: null });
  assert.equal(requireCrmSession({ headers: {} }, fakeResponse()), true);
});

test("con secreto, los endpoints cortan sin token valido", () => {
  process.env.SUPABASE_JWT_SECRET = SECRET;
  const response = fakeResponse();
  assert.equal(requireCrmSession({ headers: {} }, response), false);
  assert.equal(response.statusCode, 401);
  const { token } = signCrmToken(SECRET);
  assert.equal(requireCrmSession({ headers: { authorization: `Bearer ${token}` } }, fakeResponse()), true);
});
