// POST /api/mi/solicitudes { tipo, vehicle_id?, price_list_id?, mensaje, kilometros, fotos[], datos? }
// datos solo para "consignacion": { marca, modelo, version, anio, km, color, combustible, caja, precio, moneda }
import { HttpError, assertOwnsVehicle, body, db, enc, handler, int, requireClient, soldUnitIds, text, uploadPhoto } from "./lib.js";

const TIPOS = ["postventa", "reclamo", "tasacion", "consulta_unidad", "consignacion"];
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

export default handler(["POST"], async (request) => {
  const { clientId } = await requireClient(request);
  const input = body(request);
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
  if (!["consulta_unidad", "tasacion", "consignacion"].includes(tipo) && !mensaje) throw new HttpError(400, "Contanos tu consulta.");

  // Una consulta abierta por unidad alcanza.
  if (tipo === "consulta_unidad") {
    const open = await db(`gestion_jd_client_requests?client_id=eq.${enc(clientId)}&price_list_id=eq.${enc(priceListId)}&estado=in.(nueva,en_curso)&select=id`);
    if (open?.length) return { request: open[0], duplicate: true };
  }

  const datos = tipo === "consignacion" ? consignmentData(input.datos) : null;

  const fotosIn = Array.isArray(input.fotos) ? input.fotos.slice(0, MAX_FOTOS) : [];
  if (tipo === "consignacion" && fotosIn.length < MIN_FOTOS_CONSIGNACION) {
    throw new HttpError(400, `Sumá al menos ${MIN_FOTOS_CONSIGNACION} fotos del auto.`);
  }
  const fotos = [];
  for (const foto of fotosIn) fotos.push(await uploadPhoto(clientId, foto));

  const rows = await db("gestion_jd_client_requests", {
    method: "POST",
    prefer: "return=representation",
    body: {
      client_id: clientId,
      vehicle_id: vehicleId,
      price_list_id: priceListId,
      tipo,
      mensaje: mensaje || null,
      kilometros: int(input.kilometros),
      fotos,
      // Solo se manda si hay: asi las demas solicitudes no dependen de la columna nueva.
      ...(datos ? { datos } : {}),
    },
  });
  const row = rows?.[0];
  return { request: row ? { id: row.id, tipo: row.tipo, estado: row.estado, created_at: row.created_at } : null };
});
