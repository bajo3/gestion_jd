// Reglas de recordatorios (sin dependencias de Expo, para poder probarlas con node).
/**
 * Service: lo que llegue primero. Por defecto 10.000 km o 12 meses; la agencia lo cambia en
 * CRM > MI-JD > Configuración y llega en /api/mi/me (ver setServiceRule). La rutina diaria del
 * CRM (api/daily.js) usa la misma regla.
 */
export const SERVICE_RULE = { km: 10000, months: 12 };
/** Cuanto antes se empieza a avisar. */
export const REMINDER_WINDOW = { km: 1000, days: 30 };
/** Pedido de km si no se cargaron en este tiempo. */
export const KM_UPDATE_DAYS = 90;

/** Cambia la regla en el lugar: quien importo SERVICE_RULE ve el valor nuevo. */
export function setServiceRule(rule: { km?: number; months?: number }) {
  if (rule.km && rule.km > 0) SERVICE_RULE.km = Math.round(rule.km);
  if (rule.months && rule.months > 0) SERVICE_RULE.months = Math.round(rule.months);
}
