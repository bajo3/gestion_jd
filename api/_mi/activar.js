// POST /api/mi/activar { dni, code, password } -> { token }
// Primer ingreso (o recuperacion): valida el codigo que genero la agencia y define la contrasena.
import {
  HttpError, activationHash, assertNotBlocked, assertNotLocked, body, createSession, db, enc, findAccountByDni,
  handler, hashPassword, registerFailure, text, validatePassword,
} from "./lib.js";

export default handler(["POST"], async (request) => {
  const { dni, code, password } = body(request);
  const cleanCode = text(code, 10).replace(/\D/g, "");
  validatePassword(password);
  if (cleanCode.length !== 6) throw new HttpError(400, "El codigo tiene 6 numeros.");

  const account = await findAccountByDni(dni);
  const invalid = new HttpError(400, "El DNI o el codigo no coinciden. Revisalos o pedile un codigo nuevo a la agencia.");
  if (!account || !account.activation_code_hash) throw invalid;
  assertNotLocked(account);
  if (!account.activation_expires_at || new Date(account.activation_expires_at).getTime() < Date.now()) {
    throw new HttpError(400, "El codigo vencio. Pedile uno nuevo a la agencia.");
  }
  if (activationHash(account.client_id, cleanCode) !== account.activation_code_hash) {
    await registerFailure(account);
    throw invalid;
  }
  assertNotBlocked(account);

  const version = (account.session_version || 1) + 1;
  const now = new Date().toISOString();
  await db(`gestion_jd_client_accounts?client_id=eq.${enc(account.client_id)}`, {
    method: "PATCH",
    body: {
      password_hash: await hashPassword(password),
      activation_code_hash: null,
      activation_expires_at: null,
      activated_at: account.activated_at || now,
      last_login_at: now,
      session_version: version,
      failed_attempts: 0,
      locked_until: null,
      updated_at: now,
    },
  });
  return { token: createSession(account.client_id, version) };
});
