// POST /api/mi/solicitudes { tipo, vehicle_id?, price_list_id?, mensaje, kilometros, fotos[], datos? }
// POST /api/mi/solicitudes { request_id, mensaje } -> contesta dentro de una solicitud ya hecha.
// datos para "consignacion": { marca, modelo, version, anio, km, color, combustible, caja, precio, moneda }
// y para "problema" (boton Reportar un problema, beta): { seccion, plataforma, sistema, modelo, version_app, build }
import { HttpError, assertOwnsVehicle, body, db, enc, handler, int, removePhotos, requireClient, soldUnitIds, text, uploadPhoto } from "./lib.js";

const TIPOS = ["postventa", "reclamo", "tasacion", "consulta_unidad", "consignacion", "problema"];
const MIN_FOTOS_CONSIGNACION = 3;

/** Datos del auto para dejarlo en consignacion (todo texto corto o numero). */
function consignmentData(input) {
  const raw = input && typeof input === "object" ? input : {};
  const datos = {
    marca: text(raw.marca, 40),
    modelo: text(raw.modelo, 60),
    version: text(raw.version, 80) || null,
    anio: int(raw.anio),
    km: int(raw.km),
    color: text(raw.color, 40) || null,
    combustible: text(raw.combustible, 30) || null,
    caja: text(raw.caja, 30) || null,
    precio: int(raw.precio),
    moneda: raw.moneda === "ARS" ? "ARS" : "USD",
  };
  if (!datos.marca || !datos.modelo) throw new HttpError(400, "Completá marca y modelo.");
  const year = new Date().getFullYear() + 1;
  if (!datos.anio || datos.anio < 1950 || datos.anio > year) throw new HttpError(400, "Revisá el año del auto.");
  if (datos.km === null || datos.km < 0 || datos.km > 2000000) throw new HttpError(400, "Revisá los kilómetros.");
  if (!datos.precio || datos.precio <= 0) throw new HttpError(400, "Indicá cuánto pedís por el auto.");
  return datos;
}
const MAX_FOTOS = 6;

/** Donde paso y en que telefono: lo manda la app sola con el reporte de un problema. */
function problemData(input) {
  const raw = input && typeof input === "object" ? input : {};
  return {
    seccion: text(raw.seccion, 40) || null,
    plataforma: ["ios", "android", "web"].includes(raw.plataforma) ? raw.plataforma : null,
    sistema: text(raw.sistema, 40) || null,
    modelo: text(raw.modelo, 60) || null,
    version_app: text(raw.version_app, 20) || null,
    build: text(raw.build, 20) || null,
  };
}

/** "Android 14 · Samsung SM-A515F · Mi JD 1.0.0 (3) · Catálogo" */
function problemLine(datos) {
  const app = datos.version_app ? `Mi JD ${datos.version_app}${datos.build ? ` (${datos.build})` : ""}` : "";
  return [datos.sistema, datos.modelo, app, datos.seccion].filter(Boolean).join(" · ");
}

const MAX_HILO = 60;

/**
 * El cliente contesta (o agrega algo) en una solicitud suya. La conversacion vieja se guarda en
 * datos.hilo = [{ de: "agencia" | "cliente", texto, at }]: la respuesta que habia pasa ahi, queda
 * respuesta = null y la solicitud vuelve a "nueva" para que la vea el vendedor.
 */
async function reply(clientId, requestId, input) {
  const texto = text(input.mensaje, 2000);
  if (!texto) throw new HttpError(400, "Escribí tu respuesta.");
  const where = `gestion_jd_client_requests?id=eq.${enc(requestId)}&client_id=eq.${enc(clientId)}`;
  // El PATCH solo entra si nadie toco la solicitud en el medio (el vendedor puede estar
  // respondiendo justo ahora); si paso, se arma de nuevo con lo ultimo.
  for (let attempt = 0; attempt < 3; attempt += 1) {
    const rows = await db(`${where}&select=id,estado,respuesta,datos,updated_at`);
    const row = rows?.[0];
    if (!row) throw new HttpError(404, "No encontramos esa consulta.");
    const datos = row.datos && typeof row.datos === "object" ? row.datos : {};
    const hilo = Array.isArray(datos.hilo) ? datos.hilo : [];
    if (hilo.length >= MAX_HILO) throw new HttpError(400, "Esta conversación ya es muy larga. Mandanos una consulta nueva.");
    const now = new Date().toISOString();
    const next = [
      ...hilo,
      ...(row.respuesta ? [{ de: "agencia", texto: row.respuesta, at: row.updated_at }] : []),
      { de: "cliente", texto, at: now },
    ];
    const updated = await db(`${where}&updated_at=eq.${enc(row.updated_at)}`, {
      method: "PATCH",
      prefer: "return=representation",
      body: { datos: { ...datos, hilo: next }, respuesta: null, estado: "nueva", updated_at: now },
    });
    if (updated?.length) return { request: { id: row.id, estado: "nueva", updated_at: now } };
  }
  throw new HttpError(409, "Justo te están respondiendo. Actualizá y probá de nuevo.");
}

