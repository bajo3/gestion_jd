// "Avisame cuando entre una Hilux".
// POST /api/mi/busquedas { texto, marca? } -> { busqueda }   DELETE /api/mi/busquedas?id=...
// El aviso lo manda la rutina diaria (api/_mi/avisos.js) cuando entra una unidad que coincide.
import { HttpError, body, db, enc, handler, isMissingSchema, requireClient, text } from "./lib.js";

const MAX_POR_CLIENTE = 10;
const FIELDS = "id,texto,marca,avisos,created_at";

export default handler(["POST", "DELETE"], async (request) => {
  const { clientId } = await requireClient(request);
  try {
    if (request.method === "DELETE") {
      const id = text(request.query?.id, 60);
      if (!id) throw new HttpError(400, "Falta la búsqueda.");
      await db(`gestion_jd_saved_searches?id=eq.${enc(id)}&client_id=eq.${enc(clientId)}`, { method: "DELETE" });
      return {};
    }

    const input = body(request);
    const texto = text(input.texto, 80).replace(/\s+/g, " ");
    const marca = text(input.marca, 40);
    if (!texto && !marca) throw new HttpError(400, "Escribí qué auto buscás.");

    const mine = await db(`gestion_jd_saved_searches?client_id=eq.${enc(clientId)}&select=${FIELDS}`);
    const same = (mine || []).find((s) => s.texto.toLowerCase() === texto.toLowerCase() && s.marca === marca);
    if (same) return { busqueda: same, duplicate: true };
    if ((mine || []).length >= MAX_POR_CLIENTE) throw new HttpError(400, `Podés guardar hasta ${MAX_POR_CLIENTE} búsquedas. Borrá alguna desde Cuenta.`);

    const rows = await db("gestion_jd_saved_searches", {
      method: "POST",
      prefer: "return=representation",
      body: { client_id: clientId, texto, marca },
    });
    const row = rows?.[0];
    return { busqueda: row ? { id: row.id, texto: row.texto, marca: row.marca, avisos: row.avisos ?? 0, created_at: row.created_at } : null };
  } catch (err) {
    if (isMissingSchema(err)) throw new HttpError(503, "Las búsquedas guardadas todavía no están disponibles.");
    throw err;
  }
});
