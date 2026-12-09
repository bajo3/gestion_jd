// POST /api/mi/favoritos { price_list_id }  /  DELETE /api/favoritos?price_list_id=...
import { HttpError, body, db, enc, handler, requireClient, text } from "./lib.js";

export default handler(["POST", "DELETE"], async (request) => {
  const { clientId } = await requireClient(request);
  const id = text(request.method === "DELETE" ? request.query?.price_list_id : body(request).price_list_id, 60);
  if (!id) throw new HttpError(400, "Falta la unidad.");

  if (request.method === "DELETE") {
    await db(`gestion_jd_favorites?client_id=eq.${enc(clientId)}&price_list_id=eq.${enc(id)}`, { method: "DELETE" });
    return {};
  }
  const items = await db(`gestion_jd_catalogo?id=eq.${enc(id)}&select=cash_price,list_price`);
  if (!items?.length) throw new HttpError(404, "Esa unidad ya no esta publicada.");
  await db("gestion_jd_favorites?on_conflict=client_id,price_list_id", {
    method: "POST",
    prefer: "resolution=ignore-duplicates",
    body: { client_id: clientId, price_list_id: id, precio_al_guardar: items[0].cash_price ?? items[0].list_price ?? null },
  });
  return {};
});
