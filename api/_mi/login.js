// POST /api/mi/login { dni, password } -> { token }
import {
  HttpError, assertNotBlocked, assertNotLocked, body, createSession, db, enc, findAccountByDni, handler, registerFailure, verifyPassword,
} from "./lib.js";

export default handler(["POST"], async (request) => {
  const { dni, password } = body(request);
  const account = await findAccountByDni(dni);
  const invalid = new HttpError(401, "El DNI o la contrasena no coinciden.");
  if (!account) throw invalid;
  assertNotLocked(account);
  if (!account.password_hash) throw new HttpError(401, "Todavia no activaste tu cuenta. Usa el codigo que te dio la agencia.");
  if (typeof password !== "string" || !(await verifyPassword(password, account.password_hash))) {
    await registerFailure(account);
    throw invalid;
  }
  // Despues de validar la contrasena: asi no se revela a cualquiera que la cuenta esta suspendida.
  assertNotBlocked(account);
  const now = new Date().toISOString();
  await db(`gestion_jd_client_accounts?client_id=eq.${enc(account.client_id)}`, {
    method: "PATCH",
    body: { last_login_at: now, failed_attempts: 0, locked_until: null, updated_at: now },
  });
  return { token: createSession(account.client_id, account.session_version) };
});
