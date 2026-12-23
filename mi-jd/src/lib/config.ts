// Datos de la agencia y reglas que define la agencia.
// WhatsApp, sucursales, regla de service y precio del catalogo se editan en el CRM
// (MI-JD > Configuración) y llegan con /api/mi/me: ver applyAgencyConfig.
import Constants from "expo-constants";
import { setServiceRule } from "./rules";
import type { AgencyConfig, Sucursal } from "./types";

export type { Sucursal } from "./types";

const extra = (Constants.expoConfig?.extra ?? {}) as { apiUrl?: string; agenciaWhatsapp?: string };

/** Donde estan los endpoints /api/mi/* (proyecto de Vercel del CRM). */
export const API_URL = (process.env.EXPO_PUBLIC_API_URL || extra.apiUrl || "").replace(/\/$/, "");

/** Link para compartir una unidad: la muestra en cualquier celular y la abre en Mi JD (api/_mi/ver.js). */
export function unitLink(id: string) {
  return `${API_URL}/u/${encodeURIComponent(id)}`;
}

/** WhatsApp de respaldo (del build) si la agencia todavia no cargo uno en el CRM. */
const FALLBACK_WHATSAPP = process.env.EXPO_PUBLIC_AGENCIA_WHATSAPP || extra.agenciaWhatsapp || "";

export const AGENCIA = {
  nombre: "Jesús Díaz Automotores",
  /** Con codigo de pais, sin +: 5492494XXXXXX */
  whatsapp: FALLBACK_WHATSAPP,
};

/** Se actualiza en el lugar (applyAgencyConfig): quien lo importo ve la lista nueva. */
export const SUCURSALES: Sucursal[] = [];

let catalogPriceMode: AgencyConfig["precio_catalogo"] = "ambos";

/** Que precio se muestra en el catalogo. */
export function catalogPrice() {
  return catalogPriceMode;
}

/** Aplica la configuracion que mando la API. Se llama antes de guardar `me`, asi el render ya la ve. */
export function applyAgencyConfig(config: AgencyConfig | null | undefined) {
  if (!config) return;
  AGENCIA.whatsapp = config.whatsapp || FALLBACK_WHATSAPP;
  SUCURSALES.splice(0, SUCURSALES.length, ...(config.sucursales ?? []));
  catalogPriceMode = config.precio_catalogo ?? "ambos";
  setServiceRule({ km: config.service_km, months: config.service_meses });
}

export { SERVICE_RULE, REMINDER_WINDOW, KM_UPDATE_DAYS } from "./rules";
