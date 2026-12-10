import {
  isSheetBrandHeader,
  isSheetRowEmpty,
  normalizeSheetValues,
  priceListItemToInput,
  priceStatusFromText,
  priceStatusToSheetText,
  priceListItemToSheetValues,
  sheetValuesSignature,
  sheetValuesToPriceListInput,
} from "@/lib/priceList";
import { readStorage, writeStorage } from "@/lib/storage";
import { generateId } from "@/lib/utils";
import { ARCHIVED_SNAPSHOT, assignSheetRows, canAutoClean, findOnlyMatch, MAX_IDENTITY_EDITS } from "@/lib/priceListCleanup";
import { isSupabaseConfigured, supabase } from "@/services/supabaseClient";
import { syncToSheet } from "@/services/sheetsSyncService";
import { emptyPriceListItem, type PriceCurrency, type PriceListItem, type PriceListItemInput } from "@/types/priceList";

const STORAGE_KEY = "gestion-jd-lista-precios";
const PRICE_LIST_TABLE = "gestion_jd_lista_precios";
const APP_SOURCE = "gestion_jd";

type DbPriceListItem = {
  id: string;
  app_source: string;
  brand: string;
  unit: string;
  year_label?: string | null;
  km_label?: string | null;
  version?: string | null;
  color?: string | null;
  fuel?: string | null;
  traction?: string | null;
  gearbox?: string | null;
  displacement?: string | null;
  cash_price?: number | string | null;
  list_price?: number | string | null;
  currency?: string | null;
  control_mark?: string | null;
  photo_url?: string | null;
  photos?: string[] | null;
  is_public?: boolean | null;
  sheet_row?: number | null;
  sheet_snapshot?: string | null;
  sort_order?: number | null;
  created_at: string;
  updated_at: string;
};

function toNumber(value: number | string | null | undefined) {
  if (value === null || value === undefined || value === "") return null;
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : null;
}

function toCurrency(value: string | null | undefined): PriceCurrency {
  return value === "USD" ? "USD" : "ARS";
}

function mapDbItem(item: DbPriceListItem): PriceListItem {
  return {
    id: item.id,
    brand: item.brand ?? "",
    unit: item.unit ?? "",
    yearLabel: item.year_label ?? "",
    kmLabel: item.km_label ?? "",
    version: item.version ?? "",
    color: item.color ?? "",
    fuel: item.fuel ?? "",
    traction: item.traction ?? "",
    gearbox: item.gearbox ?? "",
    displacement: item.displacement ?? "",
    cashPrice: toNumber(item.cash_price),
    listPrice: toNumber(item.list_price),
    currency: toCurrency(item.currency),
    controlMark: item.control_mark ?? "",
    photoUrl: item.photo_url ?? "",
    photos: Array.isArray(item.photos) && item.photos.length ? item.photos : item.photo_url ? [item.photo_url] : [],
    isPublic: item.is_public !== false,
    sheetRow: toNumber(item.sheet_row),
    sheetSnapshot: item.sheet_snapshot ?? "",
    sortOrder: Number.isFinite(item.sort_order) ? Number(item.sort_order) : 0,
    createdAt: item.created_at,
    updatedAt: item.updated_at,
  };
}

function itemPayload(input: PriceListItemInput) {
  return {
    app_source: APP_SOURCE,
    brand: input.brand.trim(),
    unit: input.unit.trim(),
    year_label: input.yearLabel.trim() || null,
    km_label: input.kmLabel.trim() || null,
    version: input.version.trim() || null,
    color: input.color.trim() || null,
    fuel: input.fuel.trim() || null,
    traction: input.traction.trim() || null,
    gearbox: input.gearbox.trim() || null,
    displacement: input.displacement.trim() || null,
    cash_price: input.cashPrice,
    list_price: input.listPrice,
    currency: input.currency,
    control_mark: input.controlMark.trim() || null,
    photo_url: input.photoUrl.trim() || null,
    is_public: input.isPublic,
    sheet_row: input.sheetRow,
    sort_order: input.sortOrder,
  };
}

/** Ordena por marca y, dentro de cada marca, por el orden manual de la planilla. */
export function sortPriceListItems(items: PriceListItem[]) {
  return [...items].sort((a, b) => {
    const byBrand = a.brand.localeCompare(b.brand, "es");
    if (byBrand !== 0) return byBrand;
    if (a.sortOrder !== b.sortOrder) return a.sortOrder - b.sortOrder;
    return a.unit.localeCompare(b.unit, "es");
  });
}

