// Datos fijos de la app Mi JD que usa el CRM (links de activacion y tiendas).
// El link de activacion apunta a /mi-jd.html (public/), que abre la app si esta instalada
// o manda a la tienda. Desde ahi la app recibe DNI y codigo por el deep link mijd://activar.

export const MI_JD_ANDROID_PACKAGE = "com.jesusdiazautomotores.mijd";

export function miJdActivationUrl(dni: string, code: string) {
  const origin = typeof window !== "undefined" ? window.location.origin : "";
  const params = new URLSearchParams({ dni: dni.replace(/\D/g, ""), c: code });
  return `${origin}/mi-jd.html?${params.toString()}`;
}

export function miJdWelcomeMessage(name: string, dni: string, code: string) {
  const first = name.trim().split(/\s+/)[0] || "";
  return [
    `¡Hola${first ? ` ${first}` : ""}! Gracias por elegir Jesús Díaz Automotores.`,
    "Te dejamos Mi JD, la app con la libreta de tu auto, recordatorios de service y contacto directo con nosotros.",
    `1. Descargala y abrila desde acá: ${miJdActivationUrl(dni, code)}`,
    `2. Ingresá con tu DNI y este código: ${code}`,
    "El código vence en 30 días.",
  ].join("\n");
}
