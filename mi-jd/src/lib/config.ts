// Datos de la agencia y reglas que define la agencia.
// TODO(agencia): confirmar reglas de service, precio del catalogo y sucursales.
import Constants from "expo-constants";

const extra = (Constants.expoConfig?.extra ?? {}) as { apiUrl?: string; agenciaWhatsapp?: string };

/** Donde estan los endpoints /api/mi/* (proyecto de Vercel del CRM). */
export const API_URL = (process.env.EXPO_PUBLIC_API_URL || extra.apiUrl || "").replace(/\/$/, "");

export const AGENCIA = {
  nombre: "Jesús Díaz Automotores",
  /** Con codigo de pais, sin +: 5492494XXXXXX */
  whatsapp: process.env.EXPO_PUBLIC_AGENCIA_WHATSAPP || extra.agenciaWhatsapp || "",
};

export type Sucursal = { nombre: string; direccion: string; mapa?: string; horarios: string[]; telefonos: string[] };
export const SUCURSALES: Sucursal[] = [];

/** Que precio se muestra en el catalogo. */
export const CATALOG_PRICE: "contado" | "lista" | "ambos" = "ambos";

export { SERVICE_RULE, REMINDER_WINDOW, KM_UPDATE_DAYS } from "./rules";
