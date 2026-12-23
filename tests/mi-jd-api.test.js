// Pruebas de los endpoints de Mi JD con un Supabase falso en memoria.
// node --test tests/
import { test, beforeEach } from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";

process.env.SUPABASE_URL = "http://fake";
process.env.SUPABASE_SERVICE_ROLE_KEY = "service";
process.env.MI_JD_SESSION_SECRET = "secret-de-prueba";

const { default: route } = await import("../api/mi/[action].js");
const { setTransportForTests } = await import("../api/_mi/mail.js");
const { resetContactLimit } = await import("../api/_mi/contacto.js");
const { priceDropNotices, searchNotices, matchesSearch } = await import("../api/_mi/avisos.js");

let tables;
/** Bucket falso: path -> updated_at. */
let storage = new Map();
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
    gestion_jd_saved_searches: [],
    gestion_jd_app_errors: [],
    gestion_jd_app_events: [],
    meli_leads: [],
  };
  storage = new Map();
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
  if (u.pathname.startsWith("/storage/v1/object/list/")) {
    const { prefix, search } = JSON.parse(init.body);
    return json([...storage].filter(([path]) => path.startsWith(`${prefix}/${search}`)).map(([path, updated_at]) => ({ name: path.slice(prefix.length + 1), updated_at })));
  }
  if (u.pathname.startsWith("/storage/v1/object/sign/")) {
    return json(JSON.parse(init.body).paths.map((path) => (storage.has(path) ? { path, signedURL: `/object/sign/${path}?token=t` } : { path, signedURL: null, error: "not found" })));
  }
  if (u.pathname === "/storage/v1/object/vehicle-files" && init.method === "DELETE") {
    for (const path of JSON.parse(init.body).prefixes) storage.delete(path);
    return json([]);
  }
  if (u.pathname.startsWith("/storage/v1/object/vehicle-files/")) {
    storage.set(u.pathname.replace("/storage/v1/object/vehicle-files/", ""), "2026-12-23T10:00:00Z");
    return json({});
  }
  const table = u.pathname.replace("/rest/v1/", "");
  const rows = tables[table];
  if (!rows) return json({ code: "42P01", message: `relation "public.${table}" does not exist` }, 404);
  const params = [...u.searchParams.entries()];
  const method = init.method || "GET";
  if (method === "GET") return json(rows.filter((r) => match(r, params)));
  if (method === "PATCH") {
    const patch = JSON.parse(init.body);
    // Base sin la migracion 20261209f: PostgREST no conoce la columna aviso_hash.
    if (table === "gestion_jd_client_requests" && globalThis.__sinAvisoHash && "aviso_hash" in patch) {
      globalThis.__patchesAvisoHash = (globalThis.__patchesAvisoHash ?? 0) + 1;
      return json({ code: "PGRST204", details: null, hint: null, message: "Could not find the 'aviso_hash' column of 'gestion_jd_client_requests' in the schema cache" }, 400);
    }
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
    const created = (Array.isArray(input) ? input : [input]).map((one, i) => ({ id: `id-${rows.length + i + 1}`, estado: "nueva", created_at: new Date().toISOString(), ...one }));
    rows.push(...created);
    return json(created, 201);
  }
  return json({}, 405);
};

async function call(action, { method = "POST", body, token, query = {}, headers = {} } = {}) {
  const request = { method, body, query: { action, ...query }, headers: { ...headers, ...(token ? { authorization: `Bearer ${token}` } : {}) } };
  let status = 200;
  let payload;
  const response = {
    headersSent: false,
    setHeader() {},
    status(code) { status = code; return this; },
    json(data) { payload = data; this.headersSent = true; return this; },
    send(html) { payload = { html }; this.headersSent = true; return this; },
  };
  await route(request, response);
  return { status, ...payload };
}

beforeEach(() => {
  seed();
  resetContactLimit();
});
const session = async () => (await call("activar", { body: { dni: "30123456", code: "123456", password: "clave123" } })).token;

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

