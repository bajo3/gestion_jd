// Sesion del CRM (login admin del equipo).
//
// /api/crm-login valida usuario y clave en el servidor y devuelve un JWT de Supabase firmado con
// el JWT secret de la VPS (rol "authenticated"). El CRM lo usa para hablar con la base (que ya no
// atiende a la anon key) y para llamar a los endpoints /api/* que gastan IA o tocan la planilla.
//
// Modo transicion: sin SUPABASE_JWT_SECRET el login funciona igual que antes (sin token) y los
// endpoints no piden sesion. Asi se puede deployar antes de cargar la variable en Vercel.
import { createHmac, timingSafeEqual } from "node:crypto";

export const SESSION_HOURS = 12;

export function crmConfig() {
  return {
    jwtSecret: process.env.SUPABASE_JWT_SECRET || "",
    // Mismo usuario y clave de siempre si no se cargan en Vercel.
    username: process.env.CRM_USERNAME || "admin",
    password: process.env.CRM_PASSWORD || "2025",
  };
}

const b64url = (value) => Buffer.from(value).toString("base64url");

function hmac(secret, data) {
  return createHmac("sha256", secret).update(data).digest("base64url");
}

/** JWT HS256 que PostgREST y Storage aceptan como usuario "authenticated". Sin sub: no hay usuario real. */
export function signCrmToken(secret, now = Date.now()) {
  const iat = Math.floor(now / 1000);
  const header = b64url(JSON.stringify({ alg: "HS256", typ: "JWT" }));
  const payload = b64url(JSON.stringify({
    role: "authenticated",
    aud: "authenticated",
    iss: "gestion-jd",
    crm: true,
    iat,
    exp: iat + SESSION_HOURS * 3600,
  }));
  const data = `${header}.${payload}`;
  return { token: `${data}.${hmac(secret, data)}`, expiresAt: (iat + SESSION_HOURS * 3600) * 1000 };
}

/** Devuelve el payload si el token es valido y no vencio; si no, null. */
export function verifyCrmToken(secret, token, now = Date.now()) {
  const [header, payload, signature] = String(token || "").split(".");
  if (!header || !payload || !signature) return null;
  const expected = Buffer.from(hmac(secret, `${header}.${payload}`));
  const given = Buffer.from(signature);
  if (expected.length !== given.length || !timingSafeEqual(expected, given)) return null;
  try {
    const data = JSON.parse(Buffer.from(payload, "base64url").toString());
    if (!data.crm || typeof data.exp !== "number" || data.exp * 1000 < now) return null;
    return data;
  } catch {
    return null;
  }
}

export function safeEqual(a, b) {
  const left = Buffer.from(String(a));
  const right = Buffer.from(String(b));
  return left.length === right.length && timingSafeEqual(left, right);
}

/**
 * Corta el pedido con 401 si no trae una sesion valida del CRM. Devuelve true si puede seguir.
 * En modo transicion (sin SUPABASE_JWT_SECRET) deja pasar todo.
 */
export function requireCrmSession(request, response) {
  const { jwtSecret } = crmConfig();
  if (!jwtSecret) return true;
  const token = String(request.headers?.authorization || "").replace(/^Bearer\s+/i, "");
  if (verifyCrmToken(jwtSecret, token)) return true;
  response.status(401).json({ ok: false, error: "La sesion del CRM vencio. Volve a ingresar." });
  return false;
}
