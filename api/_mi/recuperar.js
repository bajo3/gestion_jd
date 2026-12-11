// POST /api/mi/recuperar { dni } -> { ok }
// "Me olvidé la contraseña": manda por mail un codigo de 6 numeros que se usa en "Tengo un
// codigo" (/api/mi/activar), igual que el que da el vendedor. Siempre responde lo mismo, exista
// o no el DNI, asi no sirve para averiguar quien es cliente.
// Solo para cuentas ya activadas: una cuenta nueva sigue con el codigo que le dio la agencia
// (si no, cualquiera con el DNI podria pisarlo).
import { randomInt } from "node:crypto";
import { HttpError, activationHash, body, db, enc, findAccountByDni, handler } from "./lib.js";
import { mailConfigured, sendMail } from "./mail.js";

const CODE_MINUTES = 30;
const RESEND_SECONDS = 90;
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function codeMail(nombre, code) {
  const hola = nombre ? `Hola ${nombre.split(" ")[0]}` : "Hola";
  const text = `${hola}:\n\nTu código para entrar a Mi JD es ${code}.\n\nAbrí la app, tocá "Tengo un código de la agencia", poné tu DNI, este código y elegí una contraseña nueva. Vence en ${CODE_MINUTES} minutos.\n\nSi no lo pediste, ignorá este mail: tu contraseña no cambia.\n\nJesús Díaz Automotores`;
  const html = `<div style="font-family:Arial,sans-serif;font-size:15px;color:#111;max-width:460px">
<p>${hola}:</p>
<p>Tu código para entrar a <b>Mi JD</b> es:</p>
<p style="font-size:32px;font-weight:bold;letter-spacing:6px;margin:16px 0">${code}</p>
<p>Abrí la app, tocá <b>"Tengo un código de la agencia"</b>, poné tu DNI, este código y elegí una contraseña nueva. Vence en ${CODE_MINUTES} minutos.</p>
<p style="color:#666">Si no lo pediste, ignorá este mail: tu contraseña no cambia.</p>
<p>Jesús Díaz Automotores</p></div>`;
  return { text, html };
}

export default handler(["POST"], async (request) => {
  if (!mailConfigured()) throw new HttpError(503, "Por ahora pedile un código nuevo a tu vendedor y entrá con \"Tengo un código\".");
  const account = await findAccountByDni(body(request).dni);
  const done = { ok: true };
  if (!account || !account.password_hash || account.blocked_at) return done;

  // Uno cada tanto: si ya hay uno recien mandado, no se manda otro.
  const expires = account.activation_expires_at ? new Date(account.activation_expires_at).getTime() : 0;
  if (expires - (CODE_MINUTES * 60 - RESEND_SECONDS) * 1000 > Date.now()) return done;

  const clients = await db(`gestion_jd_clients?id=eq.${enc(account.client_id)}&select=nombre,email`);
  const client = clients?.[0];
  const email = String(client?.email ?? "").trim();
  if (!EMAIL.test(email)) return done;

  const code = String(randomInt(0, 1000000)).padStart(6, "0");
  await db(`gestion_jd_client_accounts?client_id=eq.${enc(account.client_id)}`, {
    method: "PATCH",
    body: {
      activation_code_hash: activationHash(account.client_id, code),
      activation_expires_at: new Date(Date.now() + CODE_MINUTES * 60000).toISOString(),
      updated_at: new Date().toISOString(),
    },
  });
  const mail = codeMail(String(client?.nombre ?? ""), code);
  await sendMail({ to: email, subject: `Tu código de Mi JD: ${code}`, ...mail });
  return done;
});