function readLocalItems() {
  const stored = readStorage<PriceListItem[]>(STORAGE_KEY, []);
  return Array.isArray(stored) ? stored : [];
}

function saveLocalItems(items: PriceListItem[]) {
  writeStorage(STORAGE_KEY, sortPriceListItems(items));
}

/**
 * Devuelve la lista completa. Cuando Supabase responde, la cachea en el
 * navegador para que el catalogo siga visible aunque se caiga la conexion.
 */
export async function listPriceListItems({ onlyPublic = false } = {}) {
  if (isSupabaseConfigured && supabase) {
    try {
      let query = supabase.from(PRICE_LIST_TABLE).select("*").eq("app_source", APP_SOURCE);
      if (onlyPublic) query = query.eq("is_public", true);

      const { data, error } = await query
        .order("brand", { ascending: true })
        .order("sort_order", { ascending: true });

      if (!error && data) {
        const items = sortPriceListItems((data as DbPriceListItem[]).map(mapDbItem));
        if (!onlyPublic) saveLocalItems(items);
        return items;
      }
    } catch {
      // Cae al cache local.
    }
  }

  const localItems = sortPriceListItems(readLocalItems());
  return onlyPublic ? localItems.filter((item) => item.isPublic) : localItems;
}

export function priceListItemSignature(item: PriceListItem | PriceListItemInput) {
  return sheetValuesSignature(priceListItemToSheetValues(item));
}

/**
 * Anota que este vehiculo y su fila de la planilla estan alineados.
 * El snapshot es lo que despues permite distinguir quien cambio que.
 */
async function markSheetSynced(item: PriceListItem, sheetRow: number | null, snapshot: string) {
  if (!isSupabaseConfigured || !supabase) return null;

  try {
    const { data, error } = await supabase
      .from(PRICE_LIST_TABLE)
      .update({ sheet_row: sheetRow ?? item.sheetRow, sheet_snapshot: snapshot })
      .eq("id", item.id)
      .eq("app_source", APP_SOURCE)
      .select("*")
      .single();

    if (error || !data) return null;
    return mapDbItem(data as DbPriceListItem);
  } catch {
    return null;
  }
}

/** Empuja el vehiculo a la planilla: reescribe su fila o la crea si no tiene. */
async function pushItemToSheet(item: PriceListItem) {
  // Archivado porque ya no esta en la planilla: editarlo no lo vuelve a agregar alla.
  if (!item.sheetRow && item.sheetSnapshot === ARCHIVED_SNAPSHOT) return { sheet: null, item };

  const values = priceListItemToSheetValues(item);
  const sheet = item.sheetRow
    ? await syncToSheet({ action: "update", sheetRow: item.sheetRow, values })
    : await syncToSheet({ action: "append", values });

  if (!sheet.ok) return { sheet, item };

  const synced = await markSheetSynced(item, sheet.sheetRow ?? item.sheetRow, sheetValuesSignature(values));
  return { sheet, item: synced ?? item };
}

export async function createPriceListItem(input: PriceListItemInput) {
  if (isSupabaseConfigured && supabase) {
    try {
      const { data, error } = await supabase
        .from(PRICE_LIST_TABLE)
        .insert(itemPayload(input))
        .select("*")
        .single();

      if (!error && data) {
        // La planilla asigna la fila; recien ahi sabemos que sheetRow guardar.
        const { item, sheet } = await pushItemToSheet(mapDbItem(data as DbPriceListItem));
        saveLocalItems([...readLocalItems(), item]);
        return { item, persisted: true, sheet };
      }
    } catch {
      // Cae al guardado local.
    }
  }

  const now = new Date().toISOString();
  const item: PriceListItem = {
    ...input,
    id: generateId(),
    photos: input.photoUrl ? [input.photoUrl] : [],
    sheetSnapshot: "",
    createdAt: now,
    updatedAt: now,
  };
  saveLocalItems([...readLocalItems(), item]);
  return { item, persisted: false, sheet: null };
}

