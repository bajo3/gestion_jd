// POST /api/mi/password { current, password } -> { token }  (cambia la contrasena y corta las otras sesiones)
import { HttpError, body, createSession, db, enc, handler, hashPassword, requireClient, validatePassword, verifyPassword } from "./lib.js";

export default handler(["POST"], async (request) => {
  const { clientId, account } = await requireClient(request);
  const { current, password } = body(request);
  validatePassword(password);
  if (typeof current !== "string" || !(await verifyPassword(current, account.password_hash))) {
    throw new HttpError(400, "La contrasena actual no es correcta.");
  }
  const version = account.session_version + 1;
  await db(`gestion_jd_client_accounts?client_id=eq.${enc(clientId)}`, {
    method: "PATCH",
    body: { password_hash: await hashPassword(password), session_version: version, updated_at: new Date().toISOString() },
  });
  return { token: createSession(clientId, version) };
});