test("sin la columna aviso_hash el aviso sale igual, sin loguear error ni reintentar el PATCH", async () => {
  const { resetAvisoHashCheck } = await import("../api/_mi/aviso.js");
  resetAvisoHashCheck();
  globalThis.__sinAvisoHash = true;
  globalThis.__patchesAvisoHash = 0;
  const errores = [];
  const original = console.error;
  console.error = (...args) => errores.push(args.join(" "));
  try {
    tables.gestion_jd_client_requests.push({ id: "r2", client_id: CLIENT, tipo: "postventa", estado: "en_curso", respuesta: "Listo.", updated_at: new Date().toISOString() });
    const first = await call("aviso", { body: { request_id: "r2" } });
    assert.equal(first.status, 200);
    assert.notEqual(first.already, true);
    const second = await call("aviso", { body: { request_id: "r2" } });
    assert.equal(second.status, 200);
    assert.equal(globalThis.__patchesAvisoHash, 1);
    assert.deepEqual(errores.filter((e) => e.includes("aviso_hash")), []);
  } finally {
    console.error = original;
    globalThis.__sinAvisoHash = false;
    resetAvisoHashCheck();
  }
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

test("recuperar la contrasena manda un codigo por mail que sirve en activar", async () => {
  const sent = [];
  setTransportForTests({ sendMail: async (m) => sent.push(m) });
  process.env.SMTP_USER = "agencia@example.com";
  process.env.SMTP_PASS = "app-password";
  try {
    // Cuenta sin activar: no se toca el codigo de la agencia.
    const before = tables.gestion_jd_client_accounts[0].activation_code_hash;
    await call("recuperar", { body: { dni: "30123456" } });
    assert.equal(tables.gestion_jd_client_accounts[0].activation_code_hash, before);
    assert.equal(sent.length, 0);

    await call("activar", { body: { dni: "30123456", code: "123456", password: "clave123" } });
    tables.gestion_jd_clients[0].email = "juan@example.com";
    const unknown = await call("recuperar", { body: { dni: "11111111" } });
    assert.equal(unknown.status, 200); // mismo resultado aunque el DNI no exista
    const r = await call("recuperar", { body: { dni: "30.123.456" } });
    assert.equal(r.status, 200);
    assert.equal(sent.length, 1);
    assert.equal(sent[0].to, "juan@example.com");
    const code = sent[0].subject.match(/(\d{6})/)[1];
    // Pedirlo de nuevo enseguida no manda otro.
    await call("recuperar", { body: { dni: "30123456" } });
    assert.equal(sent.length, 1);
    const ok = await call("activar", { body: { dni: "30123456", code, password: "nueva123" } });
    assert.equal(ok.status, 200);
    const login = await call("login", { body: { dni: "30123456", password: "nueva123" } });
    assert.equal(login.status, 200);
  } finally {
    delete process.env.SMTP_USER;
    delete process.env.SMTP_PASS;
  }
  const off = await call("recuperar", { body: { dni: "30123456" } });
  assert.equal(off.status, 503);
});

test("las fallas de la app se agrupan y no rompen si falta la tabla", async () => {
  const e = { mensaje: "TypeError: x is undefined", detalle: "TypeError: x is undefined\n at Catalogo (catalogo.js:10)", version_app: "0.2.0", plataforma: "android" };
  assert.equal((await call("error", { body: e })).status, 200);
  assert.equal((await call("error", { body: e })).status, 200);
  assert.equal(tables.gestion_jd_app_errors.length, 1);
  assert.equal(tables.gestion_jd_app_errors[0].veces, 2);
  delete tables.gestion_jd_app_errors;
  assert.equal((await call("error", { body: e })).status, 200);
});

test("eventos de uso: solo los conocidos y con la sesion", async () => {
  const { token } = await call("activar", { body: { dni: "30123456", code: "123456", password: "clave123" } });
  const r = await call("eventos", { token, body: { plataforma: "ios", eventos: [{ e: "unidad", ref: "p1" }, { e: "hackear" }, { e: "busqueda", ref: "hilux" }] } });
  assert.equal(r.saved, 2);
  assert.deepEqual(tables.gestion_jd_app_events.map((x) => x.evento), ["unidad", "busqueda"]);
  assert.equal(tables.gestion_jd_app_events[0].client_id, CLIENT);
  assert.equal((await call("eventos", { body: { eventos: [{ e: "abrir" }] } })).status, 401);
});

test("busquedas guardadas: alta, duplicado, me y baja", async () => {
  const { token } = await call("activar", { body: { dni: "30123456", code: "123456", password: "clave123" } });
  const a = await call("busquedas", { token, body: { texto: " Hilux  SRV ", marca: "TOYOTA" } });
  assert.equal(a.status, 200);
  assert.equal(a.busqueda.texto, "Hilux SRV");
  const dup = await call("busquedas", { token, body: { texto: "hilux srv", marca: "TOYOTA" } });
  assert.equal(dup.duplicate, true);
  const me = await call("me", { method: "GET", token });
  assert.equal(me.busquedas.length, 1);
  await call("busquedas", { method: "DELETE", token, query: { id: a.busqueda.id } });
  assert.equal(tables.gestion_jd_saved_searches.length, 0);
});

test("avisos: baja de precio de favoritos y unidades nuevas para busquedas", () => {
  const items = [
    { id: "p1", brand: "TOYOTA", unit: "Hilux", version: "SRV 4x4", year_label: "2022", cash_price: 30000, currency: "USD", created_at: "2026-12-10T12:00:00Z" },
    { id: "p2", brand: "FIAT", unit: "Cronos", cash_price: 15000, currency: "USD", created_at: "2026-12-01T12:00:00Z" },
  ];
  const { notices, updates } = priceDropNotices([
    { client_id: "c1", price_list_id: "p1", precio_al_guardar: 32000, precio_avisado: null },
    { client_id: "c2", price_list_id: "p2", precio_al_guardar: 15000, precio_avisado: null },
    { client_id: "c3", price_list_id: "p2", precio_al_guardar: 16000, precio_avisado: 14000 },
  ], items);
  assert.equal(notices.length, 1);
  assert.equal(notices[0].clientId, "c1");
  assert.match(notices[0].body, /US\$ 30\.000 \(antes US\$ 32\.000\)/);
  assert.deepEqual(updates.map((u) => [u.client_id, u.precio_avisado]), [["c1", 30000], ["c3", 15000]]);

  assert.equal(matchesSearch(items[0], { texto: "hilux srv", marca: "" }), true);
  assert.equal(matchesSearch(items[0], { texto: "hilux", marca: "FIAT" }), false);
  const found = searchNotices([
    { id: "s1", client_id: "c1", texto: "hilux", marca: "", avisado_hasta: "2026-12-09T00:00:00Z" },
    { id: "s2", client_id: "c2", texto: "cronos", marca: "", avisado_hasta: "2026-12-09T00:00:00Z" },
  ], items);
  assert.equal(found.length, 1);
  assert.deepEqual(found[0].data, { unit: "p1" });
});

test("app: sin sesion da la configuracion publica de la agencia", async () => {
  tables.gestion_jd_mi_config = [{ id: "mi_jd", data: { whatsapp: "549 2494 111222", precio_catalogo: "contado", apk_url: "https://x/a.apk", apk_version: "0.2.0", respuestas: [{ titulo: "interna" }] } }];
  const r = await call("app", { method: "GET" });
  assert.equal(r.android_url, "https://x/a.apk");
  assert.equal(r.config.whatsapp, "5492494111222");
  assert.equal(r.config.precio_catalogo, "contado");
  assert.equal("respuestas" in r.config, false);
});

test("contacto sin cuenta entra como lead y no se duplica", async () => {
  const datos = { nombre: "Ana Paz", telefono: "2494 55-5123", price_list_id: "p1", mensaje: "¿Toman usado?" };
  assert.equal((await call("contacto", { body: datos })).status, 200);
  assert.equal(tables.meli_leads.length, 1);
  const lead = tables.meli_leads[0];
  assert.equal(lead.source, "mi_jd");
  assert.equal(lead.item_title, "VW Gol");
  assert.equal(lead.status, "⏳ Sin contactar");
  assert.equal(lead.raw_json.notas, "¿Toman usado?");
  // Vuelve a escribir por el mismo auto: se suma al mismo lead y vuelve a la bandeja.
  lead.status = "✅ Contactado";
  const again = await call("contacto", { body: { ...datos, mensaje: "Tengo un Fiesta 2015" } });
  assert.equal(again.duplicate, true);
  assert.equal(tables.meli_leads.length, 1);
  assert.match(lead.lead_text, /usado\?\n\nTengo un Fiesta/);
  assert.equal(lead.status, "⏳ Sin contactar");
});

test("contacto valida, no acepta vendidas y corta el abuso", async () => {
  assert.equal((await call("contacto", { body: { nombre: "A", telefono: "2494555123", mensaje: "hola" } })).status, 400);
  assert.equal((await call("contacto", { body: { nombre: "Ana", telefono: "123", mensaje: "hola" } })).status, 400);
  assert.equal((await call("contacto", { body: { nombre: "Ana", telefono: "2494555123" } })).status, 400);
  assert.equal((await call("contacto", { body: { nombre: "Ana", telefono: "2494555123", price_list_id: "p2" } })).status, 404);
  // El campo trampa lo completan los bots: se les dice que si y no se guarda nada.
  assert.equal((await call("contacto", { body: { nombre: "Bot", telefono: "2494555123", mensaje: "x", web: "http://spam" } })).status, 200);
  assert.equal(tables.meli_leads.length, 0);
  const headers = { "x-forwarded-for": "1.2.3.4, 5.6.7.8" };
  const all = [];
  for (let i = 0; i < 6; i++) all.push((await call("contacto", { headers, body: { nombre: "Ana", telefono: `249455512${i}`, mensaje: `hola ${i}` } })).status);
  assert.deepEqual(all, [200, 200, 200, 200, 200, 429]);
});

test("contestar una solicitud guarda la conversacion y la vuelve a nueva", async () => {
  const token = await session();
  await call("solicitudes", { token, body: { tipo: "postventa", mensaje: "¿Cuándo toca el service?" } });
  const row = tables.gestion_jd_client_requests[0];
  Object.assign(row, { respuesta: "A los 10.000 km.", estado: "resuelta", updated_at: "2026-12-20T10:00:00+00:00", datos: null });
  const r = await call("solicitudes", { token, body: { request_id: row.id, mensaje: " Gracias, ¿me das turno? " } });
  assert.equal(r.status, 200);
  assert.equal(row.estado, "nueva");
  assert.equal(row.respuesta, null);
  assert.deepEqual(row.datos.hilo.map((m) => [m.de, m.texto]), [["agencia", "A los 10.000 km."], ["cliente", "Gracias, ¿me das turno?"]]);
  assert.equal(row.datos.hilo[0].at, "2026-12-20T10:00:00+00:00");
  // Sin respuesta en el medio tambien puede agregar algo, y se conservan los datos que ya habia.
  row.datos.marca = "Fiat";
  await call("solicitudes", { token, body: { request_id: row.id, mensaje: "Puedo el jueves" } });
  assert.equal(row.datos.hilo.length, 3);
  assert.equal(row.datos.marca, "Fiat");
  assert.equal((await call("solicitudes", { token, body: { request_id: row.id, mensaje: "  " } })).status, 400);
});

test("no puede contestar una solicitud ajena", async () => {
  const token = await session();
  tables.gestion_jd_client_requests.push({ id: "ajena", client_id: OTHER, tipo: "postventa", estado: "resuelta", respuesta: "x", datos: null, updated_at: "2026-12-20T10:00:00Z" });
  assert.equal((await call("solicitudes", { token, body: { request_id: "ajena", mensaje: "hola" } })).status, 404);
  assert.equal(tables.gestion_jd_client_requests[0].respuesta, "x");
});

test("si el vendedor responde justo antes, la contestacion no le pisa la respuesta", async () => {
  const token = await session();
  tables.gestion_jd_client_requests.push({ id: "q1", client_id: CLIENT, tipo: "postventa", estado: "nueva", respuesta: null, datos: null, updated_at: "2026-12-20T10:00:00Z" });
  const row = tables.gestion_jd_client_requests[0];
  const original = globalThis.fetch;
  let raced = false;
  globalThis.fetch = async (url, init = {}) => {
    if (!raced && init.method === "PATCH" && String(url).includes("client_requests")) {
      raced = true;
      Object.assign(row, { respuesta: "Pasá mañana.", estado: "resuelta", updated_at: "2026-12-20T10:05:00Z" });
    }
    return original(url, init);
  };
  try {
    assert.equal((await call("solicitudes", { token, body: { request_id: "q1", mensaje: "¿Hola?" } })).status, 200);
  } finally {
    globalThis.fetch = original;
  }
  assert.deepEqual(row.datos.hilo.map((m) => m.texto), ["Pasá mañana.", "¿Hola?"]);
});

test("foto del auto: se guarda una por auto, llega en me y se puede sacar", async () => {
  const token = await session();
  const foto = "data:image/jpeg;base64,/9j/AA==";
  assert.equal((await call("auto", { token, body: { vehicle_id: VEH2, foto } })).status, 403);
  assert.equal((await call("me", { method: "GET", token })).vehicles[0].photo_url, null);
  assert.equal((await call("auto", { token, body: { vehicle_id: VEH, foto } })).status, 200);
  await call("auto", { token, body: { vehicle_id: VEH, foto } });
  assert.deepEqual([...storage.keys()], [`mi-jd/${CLIENT}/auto-${VEH}.jpg`]);
  const me = await call("me", { method: "GET", token });
  assert.match(me.vehicles[0].photo_url, /auto-3333.*token=t$/);
  assert.match(me.vehicles[0].photo_key, new RegExp(`^${VEH}-\\d+$`));
  assert.equal((await call("auto", { token, body: { vehicle_id: VEH, foto: null } })).status, 200);
  assert.equal(storage.size, 0);
});

test("link compartido: muestra la unidad, escapa lo que venga de la planilla y no muestra vendidas", async () => {
  Object.assign(tables.gestion_jd_catalogo[0], { unit: 'Gol <img src=x onerror=alert(1)>', year_label: "2019", km_label: "78000", currency: "USD", cash_price: 12500, photos: ["https://f/1.jpg", "javascript:alert(1)"] });
  const ok = await call("ver", { method: "GET", query: { id: "p1" }, headers: { host: "gestion-jd.vercel.app" } });
  assert.equal(ok.status, 200);
  assert.match(ok.html, /US\$ 12\.500/);
  assert.match(ok.html, /78\.000 km/);
  assert.match(ok.html, /og:image" content="https:\/\/f\/1\.jpg"/);
  assert.match(ok.html, /mijd:\/\/unidad\/p1/);
  assert.match(ok.html, /og:url" content="https:\/\/gestion-jd\.vercel\.app\/u\/p1"/);
  assert.doesNotMatch(ok.html, /<img src=x|javascript:alert/);
  const sold = await call("ver", { method: "GET", query: { id: "p2" } });
  assert.equal(sold.status, 404);
  assert.match(sold.html, /ya no está publicado/);
  assert.equal((await call("ver", { method: "GET", query: { id: "../x" } })).status, 404);
});
