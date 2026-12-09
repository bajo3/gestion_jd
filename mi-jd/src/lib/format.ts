export function money(value: number | null | undefined, currency = "ARS") {
  if (value === null || value === undefined) return "";
  const prefix = currency === "USD" ? "US$ " : "$ ";
  return prefix + Math.round(value).toLocaleString("es-AR");
}

export function km(value: number | null | undefined) {
  return value === null || value === undefined ? "" : `${value.toLocaleString("es-AR")} km`;
}

export function date(value: string | null | undefined) {
  if (!value) return "";
  const d = new Date(value.length === 10 ? `${value}T12:00:00` : value);
  return Number.isNaN(d.getTime()) ? "" : d.toLocaleDateString("es-AR", { day: "2-digit", month: "2-digit", year: "numeric" });
}

export function today() {
  const d = new Date();
  return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
}

export function vehicleName(v: { brand: string | null; model: string | null; year?: number | null }) {
  return [v.brand, v.model, v.year].filter(Boolean).join(" ") || "Mi auto";
}

export function whatsappUrl(phone: string, message: string) {
  return `https://wa.me/${phone.replace(/\D/g, "")}?text=${encodeURIComponent(message)}`;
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

export const REQUEST_LABELS: Record<string, string> = {
  postventa: "Consulta postventa",
  reclamo: "Reclamo",
  tasacion: "Tasación",
  consulta_unidad: "Consulta por unidad",
};

export const STATE_LABELS: Record<string, string> = {
  nueva: "Enviada",
  en_curso: "En curso",
  resuelta: "Respondida",
  descartada: "Cerrada",
};
