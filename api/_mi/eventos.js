// POST /api/mi/eventos { eventos: [{ e, ref?, t? }] }
// Uso de la app para el CRM (MI-JD > Uso): pantallas, unidades vistas, busquedas y botones de
// contacto. La app los junta y los manda de a tandas.
import { body, db, handler, isMissingSchema, requireClient, text } from "./lib.js";

export const EVENTOS = ["abrir", "pantalla", "unidad", "busqueda", "whatsapp", "compartir", "llamar"];
const MAX = 50;

export default handler(["POST"], async (request) => {
  const { clientId } = await requireClient(request);
  const input = body(request);
  const plataforma = ["ios", "android", "web"].includes(input.plataforma) ? input.plataforma : null;
  const now = Date.now();
  const rows = (Array.isArray(input.eventos) ? input.eventos : [])
    .slice(0, MAX)
    .map((ev) => (ev && typeof ev === "object" ? ev : {}))
    .filter((ev) => EVENTOS.includes(ev.e))
    .map((ev) => {
      const t = Date.parse(ev.t);
      // La hora del telefono solo si es razonable (ultimas 48 h); si no, la del servidor.
      const when = Number.isFinite(t) && t <= now + 60000 && t >= now - 172800000 ? new Date(t) : new Date(now);
      return { client_id: clientId, evento: ev.e, ref: text(ev.ref, 120) || null, plataforma, created_at: when.toISOString() };
    });
  if (!rows.length) return { saved: 0 };
  try {
    await db("gestion_jd_app_events", { method: "POST", prefer: "return=minimal", body: rows });
  } catch (err) {
    if (!isMissingSchema(err)) throw err;
    return { saved: 0 };
  }
  return { saved: rows.length };
});
