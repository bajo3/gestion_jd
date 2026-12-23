// GET /api/mi/app -> datos publicos (sin sesion).
// Los usa public/mi-jd.html (boton de descarga) y la app cuando se entra sin cuenta: WhatsApp,
// sucursales y que precio mostrar. Lo mismo que ya esta en el catalogo publico, nada de clientes.
import { agencyConfig, handler } from "./lib.js";

export default handler(["GET"], async (_request, response) => {
  const { apk_url, apk_version, ...config } = await agencyConfig();
  response.setHeader("Cache-Control", "public, max-age=60, s-maxage=120");
  response.status(200).json({ ok: true, android_url: apk_url || null, android_version: (apk_url && apk_version) || null, config });
});
