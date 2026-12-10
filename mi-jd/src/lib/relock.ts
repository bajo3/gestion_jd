/** Minutos en segundo plano despues de los cuales se vuelve a pedir la huella. */
export const RELOCK_MINUTES = 3;

/**
 * Si hay que volver a pedir la huella al volver a la app. Un rato corto en segundo plano
 * (sacar una foto con la camara, contestar un mensaje) no la pide de nuevo.
 */
export function shouldRelock(backgroundAt: number | null, now = Date.now()) {
  return backgroundAt !== null && now - backgroundAt >= RELOCK_MINUTES * 60000;
}
