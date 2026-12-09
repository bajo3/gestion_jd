// POST /api/mi/aviso { request_id }
// Lo llama el CRM despues de responder una solicitud: manda un push al cliente dueno.
// No lleva sesion (el CRM no tiene usuarios), pero solo puede avisar al dueno de una solicitud
// que tiene respuesta, con un texto fijo, y una vez por respuesta nueva (ventana de 10 minutos).
import { HttpError, body, db, enc, handler, sendPush, text } from "./lib.js";

const LABELS = {
  postventa: "tu consulta",
  reclamo: "tu reclamo",
  tasacion: "tu pedido de tasación",
  consulta_unidad: "tu consulta",
  consignacion: "tu auto en consignación",
};

function message(row) {
  if (row.tipo === "consignacion" && row.price_list_id && row.estado === "resuelta") {
    return "¡Tu auto ya está publicado en el catálogo de Mi JD!";
  }
  return `Te respondimos ${LABELS[row.tipo] || "tu consulta"}.`;
}

export default handler(["POST"], async (request) => {
  const id = text(body(request).request_id, 60);
  if (!id) throw new HttpError(400, "Falta la solicitud.");
  const rows = await db(`gestion_jd_client_requests?id=eq.${enc(id)}&select=id,client_id,tipo,estado,price_list_id,respuesta,updated_at`);
  const row = rows?.[0];
  if (!row || !row.respuesta) throw new HttpError(404, "La solicitud no tiene respuesta.");
  if (Date.now() - new Date(row.updated_at).getTime() > 10 * 60000) return { sent: 0 };
  const sent = await sendPush(row.client_id, {
    title: "Jesús Díaz Automotores",
    body: message(row),
    data: { screen: "consultas", requestId: row.id },
  });
  return { sent };
});
