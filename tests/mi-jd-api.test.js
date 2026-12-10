// Pruebas de los endpoints de Mi JD con un Supabase falso en memoria.
// node --test tests/
import { test, beforeEach } from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";

process.env.SUPABASE_URL = "http://fake";
process.env.SUPABASE_SERVICE_ROLE_KEY = "service";
process.env.MI_JD_SESSION_SECRET = "secret-de-prueba";

const { default: route } = await import("../api/mi/[action].js");

let tables;
const CLIENT = "11111111-1111-1111-1111-111111111111";
const OTHER = "22222222-2222-2222-2222-222222222222";
const VEH = "33333333-3333-3333-3333-333333333333";
const VEH2 = "44444444-4444-4444-4444-444444444444";

function seed(code = "123456") {
  tables = {
    gestion_jd_clients: [
      { id: CLIENT, dni: "30.123.456", dni_normalized: "30123456", nombre: "Juan" },
      { id: OTHER, dni: "1", dni_normalized: "99999999", nombre: "Otro" },
    ],
    gestion_jd_client_accounts: [{
      client_id: CLIENT, password_hash: null, activated_at: null, session_version: 1, failed_attempts: 0, locked_until: null,
      activation_code_hash: createHash("sha256").update(`${CLIENT}:${code}`).digest("hex"),
      activation_expires_at: new Date(Date.now() + 86400000).toISOString(),
    }],
    gestion_jd_operations: [
      { client_id: CLIENT, status: "finalizada", vehicle_id: VEH, fecha: "2026-01-10", data: {} },
      { client_id: OTHER, status: "finalizada", vehicle_id: VEH2, fecha: "2026-01-10", data: {} },
    ],
    gestion_jd_vehicles: [{ id: VEH, brand: "VW", model: "Amarok", kilometers: 1000 }, { id: VEH2, brand: "Fiat" }],
    gestion_jd_service_records: [],
    vehicle_documents: [{ id: "d1", vehicle_id: VEH, file_name: "titulo.pdf", visible_cliente: true }, { id: "d2", vehicle_id: VEH, file_name: "interno", visible_cliente: false }],
    gestion_jd_client_requests: [],
    gestion_jd_favorites: [],
    gestion_jd_catalogo: [{ id: "p1", brand: "VW", unit: "Gol", cash_price: 100 }, { id: "p2", brand: "FIAT", unit: "Cronos", cash_price: 90 }],
    gestion_jd_lista_precios: [{ id: "p1", control_mark: "Disponible" }, { id: "p2", control_mark: "Vendido" }],
    gestion_jd_client_push_tokens: [],
  };
}

function parseValue(v) {
  if (v === "null") return null;
  if (v === "true") return true;
  return v;
}

function match(row, params) {
  for (const [key, raw] of params) {
    if (["select", "order", "limit", "on_conflict"].includes(key)) continue;
    const [op, ...rest] = raw.split(".");
    const val = rest.join(".");
    const cell = row[key];
    if (op === "eq" && String(cell) !== val) return false;
    if (op === "is" && (cell ?? null) !== parseValue(val)) return false;
    if (op === "not" && val === "is.null" && cell == null) return false;
    if (op === "ilike") {
      const re = new RegExp(`^${val.split("*").map((part) => part.replace(/[.+?^${}()|[\]\\]/g, "\\$&")).join(".*")}$`, "i");
      if (!re.test(String(cell ?? ""))) return false;
    }
    if (op === "in") {
      const list = val.slice(1, -1).split(",").map((s) => s.replace(/^"|"$/g, ""));
      if (!list.includes(String(cell))) return false;
    }
    if (op === "neq" && String(cell) === val) return false;
    if (key === "or") {
      const options = raw.slice(1, -1).split(",").map((part) => {
        const [col, ...restPart] = part.split(".");
        return [col, restPart.join(".")];
      });
      if (!options.some((option) => match(row, [option]))) return false;
    }
  }
  return true;
}