export default handler(["POST"], async (request) => {
  const { clientId } = await requireClient(request);
  const input = body(request);
  const requestId = text(input.request_id, 60);
  if (requestId) return reply(clientId, requestId, input);

  const tipo = input.tipo;
  if (!TIPOS.includes(tipo)) throw new HttpError(400, "Tipo de consulta invalido.");

  const vehicleId = text(input.vehicle_id, 60) || null;
  await assertOwnsVehicle(clientId, vehicleId);
  const priceListId = text(input.price_list_id, 60) || null;
  if (tipo === "consulta_unidad") {
    if (!priceListId) throw new HttpError(400, "Falta la unidad.");
    const [found, sold] = await Promise.all([db(`gestion_jd_catalogo?id=eq.${enc(priceListId)}&select=id`), soldUnitIds()]);
    if (!found?.length || sold.has(priceListId)) throw new HttpError(404, "Esa unidad ya no esta publicada.");
  }

  const mensaje = text(input.mensaje, 2000);
  if (!["consulta_unidad", "tasacion", "consignacion"].includes(tipo) && !mensaje) {
    throw new HttpError(400, tipo === "problema" ? "Contanos qué pasó." : "Contanos tu consulta.");
  }

  // Una consulta abierta por unidad alcanza. Si trae mensaje (p. ej. pide una visita), se suma a esa
  // consulta y vuelve a "nueva" para que el vendedor la vea.
  if (tipo === "consulta_unidad") {
    const open = await db(`gestion_jd_client_requests?client_id=eq.${enc(clientId)}&price_list_id=eq.${enc(priceListId)}&estado=in.(nueva,en_curso)&select=id,mensaje`);
    if (open?.length) {
      if (!mensaje) return { request: { id: open[0].id }, duplicate: true };
      const joined = [open[0].mensaje, mensaje].filter(Boolean).join("\n\n").slice(0, 4000);
      const updated = await db(`gestion_jd_client_requests?id=eq.${enc(open[0].id)}`, {
        method: "PATCH",
        prefer: "return=representation",
        body: { mensaje: joined, estado: "nueva", updated_at: new Date().toISOString() },
      });
      return { request: updated?.[0] ?? { id: open[0].id }, duplicate: true, updated: true };
    }
  }

  const datos = tipo === "consignacion" ? consignmentData(input.datos) : tipo === "problema" ? problemData(input.datos) : null;

  const fotosIn = Array.isArray(input.fotos) ? input.fotos.slice(0, MAX_FOTOS) : [];
  if (tipo === "consignacion" && fotosIn.length < MIN_FOTOS_CONSIGNACION) {
    throw new HttpError(400, `Sumá al menos ${MIN_FOTOS_CONSIGNACION} fotos del auto.`);
  }
  // En paralelo; si alguna falla (o falla el alta), se borran las que si subieron.
  const uploads = await Promise.allSettled(fotosIn.map((foto) => uploadPhoto(clientId, foto)));
  const fotos = uploads.filter((u) => u.status === "fulfilled").map((u) => u.value);
  const failed = uploads.find((u) => u.status === "rejected");
  if (failed) {
    await removePhotos(fotos);
    throw failed.reason;
  }

  const row0 = {
    client_id: clientId,
    vehicle_id: vehicleId,
    price_list_id: priceListId,
    tipo,
    mensaje: mensaje || null,
    kilometros: int(input.kilometros),
    fotos,
    // Solo se manda si hay: asi las demas solicitudes no dependen de la columna nueva.
    ...(datos ? { datos } : {}),
  };
  const insert = (row) => db("gestion_jd_client_requests", { method: "POST", prefer: "return=representation", body: row });

  let rows;
  try {
    try {
      rows = await insert(row0);
    } catch (err) {
      // Sin la migracion 20261210b la base no conoce el tipo "problema": el reporte no se pierde,
      // entra como consulta con el aviso y el telefono en el texto.
      if (tipo !== "problema" || !String(err.detail ?? "").includes("tipo_check")) throw err;
      const extra = problemLine(datos);
      rows = await insert({
        ...row0,
        tipo: "postventa",
        mensaje: [`[Problema con la app] ${mensaje}`, extra].filter(Boolean).join("\n\n").slice(0, 4000),
      });
    }
  } catch (err) {
    await removePhotos(fotos);
    throw err;
  }
  const row = rows?.[0];
  return { request: row ? { id: row.id, tipo: row.tipo, estado: row.estado, created_at: row.created_at } : null };
});