export async function updatePriceListItem(id: string, input: PriceListItemInput) {
  if (isSupabaseConfigured && supabase) {
    try {
      const { data, error } = await supabase
        .from(PRICE_LIST_TABLE)
        .update(itemPayload(input))
        .eq("id", id)
        .eq("app_source", APP_SOURCE)
        .select("*")
        .single();

      if (!error && data) {
        const { item, sheet } = await pushItemToSheet(mapDbItem(data as DbPriceListItem));
        saveLocalItems(readLocalItems().map((current) => (current.id === id ? item : current)));
        return { item, persisted: true, sheet };
      }
    } catch {
      // Cae al guardado local.
    }
  }

  const current = readLocalItems().find((item) => item.id === id);
  const item: PriceListItem = {
    ...input,
    id,
    photos: current?.photos ?? (input.photoUrl ? [input.photoUrl] : []),
    sheetSnapshot: current?.sheetSnapshot ?? "",
    createdAt: current?.createdAt ?? new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  };
  saveLocalItems(readLocalItems().map((entry) => (entry.id === id ? item : entry)));
  return { item, persisted: false, sheet: null };
}

export async function deletePriceListItem(id: string) {
  const current = readLocalItems().find((item) => item.id === id);
  let persisted = false;

  if (isSupabaseConfigured && supabase) {
    try {
      const { error } = await supabase
        .from(PRICE_LIST_TABLE)
        .delete()
        .eq("id", id)
        .eq("app_source", APP_SOURCE);

      persisted = !error;
    } catch {
      persisted = false;
    }
  }

  saveLocalItems(readLocalItems().filter((item) => item.id !== id));

  // Se vacia la fila en lugar de eliminarla: borrarla correria todas las de abajo
  // y dejaria mal el sheetRow del resto de los vehiculos.
  const sheet =
    persisted && current?.sheetRow
      ? await syncToSheet({ action: "clear", sheetRow: current.sheetRow })
      : null;

  return { persisted, sheet };
}

// --- Traer cambios hechos a mano en la planilla ---------------------------

export type SheetConflict = {
  item: PriceListItem;
  /** Como quedaria el vehiculo si ganara la planilla. */
  sheetInput: PriceListItemInput;
  sheetSignature: string;
};

export type SheetPullResult = {
  /** Vehiculos que solo cambiaron en la planilla y ya se importaron. */
  imported: PriceListItem[];
  /** Vehiculos que la planilla tiene bajo otra marca: se movieron a la que dice la planilla. */
  rebranded: PriceListItem[];
  /**
   * Vehiculos de la app cuya fila en la planilla ahora esta vacia o es un titulo de marca y que
   * NO se limpiaron solos (demasiados de golpe, o fallo la base): los resuelve el usuario.
   */
  orphans: PriceListItem[];
  /** Filas que se movieron en la planilla: el registro de siempre paso a la fila nueva. */
  reattached: PriceListItem[];
  /** Copias viejas de autos que siguen en la planilla: se fundieron en el registro vigente y se borraron. */
  removedCopies: { copy: PriceListItem; into: PriceListItem }[];
  /** Autos que ya no estan en la planilla: quedaron archivados como vendidos, no se borraron. */
  archived: PriceListItem[];
  /** Filas pintadas de amarillo en la planilla (ventas cerradas, o lo que se pinte a mano). */
  highlightedRows: number[];
  /** Filas nuevas de la planilla, dadas de alta como vehiculos. */
  created: PriceListItem[];
  /** Vehiculos que se editaron de los dos lados: los resuelve el usuario. */
  conflicts: SheetConflict[];
  skipped?: boolean;
  error?: string;
};

export const EMPTY_SHEET_PULL: SheetPullResult = {
  imported: [],
  rebranded: [],
  orphans: [],
  reattached: [],
  removedCopies: [],
  archived: [],
  highlightedRows: [],
  created: [],
  conflicts: [],
};

/** Guarda en Supabase una fila importada de la planilla, sin volver a escribirla ahi. */
async function applySheetImport(item: PriceListItem, input: PriceListItemInput, signature: string) {
  if (!isSupabaseConfigured || !supabase) return null;

  try {
    const { data, error } = await supabase
      .from(PRICE_LIST_TABLE)
      .update({ ...itemPayload(input), sheet_snapshot: signature })
      .eq("id", item.id)
      .eq("app_source", APP_SOURCE)
      .select("*")
      .single();

    if (error || !data) return null;
    return mapDbItem(data as DbPriceListItem);
  } catch {
    return null;
  }
}