globalThis.fetch = async (url, init = {}) => {
  const u = new URL(url);
  const json = (data, status = 200) => new Response(JSON.stringify(data), { status, headers: { "Content-Type": "application/json" } });
  if (u.pathname.startsWith("/storage/")) return json([]);
  const table = u.pathname.replace("/rest/v1/", "");
  const rows = tables[table];
  if (!rows) return json({ message: `no table ${table}` }, 404);
  const params = [...u.searchParams.entries()];
  const method = init.method || "GET";
  if (method === "GET") return json(rows.filter((r) => match(r, params)));
  if (method === "PATCH") {
    const patch = JSON.parse(init.body);
    const hit = rows.filter((r) => match(r, params));
    hit.forEach((r) => Object.assign(r, patch));
    if (String(init.headers?.Prefer ?? "").includes("representation")) return json(hit);
    return new Response(null, { status: 204 });
  }
  if (method === "DELETE") {
    tables[table] = rows.filter((r) => !match(r, params));
    return new Response(null, { status: 204 });
  }
  if (method === "POST") {
    const input = JSON.parse(init.body);
    // Base sin la migracion 20261210b: rechaza el tipo "problema" como lo haria el check.
    if (table === "gestion_jd_client_requests" && globalThis.__sinTipoProblema && input.tipo === "problema") {
      return json({ code: "23514", message: 'new row for relation "gestion_jd_client_requests" violates check constraint "gestion_jd_client_requests_tipo_check"' }, 400);
    }
    const row = { id: `id-${rows.length + 1}`, estado: "nueva", created_at: new Date().toISOString(), ...input };
    rows.push(row);
    return json([row], 201);
  }
  return json({}, 405);
};

async function call(action, { method = "POST", body, token, query = {} } = {}) {
  const request = { method, body, query: { action, ...query }, headers: token ? { authorization: `Bearer ${token}` } : {} };
  let status = 200;
  let payload;
  const response = {
    headersSent: false,
    setHeader() {},
    status(code) { status = code; return this; },
    json(data) { payload = data; this.headersSent = true; return this; },
  };
  await route(request, response);
  return { status, ...payload };
}

beforeEach(() => seed());

test("activar con codigo correcto devuelve token y deja la cuenta activa", async () => {
  const r = await call("activar", { body: { dni: "30123456", code: "123456", password: "clave123" } });
  assert.equal(r.status, 200);
  assert.ok(r.token);
  const acc = tables.gestion_jd_client_accounts[0];
  assert.ok(acc.activated_at);
  assert.equal(acc.activation_code_hash, null);
});

test("codigo incorrecto falla y bloquea despues de 5 intentos", async () => {
  for (let i = 0; i < 5; i++) {
    const r = await call("activar", { body: { dni: "30123456", code: "000000", password: "clave123" } });
    assert.equal(r.status, 400);
  }
  const r = await call("activar", { body: { dni: "30123456", code: "123456", password: "clave123" } });
  assert.equal(r.status, 429);
});

test("login, me solo con lo del cliente y documentos visibles", async () => {
  await call("activar", { body: { dni: "30.123.456", code: "123456", password: "clave123" } });
  const bad = await call("login", { body: { dni: "30123456", password: "otra" } });
  assert.equal(bad.status, 401);
  const { token } = await call("login", { body: { dni: "30123456", password: "clave123" } });
  const me = await call("me", { method: "GET", token });
  assert.equal(me.status, 200);
  assert.equal(me.vehicles.length, 1);
  assert.equal(me.vehicles[0].id, VEH);
  assert.deepEqual(me.vehicles[0].documents.map((d) => d.id), ["d1"]);
});

test("no puede cargar libreta en un auto ajeno; km actualiza la ficha", async () => {
  const { token } = await call("activar", { body: { dni: "30123456", code: "123456", password: "clave123" } });
  const ajeno = await call("libreta", { token, body: { vehicle_id: VEH2, tipo: "km", kilometros: 5000 } });
  assert.equal(ajeno.status, 403);
  const ok = await call("libreta", { token, body: { vehicle_id: VEH, tipo: "km", kilometros: 5000 } });
  assert.equal(ok.status, 200);
  assert.equal(tables.gestion_jd_vehicles[0].kilometers, 5000);
  assert.equal(tables.gestion_jd_service_records[0].source, "cliente");
});

test("regenerar el codigo (session_version) corta la sesion", async () => {
  const { token } = await call("activar", { body: { dni: "30123456", code: "123456", password: "clave123" } });
  tables.gestion_jd_client_accounts[0].session_version += 1;
  const me = await call("me", { method: "GET", token });
  assert.equal(me.status, 401);
});

test("token adulterado no entra", async () => {
  const { token } = await call("activar", { body: { dni: "30123456", code: "123456", password: "clave123" } });
  const [payload, sig] = token.split(".");
  const forged = Buffer.from(JSON.stringify({ ...JSON.parse(Buffer.from(payload, "base64url")), c: OTHER })).toString("base64url");
  const me = await call("me", { method: "GET", token: `${forged}.${sig}` });
  assert.equal(me.status, 401);
});

