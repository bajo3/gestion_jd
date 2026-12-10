import { api } from "./api";
import { deviceInfo } from "./deviceInfo";

/** Para no mandar 50 veces la misma falla si se repite en un loop. */
const sent = new Map<string, number>();
let screen = "";

/** La pantalla en la que está el cliente (la pone el layout): va con cada falla. */
export function setCurrentScreen(path: string) {
  screen = path;
}

/**
 * Manda una falla de la app al CRM (MI-JD > Uso > Fallas). Nunca tira error: si no hay conexión
 * o el servidor no responde, se pierde y listo.
 */
export function reportError(error: unknown, extra: { fatal?: boolean; pantalla?: string } = {}) {
  try {
    const err = error instanceof Error ? error : new Error(typeof error === "string" ? error : JSON.stringify(error));
    const mensaje = `${err.name}: ${err.message}`.slice(0, 500);
    const key = `${mensaje}|${extra.pantalla ?? screen}`;
    const last = sent.get(key) ?? 0;
    if (Date.now() - last < 60000) return;
    sent.set(key, Date.now());
    const { plataforma, sistema, modelo, version_app, build } = deviceInfo();
    void api
      .reportError({
        mensaje,
        detalle: String(err.stack ?? "").slice(0, 4000),
        pantalla: extra.pantalla ?? screen,
        fatal: Boolean(extra.fatal),
        plataforma,
        sistema,
        modelo,
        version_app: build ? `${version_app} (${build})` : version_app,
      })
      .catch(() => undefined);
  } catch {
    // Reportar nunca puede romper la app.
  }
}

type GlobalHandler = (error: unknown, isFatal?: boolean) => void;
type ErrorUtilsLike = { getGlobalHandler: () => GlobalHandler; setGlobalHandler: (fn: GlobalHandler) => void };

/** Errores sin atrapar (fuera de una pantalla): se reportan y sigue el comportamiento de siempre. */
export function installGlobalErrorHandler() {
  const utils = (globalThis as unknown as { ErrorUtils?: ErrorUtilsLike }).ErrorUtils;
  if (!utils) return;
  const previous = utils.getGlobalHandler();
  utils.setGlobalHandler((error, isFatal) => {
    reportError(error, { fatal: isFatal });
    previous(error, isFatal);
  });
}
