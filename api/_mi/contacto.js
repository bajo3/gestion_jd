// POST /api/mi/contacto { nombre, telefono, mensaje?, price_list_id?, web? }
// Consulta de alguien sin cuenta (app sin ingresar o link compartido de una unidad). No es cliente
// todavia, asi que entra como lead "Sin contactar" en el CRM, con origen mi_jd.
// Es publico: "web" es un campo trampa que una persona no ve, y hay tope por IP y por hora.
import { intakeLeads } from "../lead-intake.js";
import { itemTitle } from "./unidades.js";
import { HttpError, body, db, enc, handler, soldUnitIds, text } from "./lib.js";

const SOURCE = "mi_jd";
const STATUS_NEW = "⏳ Sin contactar";
const IP_MAX = 5;
const IP_WINDOW = 10 * 60000;
const HOUR_MAX = 40;
const DUPLICATE_DAYS = 30;

const hits = new Map();
export function resetContactLimit() {
  hits.clear();
}

function checkIp(request) {
  const ip = String(request.headers?.["x-forwarded-for"] || request.headers?.["x-real-ip"] || "").split(",")[0].trim();
  if (!ip) return;
  const now = Date.now();
  const recent = (hits.get(ip) || []).filter((t) => now - t < IP_WINDOW);
  if (recent.length >= IP_MAX) throw new HttpError(429, "Ya nos mandaste varias consultas. Esperá unos minutos y probá de nuevo.");
  if (hits.size > 5000) hits.clear();
  hits.set(ip, [...recent, now]);
}

const tail = (phone) => String(phone ?? "").replace(/\D/g, "").slice(-10);

export default handler(["POST"], async (request) => {
  const input = body(request);
  if (text(input.web, 200)) return {};

  const nombre = text(input.nombre, 80).replace(/\s+/g, " ");
  const telefono = text(input.telefono, 40);
  const mensaje = text(input.mensaje, 1000);
  const priceListId = text(input.price_list_id, 60);
  if ((nombre.match(/\p{L}/gu) || []).length < 2) throw new HttpError(400, "Decinos tu nombre.");
  const digits = telefono.replace(/\D/g, "");
  if (digits.length < 8 || digits.length > 15) throw new HttpError(400, "Revisá el teléfono: poné también la característica.");

  let auto = "";
  if (priceListId) {
    const [found, sold] = await Promise.all([db(`gestion_jd_catalogo?id=eq.${enc(priceListId)}&select=id,brand,unit,version,year_label`), soldUnitIds()]);
    if (!found?.length || sold.has(priceListId)) throw new HttpError(404, "Esa unidad ya no está publicada.");
    auto = itemTitle(found[0]);
  }
  if (!auto && !mensaje) throw new HttpError(400, "Contanos qué estás buscando.");
  checkIp(request);

  const since = new Date(Date.now() - DUPLICATE_DAYS * 86400000).toISOString();
  const recent = await db(`meli_leads?select=lead_key,source,phone,item_title,lead_text,raw_json,date_created&date_created=gte.${enc(since)}`);
  const lastHour = Date.now() - 3600000;
  if ((recent || []).filter((row) => row.source === SOURCE && Date.parse(row.date_created) > lastHour).length >= HOUR_MAX) {
    throw new HttpError(429, "Estamos recibiendo muchas consultas. Probá de nuevo en un rato.");
  }

  // La misma persona por el mismo auto dentro del mes ya esta cargada: se suma lo que escribio y
  // vuelve a "Sin contactar", asi no se pierde ni aparece dos veces.
  const same = (recent || []).find((row) => tail(row.phone) === tail(telefono) && String(row.item_title ?? "").toLowerCase() === auto.toLowerCase());
  if (same) {
    if (!mensaje || String(same.lead_text ?? "").includes(mensaje)) return { duplicate: true };
    const joined = [same.lead_text, mensaje].filter(Boolean).join("\n\n").slice(0, 4000);
    await db(`meli_leads?lead_key=eq.${enc(same.lead_key)}`, {
      method: "PATCH",
      body: { lead_text: joined, status: STATUS_NEW, raw_json: { ...(same.raw_json || {}), notas: [same.raw_json?.notas, mensaje].filter(Boolean).join("\n\n").slice(0, 4000) } },
    });
    return { duplicate: true };
  }

  const result = await intakeLeads({ name: nombre, phone: telefono, car: auto, source: SOURCE, text: mensaje || "Quiere que lo contacten por esta unidad." });
  if (!result.ok) throw new HttpError(502, "No pudimos mandar tu consulta. Probá de nuevo en un rato.");
  return {};
});
