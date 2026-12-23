// POST /api/mi/aviso { request_id }
// Lo llama el CRM despues de responder una solicitud: manda un push al cliente dueno.
// No lleva sesion (el CRM no tiene usuarios), pero solo puede avisar al dueno de una solicitud
// que tiene respuesta, con un texto fijo, dentro de los 10 minutos y UNA vez por respuesta:
// aviso_hash guarda la huella de la ultima respuesta avisada (migracion 20261209f) y se marca
// antes de mandar, con un PATCH condicional, asi dos llamadas a la vez no mandan dos pushes.
// Sin esa migracion el aviso sale igual (como antes), sin loguear error y sin reintentar el PATCH
// en cada llamada: se vuelve a probar cada 10 minutos por si la columna ya se agrego.
import { createHash } from "node:crypto";
import { HttpError, body, db, enc, handler, isMissingSchema, sendPush, text } from "./lib.js";

const RETRY_MS = 10 * 60000;
let sinColumnaHasta = 0;
const faltaColumna = (err) => isMissingSchema(err) && /aviso_hash/.test(String(err?.detail ?? ""));

export function resetAvisoHashCheck() {
  sinColumnaHasta = 0;
}

const LABELS = {
  postventa: "tu consulta",
  reclamo: "tu reclamo",
  tasacion: "tu pedido de tasación",
  consulta_unidad: "tu consulta",
  consignacion: "tu auto en consignación",
  problema: "tu reporte",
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
  const rows = await db(`gestion_jd_client_requests?id=eq.${enc(id)}&select=id,client_id,tipo,estado,price_list_id,respuesta,datos,updated_at`);
  const row = rows?.[0];
  if (!row || !row.respuesta) throw new HttpError(404, "La solicitud no tiene respuesta.");
  if (Date.now() - new Date(row.updated_at).getTime() > 10 * 60000) return { sent: 0 };
  // Con ida y vuelta, el mismo texto ("Dale") en otra vuelta es una respuesta nueva.
  const turno = Array.isArray(row.datos?.hilo) ? `${row.datos.hilo.length}:` : "";
  const hash = createHash("sha256").update(`${row.id}:${turno}${row.respuesta}`).digest("hex").slice(0, 32);
  if (Date.now() >= sinColumnaHasta) {
    try {
      const claimed = await db(`gestion_jd_client_requests?id=eq.${enc(id)}&or=(aviso_hash.is.null,aviso_hash.neq.${hash})`, {
        method: "PATCH",
        prefer: "return=representation",
        body: { aviso_hash: hash },
        quiet: faltaColumna,
      });
      if (!claimed?.length) return { sent: 0, already: true };
    } catch (err) {
      if (!faltaColumna(err)) throw err;
      sinColumnaHasta = Date.now() + RETRY_MS;
    }
  }
  const sent = await sendPush(row.client_id, {
    title: "Jesús Díaz Automotores",
    body: message(row),
    data: { screen: "consultas", requestId: row.id },
  });
  return { sent };
});
