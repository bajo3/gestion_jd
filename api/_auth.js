// Autenticacion de los endpoints que usa el CRM. Vercel no publica como ruta los archivos de
// api/ que empiezan con "_".
//
// El navegador manda el token de la sesion de Supabase (Authorization: Bearer ...). Se valida
// contra Supabase Auth y se confirma que el usuario este en gestion_jd_staff, la misma regla que
// aplica la base. Sin esto, cualquiera podia llamar a estos endpoints y gastar las claves de IA.

function config() {
  return {
    url: (process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL || "").replace(/\/$/, ""),
    anonKey: process.env.SUPABASE_ANON_KEY || process.env.VITE_SUPABASE_ANON_KEY || "",
  };
}

function bearer(request) {
  const header = request.headers?.authorization || request.headers?.Authorization || "";
  const match = /^Bearer\s+(.+)$/i.exec(String(header));
  return match ? match[1].trim() : "";
}

/** Devuelve el usuario si es personal habilitado; si no, responde 401/403 y devuelve null. */
export async function requireStaff(request, response) {
  try {
    return await checkStaff(request, response);
  } catch {
    response.status(503).json({ ok: false, error: "No se pudo verificar la sesión. Probá de nuevo." });
    return null;
  }
}

async function checkStaff(request, response) {
  const { url, anonKey } = config();
  if (!url || !anonKey) {
    response.status(500).json({ ok: false, error: "Falta configurar Supabase en el servidor." });
    return null;
  }

  const token = bearer(request);
  if (!token) {
    response.status(401).json({ ok: false, error: "Iniciá sesión para usar esta función." });
    return null;
  }

  const headers = { apikey: anonKey, Authorization: `Bearer ${token}` };

  const userResponse = await fetch(`${url}/auth/v1/user`, { headers });
  if (!userResponse.ok) {
    response.status(401).json({ ok: false, error: "La sesión venció. Volvé a iniciar sesión." });
    return null;
  }
  const user = await userResponse.json();

  const staffResponse = await fetch(
    `${url}/rest/v1/gestion_jd_staff?select=user_id&activo=eq.true&user_id=eq.${encodeURIComponent(user.id)}`,
    { headers },
  );
  if (staffResponse.ok) {
    const rows = await staffResponse.json();
    if (Array.isArray(rows) && rows.length) return user;
  } else {
    // Mientras no este aplicada la migracion 20261207 la tabla no existe: alcanza con estar logueado.
    const body = await staffResponse.json().catch(() => ({}));
    if (body?.code === "PGRST205" || body?.code === "42P01") return user;
  }

  response.status(403).json({ ok: false, error: "Tu usuario no está habilitado en el sistema." });
  return null;
}
