// POST /api/crm-login { username, password } -> { ok, token, expiresAt }
// token es null en modo transicion (sin SUPABASE_JWT_SECRET): el CRM sigue con la anon key.
import { crmConfig, safeEqual, signCrmToken } from "./_crm/session.js";

const FAILURE_DELAY_MS = 800;

/** Tambien la usa el servidor de desarrollo (vite.config.ts). */
export async function crmLogin(payload) {
  const body = payload && typeof payload === "object" ? payload : {};
  const { username, password, jwtSecret } = crmConfig();
  const validUser = safeEqual(String(body.username ?? "").trim(), username);
  const validPass = safeEqual(String(body.password ?? "").trim(), password);
  if (!validUser || !validPass) {
    // Freno simple contra probar claves en serie.
    await new Promise((resolve) => setTimeout(resolve, FAILURE_DELAY_MS));
    return { ok: false, error: "Usuario o contraseña incorrectos." };
  }
  if (!jwtSecret) return { ok: true, token: null, expiresAt: null };
  const { token, expiresAt } = signCrmToken(jwtSecret);
  return { ok: true, token, expiresAt };
}

export default async function handler(request, response) {
  response.setHeader("Cache-Control", "no-store");
  if (request.method !== "POST") {
    response.status(405).json({ ok: false, error: "Metodo no permitido." });
    return;
  }
  const result = await crmLogin(request.body);
  response.status(result.ok ? 200 : 401).json(result);
}
