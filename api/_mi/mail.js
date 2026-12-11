// Mails de Mi JD (por ahora, el codigo para recuperar la contrasena).
// SMTP generico; con Gmail alcanza con SMTP_USER (la cuenta) y SMTP_PASS (contrasena de
// aplicacion de Google, no la clave de la cuenta). SMTP_HOST/SMTP_PORT cambian el servidor.
import nodemailer from "nodemailer";

export function mailConfigured() {
  return Boolean(process.env.SMTP_USER && process.env.SMTP_PASS);
}

let transport = null;

export async function sendMail({ to, subject, text, html }) {
  if (!mailConfigured()) return false;
  if (!transport) {
    const port = Number(process.env.SMTP_PORT || 465);
    transport = nodemailer.createTransport({
      host: process.env.SMTP_HOST || "smtp.gmail.com",
      port,
      secure: port === 465,
      auth: { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS },
    });
  }
  const from = `"${process.env.MAIL_FROM_NAME || "Jesús Díaz Automotores"}" <${process.env.SMTP_USER}>`;
  await transport.sendMail({ from, to, subject, text, html });
  return true;
}

/** Para tests: reemplaza el envio real. */
export function setTransportForTests(fake) {
  transport = fake;
}
