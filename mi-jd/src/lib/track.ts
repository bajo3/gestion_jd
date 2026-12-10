import { AppState, Platform } from "react-native";
import { api, getToken } from "./api";

/** Lo que se mide del uso de la app (lo ve la agencia en CRM > MI-JD > Uso). */
export type TrackEvent = "abrir" | "pantalla" | "unidad" | "busqueda" | "whatsapp" | "compartir" | "llamar";

const queue: { e: TrackEvent; ref?: string | null; t: string }[] = [];
let timer: ReturnType<typeof setTimeout> | null = null;
const FLUSH_MS = 15000;
const MAX_BATCH = 40;

/** Se guarda solo con sesión: sin cliente no le sirve a la agencia. */
export function track(e: TrackEvent, ref?: string | null) {
  if (!getToken()) return;
  queue.push({ e, ref: ref ? String(ref).slice(0, 120) : null, t: new Date().toISOString() });
  if (queue.length >= MAX_BATCH) void flush();
  else if (!timer) timer = setTimeout(() => void flush(), FLUSH_MS);
}

export async function flush() {
  if (timer) clearTimeout(timer);
  timer = null;
  if (!queue.length || !getToken()) return;
  const batch = queue.splice(0, MAX_BATCH);
  try {
    await api.track(batch, Platform.OS);
  } catch {
    // Sin conexión: se descarta. No vale la pena reintentar métricas.
  }
}

// Al ir a segundo plano se manda lo pendiente.
AppState.addEventListener("change", (state) => {
  if (state !== "active") void flush();
});