/** Cambia solo la marca de un vehiculo, sin tocar su fila ni su snapshot. */
async function applyBrand(item: PriceListItem, brand: string) {
  if (!isSupabaseConfigured || !supabase) return null;

  try {
    const { data, error } = await supabase
      .from(PRICE_LIST_TABLE)
      .update({ brand })
      .eq("id", item.id)
      .eq("app_source", APP_SOURCE)
      .select("*")
      .single();

    if (error || !data) return null;
    return mapDbItem(data as DbPriceListItem);
  } catch {
    return null;
  }
}

/** La marca de un vehiculo es el ultimo titulo de marca que aparece arriba suyo. */
function brandForRow(rows: string[][], rowIndex: number) {
  for (let index = rowIndex - 1; index >= 0; index -= 1) {
    if (isSheetBrandHeader(rows[index] ?? [])) return (rows[index][0] ?? "").trim().toUpperCase();
  }
  return "";
}

/**
 * Lee la planilla y decide, fila por fila, de que lado hubo cambios comparando
 * contra el snapshot guardado:
 *
 * - nadie cambio nada        -> no se toca
 * - solo cambio la planilla  -> se importa solo
 * - solo cambio la web       -> se reescribe la fila (recupera un push fallido)
 * - cambiaron los dos        -> conflicto, lo resuelve el usuario
 *
 * Las filas de marca y las vacias se ignoran; las filas nuevas se dan de alta.
 */
