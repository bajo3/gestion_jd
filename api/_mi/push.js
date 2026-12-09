// POST /api/mi/push { token, platform }   -> registra el celular de la sesion
// DELETE /api/mi/push?token=...          -> lo da de baja (al cerrar sesion)
import { HttpError, body, db, enc, handler, requireClient, text } from "./lib.js";

export default handler(["POST", "DELETE"], async (request) => {
  const { clientId } = await requireClient(request);
  const token = text(request.method === "DELETE" ? request.query?.token : body(request).token, 200);
  if (!/^Expo(nent)?PushToken\[.+\]$/.test(token)) throw new HttpError(400, "Token invalido.");
  if (request.method === "DELETE") {
    await db(`gestion_jd_client_push_tokens?token=eq.${enc(token)}&client_id=eq.${enc(clientId)}`, { method: "DELETE" });
    return {};
  }
  await db("gestion_jd_client_push_tokens?on_conflict=token", {
    method: "POST",
    prefer: "resolution=merge-duplicates",
    body: { token, client_id: clientId, platform: text(body(request).platform, 20) || null, updated_at: new Date().toISOString() },
  });
  return {};
});
