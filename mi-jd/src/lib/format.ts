/**
 * 1234567 -> "1.234.567". Se arma a mano porque el Intl de Hermes no agrupa igual en todos
 * los teléfonos (en algunos toLocaleString("es-AR") devuelve "1234567" o "1,234,567").
 */
export function miles(value: number | null | undefined) {
  if (value === null || value === undefined || !Number.isFinite(value)) return "";
  const n = Math.round(value);
  const grouped = String(Math.abs(n)).replace(/\B(?=(\d{3})+(?!\d))/g, ".");
  return n < 0 ? `-${grouped}` : grouped;
}

/** Lo que se escribe en un campo numérico: se guardan solo los dígitos. */
export function onlyDigits(text: string) {
  return text.replace(/\D/g, "");
}

/** Dígitos guardados -> lo que se ve en el campo mientras se escribe ("45000" -> "45.000"). */
export function milesInput(digits: string | null | undefined) {
  const d = onlyDigits(String(digits ?? "")).replace(/^0+(?=\d)/, "");
  return d.replace(/\B(?=(\d{3})+(?!\d))/g, ".");
}

export function money(value: number | null | undefined, currency = "ARS") {
  if (value === null || value === undefined) return "";
  const prefix = currency === "USD" ? "US$ " : "$ ";
  return prefix + miles(value);
}

export function km(value: number | null | undefined) {
  return value === null || value === undefined ? "" : `${miles(value)} km`;
}

/** Km como vienen de la lista de precios: "70000" -> "70.000 km"; "0km salon" queda igual. */
export function kmLabel(value: string | null | undefined) {
  const v = String(value ?? "").trim();
  if (/^\d+$|^\d{1,3}(\.\d{3})+$/.test(v)) return km(Number(v.replace(/\./g, "")));
  return v;
}

function parse(value: string) {
  return new Date(value.length === 10 ? `${value}T12:00:00` : value);
}

export function date(value: string | null | undefined) {
  if (!value) return "";
  const d = parse(value);
  return Number.isNaN(d.getTime()) ? "" : d.toLocaleDateString("es-AR", { day: "2-digit", month: "2-digit", year: "numeric" });
}

/** "12 mar 2026" */
export function dateShort(value: string | null | undefined) {
  if (!value) return "";
  const d = parse(value);
  if (Number.isNaN(d.getTime())) return "";
  const months = ["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "sep", "oct", "nov", "dic"];
  return `${d.getDate()} ${months[d.getMonth()]} ${d.getFullYear()}`;
}

/** "hoy", "ayer", "hace 3 días", o la fecha corta. */
export function relative(value: string | null | undefined) {
  if (!value) return "";
  const d = parse(value);
  const days = Math.floor((Date.now() - d.getTime()) / 86400000);
  if (days <= 0) return "hoy";
  if (days === 1) return "ayer";
  if (days < 30) return `hace ${days} días`;
  return dateShort(value);
}

/** De cuándo es algo: "de hoy a las 14:30", "de ayer a las 9:05" o "del 12 mar 2026". */
export function savedAt(iso: string, now = new Date()) {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "de antes";
  const start = (v: Date) => new Date(v.getFullYear(), v.getMonth(), v.getDate()).getTime();
  const days = Math.round((start(now) - start(d)) / 86400000);
  const time = `${d.getHours()}:${String(d.getMinutes()).padStart(2, "0")}`;
  if (days <= 0) return `de hoy a las ${time}`;
  if (days === 1) return `de ayer a las ${time}`;
  return `del ${dateShort(iso)}`;
}

export function today() {
  const d = new Date();
  return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
}

export function vehicleName(v: { brand: string | null; model: string | null; year?: number | null }) {
  return [v.brand, v.model, v.year].filter(Boolean).join(" ") || "Mi auto";
}

export function greeting() {
  const h = new Date().getHours();
  if (h < 6) return "Buenas noches";
  if (h < 13) return "Buen día";
  if (h < 20) return "Buenas tardes";
  return "Buenas noches";
}

export const RECORD_LABELS: Record<string, string> = {
  service: "Service",
  reparacion: "Reparación",
  cubiertas: "Cubiertas",
  bateria: "Batería",
  vtv: "VTV",
  km: "Kilometraje",
  otro: "Otro",
};

export const RECORD_ICONS: Record<string, "construct" | "build" | "disc" | "battery-charging" | "shield-checkmark" | "speedometer" | "document-text"> = {
  service: "construct",
  reparacion: "build",
  cubiertas: "disc",
  bateria: "battery-charging",
  vtv: "shield-checkmark",
  km: "speedometer",
  otro: "document-text",
};

export const REQUEST_LABELS: Record<string, string> = {
  postventa: "Consulta",
  reclamo: "Reclamo",
  tasacion: "Tasación",
  consulta_unidad: "Interés en una unidad",
  consignacion: "Consignación",
  problema: "Problema con la app",
};

export const STATE_LABELS: Record<string, string> = {
  nueva: "Enviada",
  en_curso: "En curso",
  resuelta: "Respondida",
  descartada: "Cerrada",
};