export async function pullSheetChanges(items: PriceListItem[]): Promise<SheetPullResult> {
  const sheet = await syncToSheet({ action: "read" });
  if (!sheet.ok) {
    return { ...EMPTY_SHEET_PULL, skipped: sheet.skipped, error: sheet.error };
  }

  const rows = sheet.rows ?? [];
  const bySheetRow = new Map(items.filter((item) => item.sheetRow).map((item) => [item.sheetRow, item]));

  // Sin ningun sheet_row no hay forma de saber que fila corresponde a que
  // vehiculo, y cada fila de la planilla se leeria como un alta: la lista
  // entera se duplicaria. Pasa si falta correr la migracion de sheet_row.
  if (items.length && bySheetRow.size === 0) {
    return {
      ...EMPTY_SHEET_PULL,
      error: "Ningun vehiculo tiene asignada su fila de la planilla. Falta correr la migracion sheet_row.",
    };
  }

  const result: SheetPullResult = { ...EMPTY_SHEET_PULL, highlightedRows: sheet.highlightedRows ?? [] };

  // Una planilla sin filas no es "todo borrado": es una lectura rara, no se toca nada.
  if (!rows.length) return result;

  // Cada fila con un auto, con la marca del titulo de arriba.
  const carRows = rows.flatMap((values, index) => {
    if (isSheetRowEmpty(values) || isSheetBrandHeader(values)) return [];
    if ((values[0] ?? "").trim().toUpperCase() === "UNIDAD") return [];
    const sheetRow = index + 1;
    const brand = brandForRow(rows, index);
    const input = sheetValuesToPriceListInput(values, { ...emptyPriceListItem(brand), sheetRow, sortOrder: sheetRow * 10 });
    return [{ ...input, sheetRow, values, brand, input }];
  });

  // El numero de fila no alcanza: si se inserta o se borra una fila, todas las de abajo se corren y
  // cada registro veria el auto de al lado. Se empareja por auto (src/lib/priceListCleanup.ts).
  const linked = items.filter((item) => item.sheetRow);
  const byId = new Map(items.map((item) => [item.id, item]));
  const assignment = assignSheetRows(
    carRows.map(({ brand, unit, version, yearLabel, kmLabel, sheetRow }) => ({ brand, unit, version, yearLabel, kmLabel, sheetRow })),
    linked,
  );

  // Freno: demasiados autos sin fila o demasiadas filas con otro auto escrito encima huele a
  // planilla corrida o leida mal. No se toca nada hasta que la planilla se acomode.
  if (!canAutoClean(assignment.missing.length, linked.length) || assignment.identityEdits.length > MAX_IDENTITY_EDITS) {
    return {
      ...result,
      error:
        `La planilla cambio mucho de golpe (${assignment.missing.length} autos sin fila, ` +
        `${assignment.identityEdits.length} filas con otro auto). No se aplico nada para no mezclar autos: revisa la planilla.`,
    };
  }

  // Mudanzas: primero se liberan las filas (sheet_row es unico) y despues se ocupan las nuevas.
  const moves = [...assignment.byRow].filter(([row, id]) => byId.get(id)?.sheetRow !== row);
  const targetRows = new Set(moves.map(([row]) => row));
  const toRelease = [
    ...moves.map(([, id]) => id),
    ...assignment.missing.filter((id) => targetRows.has(byId.get(id)?.sheetRow ?? -1)),
  ];
  if (toRelease.length) {
    const released = await releaseSheetRows(toRelease);
    if (!released) return { ...result, error: "No se pudieron reacomodar las filas de la planilla en la base." };
  }

  for (const row of carRows) {
    const { sheetRow, values, brand } = row;
    const id = assignment.byRow.get(sheetRow);

    if (!id) {
      // Fila cargada a mano en la planilla: se da de alta como vehiculo nuevo.
      if (!brand) continue;
      const created = await insertImportedItem(row.input, sheetValuesSignature(normalizeSheetValues(values, row.input)));
      if (created) result.created.push(created);
      continue;
    }

    let item = byId.get(id) as PriceListItem;

    if (item.sheetRow !== sheetRow) {
      // Se corrio o se corto y pego: el registro de siempre (fotos, favoritos, solicitudes) se muda.
      const moved = await applyRow(item, sheetRow, brand || item.brand);
      if (!moved) continue;
      item = moved;
      byId.set(item.id, item);
      result.reattached.push(item);
    } else if (brand && item.brand.trim().toUpperCase() !== brand) {
      // La marca no viaja en las columnas: es el titulo que hay arriba de la fila.
      const rebranded = await applyBrand(item, brand);
      if (rebranded) {
        item = rebranded;
        byId.set(item.id, item);
        result.rebranded.push(rebranded);
      }
    }

    const base = priceListItemToInput(item);
    const signature = sheetValuesSignature(normalizeSheetValues(values, base));

    // Sin snapshot no hay con que comparar: pasa la primera vez, con la lista
    // recien importada. Como la base se sembro desde la planilla, la planilla
    // manda, y si ya coinciden solo se adopta el snapshot sin ruido.
    if (!item.sheetSnapshot || item.sheetSnapshot === ARCHIVED_SNAPSHOT) {
      if (signature === priceListItemSignature(item)) {
        await markSheetSynced(item, item.sheetRow, signature);
      } else {
        const imported = await applySheetImport(item, sheetValuesToPriceListInput(values, base), signature);
        if (imported) {
          byId.set(imported.id, imported);
          result.imported.push(imported);
        }
      }
      continue;
    }

    const sheetChanged = signature !== item.sheetSnapshot;
    const webChanged = priceListItemSignature(item) !== item.sheetSnapshot;

    if (!sheetChanged && !webChanged) continue;

    if (sheetChanged && webChanged) {
      result.conflicts.push({
        item,
        sheetInput: sheetValuesToPriceListInput(values, base),
        sheetSignature: signature,
      });
      continue;
    }

    if (sheetChanged) {
      const imported = await applySheetImport(item, sheetValuesToPriceListInput(values, base), signature);
      if (imported) {
        byId.set(imported.id, imported);
        result.imported.push(imported);
      }
      continue;
    }

    // Solo cambio la web: la planilla quedo atras, se reescribe.
    await pushItemToSheet(item);
  }

  if (!assignment.missing.length) return result;

  // Lo que sigue en la planilla, para reconocer las copias viejas.
  const assignedIds = new Set(assignment.byRow.values());
  const live = [...[...assignedIds].map((id) => byId.get(id) as PriceListItem), ...result.created];
  const pending = assignment.missing.map((id) => byId.get(id) as PriceListItem);

  const cleaned = await cleanUpOrphans(pending, live);
  result.removedCopies = cleaned.removedCopies;
  result.archived = cleaned.archived;
  result.orphans = cleaned.failed;
  return result;
}

/** Deja sin fila a estos registros, para poder mudarlos sin chocar con el indice unico de sheet_row. */
async function releaseSheetRows(ids: string[]) {
  if (!isSupabaseConfigured || !supabase) return false;
  try {
    const { error } = await supabase.from(PRICE_LIST_TABLE).update({ sheet_row: null }).in("id", ids).eq("app_source", APP_SOURCE);
    return !error;
  } catch {
    return false;
  }
}

