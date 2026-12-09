// POST /api/mi/solicitudes { tipo, vehicle_id?, price_list_id?, mensaje, kilometros, fotos[] }
import { HttpError, assertOwnsVehicle, body, db, enc, handler, int, requireClient, text, uploadPhoto } from "./lib.js";

const TIPOS = ["postventa", "reclamo", "tasacion", "consulta_unidad"];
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
    const found = await db(`gestion_jd_catalogo?id=eq.${enc(priceListId)}&select=id`);
    if (!found?.length) throw new HttpError(404, "Esa unidad ya no esta publicada.");
  }

  const mensaje = text(input.mensaje, 2000);
  if (tipo !== "consulta_unidad" && tipo !== "tasacion" && !mensaje) throw new HttpError(400, "Contanos tu consulta.");

  // Una consulta abierta por unidad alcanza.
  if (tipo === "consulta_unidad") {
    const open = await db(`gestion_jd_client_requests?client_id=eq.${enc(clientId)}&price_list_id=eq.${enc(priceListId)}&estado=in.(nueva,en_curso)&select=id`);
    if (open?.length) return { request: open[0], duplicate: true };
  }

  const fotosIn = Array.isArray(input.fotos) ? input.fotos.slice(0, MAX_FOTOS) : [];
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
    },
  });
  const row = rows?.[0];
  return { request: row ? { id: row.id, tipo: row.tipo, estado: row.estado, created_at: row.created_at } : null };
});