test("solicitudes y favoritos", async () => {
  const { token } = await call("activar", { body: { dni: "30123456", code: "123456", password: "clave123" } });
  const t = await call("solicitudes", { token, body: { tipo: "tasacion", vehicle_id: VEH, kilometros: "12.000", mensaje: "" } });
  assert.equal(t.status, 200);
  assert.equal(tables.gestion_jd_client_requests[0].kilometros, 12000);
  const u1 = await call("solicitudes", { token, body: { tipo: "consulta_unidad", price_list_id: "p1" } });
  const u2 = await call("solicitudes", { token, body: { tipo: "consulta_unidad", price_list_id: "p1" } });
  assert.equal(u1.status, 200);
  assert.equal(u2.duplicate, true);
  // Pedir una visita sobre una consulta abierta suma el mensaje y la vuelve a "nueva".
  const open = tables.gestion_jd_client_requests.find((r) => r.price_list_id === "p1");
  open.estado = "en_curso";
  const visit = await call("solicitudes", { token, body: { tipo: "consulta_unidad", price_list_id: "p1", mensaje: "Quiero ir el jueves por la tarde." } });
  assert.equal(visit.duplicate, true);
  assert.equal(tables.gestion_jd_client_requests.filter((r) => r.price_list_id === "p1").length, 1);
  assert.equal(open.mensaje, "Quiero ir el jueves por la tarde.");
  assert.equal(open.estado, "nueva");
  const f = await call("favoritos", { token, body: { price_list_id: "p1" } });
  assert.equal(f.status, 200);
  assert.equal(tables.gestion_jd_favorites[0].precio_al_guardar, 100);
  const d = await call("favoritos", { method: "DELETE", token, query: { price_list_id: "p1" } });
  assert.equal(d.status, 200);
  assert.equal(tables.gestion_jd_favorites.length, 0);
});

test("el catalogo no muestra las unidades marcadas como vendidas", async () => {
  const r = await call("catalogo", { method: "GET" });
  assert.equal(r.status, 200);
  assert.deepEqual(r.items.map((i) => i.id), ["p1"]);
  const { token } = await call("activar", { body: { dni: "30123456", code: "123456", password: "clave123" } });
  const sold = await call("solicitudes", { token, body: { tipo: "consulta_unidad", price_list_id: "p2" } });
  assert.equal(sold.status, 404);
});

test("consignacion guarda los datos del auto y pide fotos", async () => {
  const { token } = await call("activar", { body: { dni: "30123456", code: "123456", password: "clave123" } });
  const datos = { marca: "Fiat", modelo: "Cronos", anio: 2021, km: "52.000", precio: "15800", moneda: "USD" };
  const sinFotos = await call("solicitudes", { token, body: { tipo: "consignacion", datos, fotos: [] } });
  assert.equal(sinFotos.status, 400);
  const foto = "data:image/jpeg;base64,/9j/AA==";
  const ok = await call("solicitudes", { token, body: { tipo: "consignacion", datos, fotos: [foto, foto, foto] } });
  assert.equal(ok.status, 200);
  const row = tables.gestion_jd_client_requests.at(-1);
  assert.equal(row.tipo, "consignacion");
  assert.equal(row.datos.marca, "Fiat");
  assert.equal(row.datos.km, 52000);
  assert.equal(row.datos.precio, 15800);
  assert.equal(row.fotos.length, 3);
});

test("reportar un problema guarda el telefono y, sin la migracion, entra como consulta", async () => {
  const { token } = await call("activar", { body: { dni: "30123456", code: "123456", password: "clave123" } });
  const datos = { seccion: "Catálogo", plataforma: "ios", sistema: "iOS 26.1", modelo: "iPhone 15", version_app: "0.1.0", build: "Expo Go" };
  const vacio = await call("solicitudes", { token, body: { tipo: "problema", mensaje: "", datos } });
  assert.equal(vacio.status, 400);
  const ok = await call("solicitudes", { token, body: { tipo: "problema", mensaje: "No cargan las fotos", datos } });
  assert.equal(ok.status, 200);
  let row = tables.gestion_jd_client_requests.at(-1);
  assert.equal(row.tipo, "problema");
  assert.equal(row.datos.modelo, "iPhone 15");
  assert.equal(row.datos.seccion, "Catálogo");

  globalThis.__sinTipoProblema = true;
  try {
    const viejo = await call("solicitudes", { token, body: { tipo: "problema", mensaje: "Se cierra sola", datos } });
    assert.equal(viejo.status, 200);
  } finally {
    globalThis.__sinTipoProblema = false;
  }
  row = tables.gestion_jd_client_requests.at(-1);
  assert.equal(row.tipo, "postventa");
  assert.match(row.mensaje, /^\[Problema con la app\] Se cierra sola/);
  assert.match(row.mensaje, /iOS 26\.1 · iPhone 15 · Mi JD 0\.1\.0 \(Expo Go\) · Catálogo/);
});