/** Muda un registro a otra fila de la planilla (y a la marca de esa fila), sin tocar sus datos. */
async function applyRow(item: PriceListItem, sheetRow: number, brand: string) {
  if (!isSupabaseConfigured || !supabase) return null;
  try {
    const { data, error } = await supabase
      .from(PRICE_LIST_TABLE)
      .update({ sheet_row: sheetRow, sort_order: sheetRow * 10, brand })
      .eq("id", item.id)
      .eq("app_source", APP_SOURCE)
      .select("*")
      .single();
    if (error || !data) return null;
    return mapDbItem(data as DbPriceListItem);
  } catch {
    return null;
  }
}

/**
 * Registros cuya fila de la planilla quedo vacia: si el auto sigue en otra fila (live) la copia se
 * funde en el vigente y se borra; si no, se archiva como vendido. Lo que falla queda en failed.
 */
export async function cleanUpOrphans(orphans: PriceListItem[], live: PriceListItem[]) {
  const removedCopies: { copy: PriceListItem; into: PriceListItem }[] = [];
  const archived: PriceListItem[] = [];
  const failed: PriceListItem[] = [];

  for (const orphan of orphans) {
    const twin = findOnlyMatch(orphan, live);
    if (twin) {
      const into = await mergeCopyInto(orphan, twin);
      if (into) removedCopies.push({ copy: orphan, into });
      else failed.push(orphan);
      continue;
    }

    const done = await archiveItem(orphan);
    if (done) archived.push(done);
    else failed.push(orphan);
  }

  return { removedCopies, archived, failed };
}

/**
 * Pinta de amarillo (o despinta) la fila del vehiculo en la planilla. El amarillo vive solo
 * en la planilla: asi tambien vale el que se pinta a mano desde Google Sheets.
 */
export async function setItemHighlight(item: PriceListItem, on: boolean) {
  if (!item.sheetRow) return { ok: false, error: "Este vehiculo todavia no tiene fila en la planilla." } as const;
  return syncToSheet({ action: "highlight", sheetRow: item.sheetRow, on });
}

/** Errores de PostgREST/Postgres que significan "esa tabla todavia no existe" (falta la migracion). */
function isMissingTable(error: { code?: string } | null) {
  return Boolean(error && ["42P01", "PGRST205", "PGRST200"].includes(error.code ?? ""));
}

/**
 * Funde una copia vieja en el registro que sigue en la planilla y la borra: las solicitudes y
 * favoritos de Mi JD pasan al vigente, y si el vigente no tiene fotos se queda con las de la copia.
 * Si algo falla no borra nada.
 */
async function mergeCopyInto(copy: PriceListItem, keep: PriceListItem) {
  if (!isSupabaseConfigured || !supabase) return null;

  try {
    let into = keep;
    if (!keep.photos.length && copy.photos.length) {
      const { data, error } = await supabase
        .from(PRICE_LIST_TABLE)
        .update({ photos: copy.photos, photo_url: copy.photos[0] })
        .eq("id", keep.id)
        .eq("app_source", APP_SOURCE)
        .select("*")
        .single();
      if (error || !data) return null;
      into = mapDbItem(data as DbPriceListItem);
    }

    const requests = await supabase
      .from("gestion_jd_client_requests")
      .update({ price_list_id: keep.id })
      .eq("price_list_id", copy.id);
    if (requests.error && !isMissingTable(requests.error)) return null;

    // Un cliente que ya tenia de favorito al vigente no puede tener dos veces el mismo: ese
    // favorito de la copia se va con ella (on delete cascade).
    const keepFavs = await supabase.from("gestion_jd_favorites").select("client_id").eq("price_list_id", keep.id);
    if (keepFavs.error && !isMissingTable(keepFavs.error)) return null;
    if (!keepFavs.error) {
      const already = (keepFavs.data ?? []).map((row: { client_id: string }) => row.client_id);
      let favs = supabase.from("gestion_jd_favorites").update({ price_list_id: keep.id }).eq("price_list_id", copy.id);
      if (already.length) favs = favs.not("client_id", "in", `(${already.join(",")})`);
      const moved = await favs;
      if (moved.error) return null;
    }

    const { error } = await supabase.from(PRICE_LIST_TABLE).delete().eq("id", copy.id).eq("app_source", APP_SOURCE);
    if (error) return null;

    saveLocalItems(readLocalItems().filter((item) => item.id !== copy.id).map((item) => (item.id === into.id ? into : item)));
    return into;
  } catch {
    return null;
  }
}

