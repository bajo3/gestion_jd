// Reglas de recordatorios (sin dependencias de Expo, para poder probarlas con node).
/** Service: lo que llegue primero. Las mismas reglas estan en api/daily.js del CRM. */
export const SERVICE_RULE = { km: 10000, months: 12 };
/** Cuanto antes se empieza a avisar. */
export const REMINDER_WINDOW = { km: 1000, days: 30 };
/** Pedido de km si no se cargaron en este tiempo. */
export const KM_UPDATE_DAYS = 90;
