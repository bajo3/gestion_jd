// GET /api/mi/app -> datos publicos para instalar la app (sin sesion).
// Lo usa public/mi-jd.html (el link de activacion) para mostrar el boton de descarga.
import { agencyConfig, handler } from "./lib.js";

export default handler(["GET"], async (_request, response) => {
  const config = await agencyConfig();
  response.setHeader("Cache-Control", "public, max-age=60, s-maxage=120");
  response.status(200).json({ ok: true, android_url: config.apk_url || null, android_version: (config.apk_url && config.apk_version) || null });
});