/**
 * Un auto que ya no esta en la planilla (vendido o borrado alla) queda archivado: vendido, fuera
 * del catalogo de Mi JD y sin fila. Se conserva con su historial, fotos y referencias.
 */
async function archiveItem(item: PriceListItem) {
  if (!isSupabaseConfigured || !supabase) return null;

  try {
    const controlMark = priceStatusFromText(item.controlMark) === "vendido" ? item.controlMark : priceStatusToSheetText("vendido");
    const { data, error } = await supabase
      .from(PRICE_LIST_TABLE)
      .update({ sheet_row: null, sheet_snapshot: ARCHIVED_SNAPSHOT, is_public: false, control_mark: controlMark })
      .eq("id", item.id)
      .eq("app_source", APP_SOURCE)
      .select("*")
      .single();

    if (error || !data) return null;
    const archived = mapDbItem(data as DbPriceListItem);
    saveLocalItems(readLocalItems().map((entry) => (entry.id === archived.id ? archived : entry)));
    return archived;
  } catch {
    return null;
  }
}

/** Alta de un vehiculo que aparecio a mano en la planilla. */
async function insertImportedItem(input: PriceListItemInput, signature: string) {
  if (!isSupabaseConfigured || !supabase) return null;

  try {
    const { data, error } = await supabase
      .from(PRICE_LIST_TABLE)
      .insert({ ...itemPayload(input), sheet_snapshot: signature })
      .select("*")
      .single();

    if (error || !data) return null;
    return mapDbItem(data as DbPriceListItem);
  } catch {
    return null;
  }
}

/** El usuario eligio que gane la planilla en un conflicto. */
export async function resolveConflictWithSheet(conflict: SheetConflict) {
  const item = await applySheetImport(conflict.item, conflict.sheetInput, conflict.sheetSignature);
  return item ?? conflict.item;
}

/** El usuario eligio que gane la web: se reescribe la fila de la planilla. */
export async function resolveConflictWithWeb(conflict: SheetConflict) {
  const { item } = await pushItemToSheet(conflict.item);
  return item;
}

// --- Fotos del catalogo (Mi JD) ----------------------------------------------

const PHOTOS_BUCKET = "vehicle-files";

/** Sube una foto (ya achicada) de una unidad y devuelve su URL publica. */
export async function uploadCatalogPhoto(itemId: string, file: Blob) {
  if (!supabase) throw new Error("Supabase no esta configurado.");
  const path = `catalogo/${itemId}/${generateId()}.jpg`;
  const { error } = await supabase.storage.from(PHOTOS_BUCKET).upload(path, file, { contentType: "image/jpeg", upsert: false });
  if (error) throw new Error(error.message);
  return supabase.storage.from(PHOTOS_BUCKET).getPublicUrl(path).data.publicUrl;
}

/** Guarda el orden de las fotos. La primera queda tambien como photo_url (portada). */
export async function updatePriceListPhotos(id: string, photos: string[]) {
  if (!supabase) throw new Error("Supabase no esta configurado.");
  const { error } = await supabase
    .from(PRICE_LIST_TABLE)
    .update({ photos, photo_url: photos[0] ?? null })
    .eq("id", id)
    .eq("app_source", APP_SOURCE);
  if (error) {
    if (/photos/.test(error.message)) throw new Error("Falta aplicar la migracion 20261209b_mi_jd_fotos.sql en Supabase.");
    throw new Error(error.message);
  }
  const local = readLocalItems();
  saveLocalItems(local.map((item) => (item.id === id ? { ...item, photos, photoUrl: photos[0] ?? "" } : item)));
}

/** Muestra u oculta una unidad en el catalogo de Mi JD. No toca la planilla (no tiene esa columna). */
export async function setPriceListItemPublic(id: string, isPublic: boolean) {
  if (!supabase) throw new Error("Supabase no esta configurado.");
  const { error } = await supabase
    .from(PRICE_LIST_TABLE)
    .update({ is_public: isPublic })
    .eq("id", id)
    .eq("app_source", APP_SOURCE);
  if (error) throw new Error(error.message);
  saveLocalItems(readLocalItems().map((item) => (item.id === id ? { ...item, isPublic } : item)));
}
