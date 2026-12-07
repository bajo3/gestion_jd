// Registro del personal del CRM.
//
// Crea el usuario en Supabase Auth ya confirmado (el VPS no tiene envio de emails) y su fila en
// gestion_jd_staff con activo = false: no ve ningun dato hasta que un admin lo habilita en Usuarios.
// Necesita SUPABASE_SERVICE_ROLE_KEY (solo servidor).

function config() {
  return {
    url: (process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL || "").replace(/\/$/, ""),
    serviceKey: process.env.SUPABASE_SERVICE_ROLE_KEY || "",
  };
}

export async function registerStaff(payload) {
  const { url, serviceKey } = config();
  if (!url || !serviceKey) return { ok: false, error: "El registro no está configurado en el servidor." };

  const nombre = String(payload?.nombre ?? "").trim().slice(0, 80);
  const email = String(payload?.email ?? "").trim().toLowerCase();
  const password = String(payload?.password ?? "");

  if (!nombre) return { ok: false, error: "Poné tu nombre." };
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return { ok: false, error: "El email no es válido." };
  if (password.length < 8) return { ok: false, error: "La contraseña tiene que tener al menos 8 caracteres." };

  const headers = { apikey: serviceKey, Authorization: `Bearer ${serviceKey}`, "Content-Type": "application/json" };

  const userResponse = await fetch(`${url}/auth/v1/admin/users`, {
    method: "POST",
    headers,
    body: JSON.stringify({ email, password, email_confirm: true, user_metadata: { nombre } }),
  });
  const user = await userResponse.json().catch(() => ({}));
  if (!userResponse.ok) {
    const message = String(user?.msg || user?.message || user?.error_description || "");
    if (userResponse.status === 422 || /already|registered|exists/i.test(message)) {
      return { ok: false, error: "Ese email ya está registrado. Iniciá sesión." };
    }
    return { ok: false, error: "No se pudo crear el usuario. Probá de nuevo." };
  }

  const staffResponse = await fetch(`${url}/rest/v1/gestion_jd_staff`, {
    method: "POST",
    headers: { ...headers, Prefer: "return=minimal" },
    body: JSON.stringify({ user_id: user.id, nombre, email, rol: "vendedor", activo: false }),
  });
  if (!staffResponse.ok) {
    // Sin la fila nadie lo puede aprobar: se borra el usuario para que pueda volver a intentar.
    await fetch(`${url}/auth/v1/admin/users/${user.id}`, { method: "DELETE", headers }).catch(() => undefined);
    return { ok: false, error: "No se pudo completar el registro. Probá de nuevo." };
  }

  return { ok: true };
}

export default async function handler(request, response) {
  if (request.method !== "POST") {
    response.status(405).json({ ok: false, error: "Metodo no permitido." });
    return;
  }

  try {
    const result = await registerStaff(request.body ?? {});
    response.status(result.ok ? 200 : 400).json(result);
  } catch {
    response.status(500).json({ ok: false, error: "Error inesperado." });
  }
}
