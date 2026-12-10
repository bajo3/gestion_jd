// GET /api/mi/catalogo -> unidades publicas (sin sesion: el catalogo es publico).
// Las unidades marcadas como vendidas en la lista de precios no se muestran.
import { db, handler, soldUnitIds } from "./lib.js";

export default handler(["GET"], async (_request, response) => {
  const [items, sold] = await Promise.all([
    db("gestion_jd_catalogo?select=*&order=brand.asc,sort_order.asc"),
    soldUnitIds(),
  ]);
  response.setHeader("Cache-Control", "public, max-age=60, s-maxage=300");
  response.status(200).json({ ok: true, items: (items || []).filter((item) => !sold.has(item.id)) });
});
