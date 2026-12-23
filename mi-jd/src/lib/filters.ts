// Filtros y orden del catálogo (sin dependencias de Expo, para probarlos con node).
import { fuelKey, gearboxKey, is4x4, isZeroKm, kmValue, yearValue, type FuelKey, type GearboxKey } from "./units.ts";
import type { CatalogItem } from "./types.ts";

export type Currency = "ARS" | "USD";

export type Filters = {
  estado: "" | "0km" | "usado";
  moneda: "" | Currency;
  /** Precio hasta, en la moneda elegida. */
  precioMax: number | null;
  anioMin: number | null;
  kmMax: number | null;
  combustibles: FuelKey[];
  caja: "" | GearboxKey;
  cuatroPorCuatro: boolean;
};

export const NO_FILTERS: Filters = { estado: "", moneda: "", precioMax: null, anioMin: null, kmMax: null, combustibles: [], caja: "", cuatroPorCuatro: false };

export const PRICE_STEPS: Record<Currency, number[]> = {
  ARS: [15_000_000, 20_000_000, 30_000_000, 45_000_000, 60_000_000],
  USD: [15_000, 20_000, 25_000, 35_000, 50_000],
};
export const YEAR_STEPS = [2012, 2015, 2018, 2021, 2024];
export const KM_STEPS = [50_000, 100_000, 150_000, 200_000];

/** Precio con el que se ordena, filtra y compara una baja (mismo criterio que el trigger de la base). */
export function referencePrice(item: Pick<CatalogItem, "cash_price" | "list_price">) {
  return item.cash_price ?? item.list_price ?? null;
}

const currencyOf = (item: CatalogItem): Currency => (item.currency === "USD" ? "USD" : "ARS");

export function matches(item: CatalogItem, f: Filters) {
  const zero = isZeroKm(item);
  if (f.estado === "0km" && !zero) return false;
  if (f.estado === "usado" && zero) return false;
  if (f.moneda && currencyOf(item) !== f.moneda) return false;
  if (f.moneda && f.precioMax !== null) {
    const price = referencePrice(item);
    if (price === null || price > f.precioMax) return false;
  }
  if (f.anioMin !== null) {
    const year = yearValue(item);
    // Un 0 km sin año cargado es del año: entra en cualquier "desde".
    if (year === null ? !zero : year < f.anioMin) return false;
  }
  if (f.kmMax !== null) {
    const value = zero ? 0 : kmValue(item);
    if (value === null || value > f.kmMax) return false;
  }
  if (f.combustibles.length) {
    const key = fuelKey(item.fuel);
    if (!key || !f.combustibles.includes(key)) return false;
  }
  if (f.caja && gearboxKey(item.gearbox) !== f.caja) return false;
  if (f.cuatroPorCuatro && !is4x4(item)) return false;
  return true;
}

export function countFilters(f: Filters) {
  return [f.estado, f.moneda, f.anioMin !== null, f.kmMax !== null, f.combustibles.length, f.caja, f.cuatroPorCuatro].filter(Boolean).length;
}

export type SortKey = "recomendados" | "ingreso" | "precio_asc" | "precio_desc" | "anio_desc" | "km_asc";
export const SORT_LABELS: Record<SortKey, string> = {
  recomendados: "Recomendados",
  ingreso: "Recién ingresados",
  precio_asc: "Menor precio",
  precio_desc: "Mayor precio",
  anio_desc: "Más nuevos",
  km_asc: "Menos kilómetros",
};

/** Compara dejando al final lo que no tiene el dato. */
function by(value: (i: CatalogItem) => number | null, dir: 1 | -1) {
  return (a: CatalogItem, b: CatalogItem) => {
    const x = value(a);
    const y = value(b);
    if (x === null || y === null) return x === y ? 0 : x === null ? 1 : -1;
    return (x - y) * dir;
  };
}

/** US$ 20.000 no es "menor" que $ 15.000.000: cada moneda se ordena aparte, primero pesos. */
function byPrice(dir: 1 | -1) {
  const price = by(referencePrice, dir);
  return (a: CatalogItem, b: CatalogItem) => Number(currencyOf(a) === "USD") - Number(currencyOf(b) === "USD") || price(a, b);
}

export function sortCatalog(items: CatalogItem[], key: SortKey) {
  const list = [...items];
  switch (key) {
    case "ingreso":
      return list.sort((a, b) => String(b.created_at ?? "").localeCompare(String(a.created_at ?? "")));
    case "precio_asc":
      return list.sort(byPrice(1));
    case "precio_desc":
      return list.sort(byPrice(-1));
    case "anio_desc":
      return list.sort(by((i) => yearValue(i) ?? (isZeroKm(i) ? 9999 : null), -1));
    case "km_asc":
      return list.sort(by((i) => (isZeroKm(i) ? 0 : kmValue(i)), 1));
    default:
      return list;
  }
}

export function mixedCurrencies(items: CatalogItem[]) {
  return new Set(items.map(currencyOf)).size > 1;
}

/** Para la fila de Inicio: lo último que entró, y las que todavía no tienen fotos al final. */
export function newestFirst(items: CatalogItem[]) {
  const hasPhotos = (i: CatalogItem) => Boolean(i.photos?.some(Boolean) || i.photo_url);
  const newest = sortCatalog(items, "ingreso");
  return [...newest.filter(hasPhotos), ...newest.filter((i) => !hasPhotos(i))];
}
