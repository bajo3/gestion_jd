// GET /api/mi/catalogo -> unidades publicas (sin sesion: el catalogo es publico).
import { db, handler } from "./lib.js";

export default handler(["GET"], async (_request, response) => {
  const items = await db("gestion_jd_catalogo?select=*&order=brand.asc,sort_order.asc");
  response.setHeader("Cache-Control", "public, max-age=60, s-maxage=300");
  response.status(200).json({ ok: true, items: items || [] });
});
