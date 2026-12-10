// Endpoints de la app Mi JD: /api/mi/<accion>. Un solo archivo = una sola funcion de Vercel.
// La logica de cada accion esta en api/_mi/ (Vercel no publica carpetas que empiezan con _).
import activar from "../_mi/activar.js";
import app from "../_mi/app.js";
import aviso from "../_mi/aviso.js";
import busquedas from "../_mi/busquedas.js";
import catalogo from "../_mi/catalogo.js";
import error from "../_mi/error.js";
import eventos from "../_mi/eventos.js";
import favoritos from "../_mi/favoritos.js";
import libreta from "../_mi/libreta.js";
import login from "../_mi/login.js";
import me from "../_mi/me.js";
import password from "../_mi/password.js";
import push from "../_mi/push.js";
import recuperar from "../_mi/recuperar.js";
import solicitudes from "../_mi/solicitudes.js";

const ACTIONS = { activar, app, aviso, busquedas, catalogo, error, eventos, favoritos, libreta, login, me, password, push, recuperar, solicitudes };

export default async function handler(request, response) {
  const action = String(request.query?.action || "");
  const route = Object.hasOwn(ACTIONS, action) ? ACTIONS[action] : null;
  if (!route) {
    response.status(404).json({ ok: false, error: "No existe." });
    return;
  }
  await route(request, response);
}
