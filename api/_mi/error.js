// POST /api/mi/error { mensaje, detalle?, pantalla?, fatal?, plataforma?, sistema?, modelo?, version_app? }
// Fallas de la app que la app manda sola (pantalla que se rompe o error sin atrapar). La misma
// falla (mismo mensaje, primera linea del detalle y version) suma "veces" en vez de repetirse.
// Sin sesion obligatoria: tambien sirve si falla el ingreso.
import { createHash } from "node:crypto";
import { body, db, enc, handler, isMissingSchema, optionalClientId, text } from "./lib.js";

export default handler(["POST"], async (request) => {
  const input = body(request);
  const mensaje = text(input.mensaje, 500);
  if (!mensaje) return {};
  const detalle = text(input.detalle, 4000) || null;
  const version = text(input.version_app, 20) || null;
  const firstFrame = (detalle || "").split("\n").map((l) => l.trim()).find((l) => l && !l.startsWith(mensaje.slice(0, 40))) || "";
  const huella = createHash("sha1").update(`${mensaje}|${firstFrame}|${version}`).digest("hex");
  const now = new Date().toISOString();
  const clientId = optionalClientId(request);

  try {
    const found = await db(`gestion_jd_app_errors?huella=eq.${enc(huella)}&select=id,veces`);
    if (found?.length) {
      await db(`gestion_jd_app_errors?id=eq.${enc(found[0].id)}`, {
        method: "PATCH",
        body: { veces: (found[0].veces || 1) + 1, last_at: now, resuelta: false, ...(clientId ? { client_id: clientId } : {}) },
      });
      return {};
    }
    await db("gestion_jd_app_errors", {
      method: "POST",
      prefer: "return=minimal",
      body: {
        huella,
        mensaje,
        detalle,
        pantalla: text(input.pantalla, 80) || null,
        fatal: input.fatal === true,
        plataforma: ["ios", "android", "web"].includes(input.plataforma) ? input.plataforma : null,
        sistema: text(input.sistema, 40) || null,
        modelo: text(input.modelo, 60) || null,
        version_app: version,
        client_id: clientId,
      },
    });
  } catch (err) {
    // Sin la migracion 20261210c no hay donde guardarlo: que la app no se entere.
    if (!isMissingSchema(err)) throw err;
  }
  return {};
});
