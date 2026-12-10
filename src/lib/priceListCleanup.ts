/**
 * Limpieza automatica de la lista de precios contra la planilla.
 *
 * Cuando una fila se mueve en la planilla (cortar y pegar, reordenar marcas), la fila vieja queda
 * vacia y la nueva se leia como un alta: el mismo auto quedaba dos veces en la app (y en el
 * catalogo de Mi JD). Aca se decide, sin tocar la base, que hacer con cada registro cuya fila
 * quedo vacia:
 *
 * - si aparece una fila nueva con el mismo auto, el registro viejo se muda a esa fila (no se crea
 *   otro, y conserva fotos, favoritos y solicitudes);
 * - si el auto ya figura en otra fila (copia de antes de este arreglo), la copia se funde en el
 *   que sigue en la planilla;
 * - si no esta en ninguna otra fila, se vendio o se borro alla: se archiva como vendido, no se borra.
 *
 * Sin imports con alias para poder probarlo con node --test (tests/price-list-cleanup.test.js).
 */

/** Lo minimo de un vehiculo que hace falta para decir si dos registros son el mismo auto. */
export type CarIdentity = {
  brand: string;
  unit: string;
  version: string;
  yearLabel: string;
  kmLabel: string;
};

/** Marca de sheet_snapshot de un registro archivado: no se vuelve a escribir en la planilla. */
export const ARCHIVED_SNAPSHOT = "archivado";

/**
 * Si la planilla deja sin fila a mas de este porcentaje de la lista, no se limpia nada solo:
 * seguramente es una lectura rara (rango cortado, hoja equivocada), no 30 ventas de golpe.
 */
export const MAX_AUTO_CLEANUP_RATIO = 0.3;

function norm(value: string | null | undefined) {
  return (value ?? "")
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

function digits(value: string | null | undefined) {
  const clean = (value ?? "").replace(/\D/g, "");
  return clean ? Number(clean) : null;
}

/**
 * Mismo auto: misma marca y unidad, misma version (una vacia vale para cualquiera), mismo año y
 * kilometraje parecido cuando los dos lo tienen. Ante la duda dice que no: un "no" termina en
 * archivar (reversible), un "si" equivocado fundiria dos autos distintos.
 */
export function isSameCar(a: CarIdentity, b: CarIdentity) {
  if (!norm(a.unit) || norm(a.brand) !== norm(b.brand) || norm(a.unit) !== norm(b.unit)) return false;

  const versionA = norm(a.version);
  const versionB = norm(b.version);
  if (versionA && versionB && versionA !== versionB) return false;

  const yearA = digits(a.yearLabel);
  const yearB = digits(b.yearLabel);
  if (yearA !== null && yearB !== null && yearA !== yearB) return false;

  const kmA = digits(a.kmLabel);
  const kmB = digits(b.kmLabel);
  if (kmA !== null && kmB !== null && Math.abs(kmA - kmB) > Math.max(2000, Math.max(kmA, kmB) * 0.05)) return false;

  return true;
}

/** El unico candidato que es el mismo auto. Con cero o con dos o mas no se decide nada. */
export function findOnlyMatch<T extends CarIdentity>(car: CarIdentity, candidates: T[]): T | null {
  const matches = candidates.filter((candidate) => isSameCar(car, candidate));
  return matches.length === 1 ? matches[0] : null;
}

/** Cuantos registros sin fila se pueden limpiar solos sobre el total con fila en la planilla. */
export function canAutoClean(orphanCount: number, linkedCount: number) {
  if (!orphanCount) return true;
  if (!linkedCount) return false;
  return orphanCount <= Math.max(3, Math.floor(linkedCount * MAX_AUTO_CLEANUP_RATIO));
}