test("una cuenta suspendida desde el CRM no entra ni usa la sesion abierta", async () => {
  await call("activar", { body: { dni: "30123456", code: "123456", password: "clave123" } });
  const { token } = await call("login", { body: { dni: "30123456", password: "clave123" } });
  tables.gestion_jd_client_accounts[0].blocked_at = new Date().toISOString();
  const me = await call("me", { method: "GET", token });
  assert.equal(me.status, 403);
  const wrong = await call("login", { body: { dni: "30123456", password: "otra" } });
  assert.equal(wrong.status, 401); // con la contrasena mal no se revela la suspension
  const right = await call("login", { body: { dni: "30123456", password: "clave123" } });
  assert.equal(right.status, 403);
  tables.gestion_jd_client_accounts[0].blocked_at = null;
  const back = await call("login", { body: { dni: "30123456", password: "clave123" } });
  assert.equal(back.status, 200);
});

test("me trae la configuracion de la agencia (o la de siempre si no hay)", async () => {
  await call("activar", { body: { dni: "30123456", code: "123456", password: "clave123" } });
  const { token } = await call("login", { body: { dni: "30123456", password: "clave123" } });
  let me = await call("me", { method: "GET", token });
  assert.deepEqual(me.config, { whatsapp: "", sucursales: [], service_km: 10000, service_meses: 12, precio_catalogo: "ambos", apk_url: "", apk_version: "" });

  tables.gestion_jd_mi_config = [{
    id: "mi_jd",
    data: {
      whatsapp: "+54 9 2494 123456",
      service_km: "15000",
      precio_catalogo: "otro",
      sucursales: [
        { nombre: "Central", direccion: "Av. 1", mapa: "javascript:alert(1)", horarios: ["L a V 9-18", ""], telefonos: "x" },
        { nombre: "" },
      ],
    },
  }];
  me = await call("me", { method: "GET", token });
  assert.equal(me.config.whatsapp, "5492494123456");
  assert.equal(me.config.service_km, 15000);
  assert.equal(me.config.service_meses, 12);
  assert.equal(me.config.precio_catalogo, "ambos");
  assert.deepEqual(me.config.sucursales, [{ nombre: "Central", direccion: "Av. 1", mapa: "", horarios: ["L a V 9-18"], telefonos: [] }]);
});

test("accion inexistente da 404", async () => {
  const r = await call("nada");
  assert.equal(r.status, 404);
});

test("el aviso de respuesta sale una sola vez por respuesta", async () => {
  tables.gestion_jd_client_requests.push({ id: "r1", client_id: CLIENT, tipo: "postventa", estado: "en_curso", respuesta: "Te esperamos el lunes.", updated_at: new Date().toISOString() });
  tables.gestion_jd_client_push_tokens.push({ client_id: CLIENT, token: "ExponentPushToken[x]" });
  const first = await call("aviso", { body: { request_id: "r1" } });
  assert.equal(first.status, 200);
  assert.notEqual(first.already, true);
  const again = await call("aviso", { body: { request_id: "r1" } });
  assert.equal(again.already, true);
  assert.equal(again.sent, 0);
  // Una respuesta nueva vuelve a avisar.
  tables.gestion_jd_client_requests[0].respuesta = "Cambiamos el turno al martes.";
  const changed = await call("aviso", { body: { request_id: "r1" } });
  assert.notEqual(changed.already, true);
});

test("la pagina de activacion recibe el link de descarga (solo https)", async () => {
  tables.gestion_jd_mi_config = [{ id: "mi_jd", data: { apk_url: "https://expo.dev/artifacts/eas/abc.apk", apk_version: " 0.2.0 " } }];
  const ok = await call("app", { method: "GET" });
  assert.equal(ok.android_url, "https://expo.dev/artifacts/eas/abc.apk");
  assert.equal(ok.android_version, "0.2.0");
  tables.gestion_jd_mi_config = [{ id: "mi_jd", data: { apk_url: "https://expo.dev/artifacts/eas/abc.apk", apk_version: "nueva" } }];
  assert.equal((await call("app", { method: "GET" })).android_version, null);
  tables.gestion_jd_mi_config = [{ id: "mi_jd", data: { apk_url: "http://inseguro/app.apk" } }];
  const bad = await call("app", { method: "GET" });
  assert.equal(bad.android_url, null);
});
