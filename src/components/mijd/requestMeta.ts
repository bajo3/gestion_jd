import { AlertTriangle, Bug, CarFront, Store, Tag, Wrench, type LucideIcon } from "lucide-react";
import { formatCurrency } from "@/lib/utils";
import type { ClientRequest, ClientRequestState, ClientRequestType, ProblemData, RequestMessage } from "@/types/miJd";

/** Icono y color de cada tipo de solicitud: el vendedor la identifica de un vistazo. */
export const REQUEST_META: Record<ClientRequestType, { icon: LucideIcon; label: string; verb: string; chip: string; tile: string }> = {
  consulta_unidad: { icon: CarFront, label: "Consulta por unidad", verb: "consultó por una unidad", chip: "bg-violet-50 text-violet-700 ring-violet-200", tile: "bg-violet-100 text-violet-700" },
  tasacion: { icon: Tag, label: "Tasación", verb: "pidió una tasación", chip: "bg-amber-50 text-amber-700 ring-amber-200", tile: "bg-amber-100 text-amber-700" },
  consignacion: { icon: Store, label: "Consignación", verb: "quiere dejar su auto en consignación", chip: "bg-emerald-50 text-emerald-700 ring-emerald-200", tile: "bg-emerald-100 text-emerald-700" },
  postventa: { icon: Wrench, label: "Postventa", verb: "pidió postventa", chip: "bg-sky-50 text-sky-700 ring-sky-200", tile: "bg-sky-100 text-sky-700" },
  reclamo: { icon: AlertTriangle, label: "Reclamo", verb: "hizo un reclamo", chip: "bg-red-50 text-red-700 ring-red-200", tile: "bg-red-100 text-red-700" },
  problema: { icon: Bug, label: "Problema con la app", verb: "reportó un problema con la app", chip: "bg-slate-100 text-slate-700 ring-slate-300", tile: "bg-slate-200 text-slate-700" },
};

/** "Android 14 · Samsung SM-A515F · Mi JD 0.1.0 (Expo Go) · en Catálogo", de un reporte de problema. */
export function problemDevice(request: ClientRequest) {
  if (request.tipo !== "problema" || !request.datos) return "";
  const d = request.datos as unknown as ProblemData;
  const app = d.version_app ? `Mi JD ${d.version_app}${d.build ? ` (${d.build})` : ""}` : "";
  return [d.sistema, d.modelo, app, d.seccion ? `en ${d.seccion}` : ""].filter(Boolean).join(" · ");
}

/** Ida y vuelta después del primer mensaje: lo que contestó cada uno, hasta la respuesta actual. */
export function requestThread(request: ClientRequest): RequestMessage[] {
  const hilo = Array.isArray(request.datos?.hilo) ? request.datos.hilo : [];
  return request.respuesta ? [...hilo, { de: "agencia", texto: request.respuesta, at: request.updated_at }] : hilo;
}

/** Lo último que escribió el cliente: su contestación más nueva o la solicitud original. */
export function lastClientMessage(request: ClientRequest): { texto: string | null; at: string; reply: boolean } {
  const last = requestThread(request).filter((m) => m.de === "cliente").at(-1);
  return last ? { texto: last.texto, at: last.at, reply: true } : { texto: request.mensaje, at: request.created_at, reply: false };
}

export const STATE_META: Record<ClientRequestState, { label: string; chip: string; dot: string }> = {
  nueva: { label: "Nueva", chip: "bg-[#ff0a8a] text-white ring-[#ff0a8a]", dot: "bg-[#ff0a8a]" },
  en_curso: { label: "En curso", chip: "bg-amber-50 text-amber-800 ring-amber-200", dot: "bg-amber-500" },
  resuelta: { label: "Resuelta", chip: "bg-emerald-50 text-emerald-700 ring-emerald-200", dot: "bg-emerald-500" },
  descartada: { label: "Descartada", chip: "bg-slate-100 text-slate-600 ring-slate-200", dot: "bg-slate-400" },
};

/** De que habla la solicitud: la unidad, el auto del cliente o el auto que deja en consignacion. */
export function requestSubject(request: ClientRequest) {
  if (request.tipo === "consignacion" && request.datos) {
    const d = request.datos;
    return [d.marca, d.modelo, d.version, d.anio].filter(Boolean).join(" ");
  }
  if (request.unit) {
    const price = request.unit.cash_price ?? request.unit.list_price;
    return `${request.unit.brand} ${request.unit.unit}${request.unit.year_label ? ` ${request.unit.year_label}` : ""}${price ? ` · ${formatCurrency(price, request.unit.currency)}` : ""}`;
  }
  if (request.vehicle) {
    return [request.vehicle.brand, request.vehicle.model, request.vehicle.year, request.vehicle.license_plate].filter(Boolean).join(" ");
  }
  return "";
}

/** "hace 5 min", "hace 3 h", "ayer", "lun 8/12". */
export function timeAgo(iso: string) {
  const date = new Date(iso);
  const diff = Date.now() - date.getTime();
  const min = Math.round(diff / 60000);
  if (min < 1) return "recién";
  if (min < 60) return `hace ${min} min`;
  const hours = Math.round(min / 60);
  if (hours < 24) return `hace ${hours} h`;
  const days = Math.floor(hours / 24);
  if (days === 1) return "ayer";
  if (days < 7) return `hace ${days} días`;
  return new Intl.DateTimeFormat("es-AR", { day: "numeric", month: "numeric" }).format(date);
}

export function initials(name: string) {
  return name.trim().split(/\s+/).slice(0, 2).map((p) => p[0]?.toUpperCase() ?? "").join("") || "?";
}

/** Reemplaza {nombre} y {auto} en una respuesta rapida. */
export function fillReply(text: string, request: ClientRequest) {
  const name = request.client?.nombre?.trim().split(/\s+/)[0] ?? "";
  const auto = request.unit ? `${request.unit.brand} ${request.unit.unit}`.trim() : requestSubject(request).split(" · ")[0];
  return text
    .replace(/\{nombre\}/g, name)
    .replace(/\{auto\}/g, auto || "auto")
    .replace(/¡Hola !/g, "¡Hola!")
    .replace(/Hola ,/g, "Hola,");
}
