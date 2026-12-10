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


/**
 * Mismo lugar de la planilla: misma unidad, version (vacia vale para cualquiera) y año. No mira
 * marca (el titulo de arriba se puede corregir) ni km (se actualizan). Si esto no da, en esa fila
 * hay otro auto: no se le pisan los datos al registro que tenia ese numero de fila.
 */
export function isSameSlot(item: CarIdentity, row: CarIdentity) {
  if (norm(item.unit) !== norm(row.unit)) return false;
  const versionA = norm(item.version);
  const versionB = norm(row.version);
  if (versionA && versionB && versionA !== versionB) return false;
  const yearA = digits(item.yearLabel);
  const yearB = digits(row.yearLabel);
  return yearA === null || yearB === null || yearA === yearB;
}

export type SheetRowCar = CarIdentity & { sheetRow: number };
export type LinkedCar = CarIdentity & { id: string; sheetRow: number | null };

export type RowAssignment = {
  /** sheetRow -> id del registro que es ese auto. */
  byRow: Map<number, string>;
  /** Filas que quedaron con el registro de siempre pero con otro auto escrito (unidad/version/año): ediciones a mano. */
  identityEdits: number[];
  /** Filas con un auto que no tiene registro: altas. */
  newRows: number[];
  /** Registros que no estan en ninguna fila: vendidos, borrados o copias viejas. */
  missing: string[];
};

/**
 * Decide que registro corresponde a cada fila de la planilla. El numero de fila no alcanza: si se
 * inserta o se borra una fila, todas las de abajo se corren y cada registro veria el auto de al lado.
 *
 * 1. Fila con su registro de siempre y el mismo auto: se queda.
 * 2. Entre filas y registros sin pareja, el que es el mismo auto de forma unica (los dos lados):
 *    el registro se muda a esa fila (corrimiento, cortar y pegar).
 * 3. Fila cuyo registro de siempre sigue sin pareja: es una edicion a mano de ese auto.
 * 4. Lo que sobra: filas nuevas y registros que ya no estan.
 */
export function assignSheetRows(rows: SheetRowCar[], items: LinkedCar[]): RowAssignment {
  const byRow = new Map<number, string>();
  const used = new Set<string>();
  const itemAtRow = new Map(items.filter((item) => item.sheetRow).map((item) => [item.sheetRow as number, item]));

  for (const row of rows) {
    const item = itemAtRow.get(row.sheetRow);
    // Los autos con gemelos identicos se reparten en el paso 2, por orden.
    const hasTwin = (candidate: LinkedCar) => items.some((other) => other.id !== candidate.id && isSameCar(other, candidate));
    if (item && isSameSlot(item, row) && !hasTwin(item)) {
      byRow.set(row.sheetRow, item.id);
      used.add(item.id);
    }
  }

  const freeRows = () => rows.filter((row) => !byRow.has(row.sheetRow));
  const freeItems = () => items.filter((item) => !used.has(item.id));

  // Autos iguales (tres T-Cross 0km) se reparten en el mismo orden en que estaban: un
  // corrimiento no cambia el orden relativo de las filas.
  const rowsLeft = freeRows();
  const itemsLeft = freeItems();
  const rowsFor = (item: LinkedCar) => rowsLeft.filter((row) => isSameCar(item, row));
  const itemsFor = (row: SheetRowCar) => itemsLeft.filter((item) => isSameCar(item, row));
  const key = (list: { sheetRow: number }[]) => list.map((row) => row.sheetRow).join(",");

  for (const item of itemsLeft) {
    if (used.has(item.id)) continue;
    const candidateRows = rowsFor(item).filter((row) => !byRow.has(row.sheetRow));
    if (!candidateRows.length) continue;

    const group = itemsLeft.filter(
      (entry) => !used.has(entry.id) && key(rowsFor(entry).filter((row) => !byRow.has(row.sheetRow))) === key(candidateRows),
    );
    // Si alguna de esas filas tambien es otro auto de afuera del grupo, no se decide nada.
    const closed = candidateRows.every((row) => itemsFor(row).every((entry) => used.has(entry.id) || group.includes(entry)));
    if (!closed) continue;

    // Si sobran registros, quedan afuera primero los que ya no tenian una de estas filas (copias viejas).
    const rowSet = new Set(candidateRows.map((row) => row.sheetRow));
    const byOrder = (a: LinkedCar, b: LinkedCar) => (a.sheetRow ?? 0) - (b.sheetRow ?? 0);
    const kept = [...group]
      .sort((a, b) => Number(rowSet.has(b.sheetRow ?? -1)) - Number(rowSet.has(a.sheetRow ?? -1)) || byOrder(a, b))
      .slice(0, candidateRows.length);
    const sortedItems = kept.sort(byOrder);
    const count = sortedItems.length;
    for (let index = 0; index < count; index += 1) {
      byRow.set(candidateRows[index].sheetRow, sortedItems[index].id);
      used.add(sortedItems[index].id);
    }
  }

  const identityEdits: number[] = [];
  for (const row of freeRows()) {
    const item = itemAtRow.get(row.sheetRow);
    if (item && !used.has(item.id)) {
      byRow.set(row.sheetRow, item.id);
      used.add(item.id);
      identityEdits.push(row.sheetRow);
    }
  }

  return {
    byRow,
    identityEdits,
    newRows: freeRows().map((row) => row.sheetRow),
    missing: freeItems().map((item) => item.id),
  };
}

/** Mas de estas ediciones de identidad de golpe huele a planilla corrida: las decide el usuario. */
export const MAX_IDENTITY_EDITS = 2;
