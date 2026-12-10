import { useCallback, useEffect, useState } from "react";
import { api } from "./api";
import { catalogPrice } from "./config";
import { kmLabel, money } from "./format";
import type { CatalogItem, Favorite } from "./types";

let cache: CatalogItem[] | null = null;
let inflight: Promise<CatalogItem[]> | null = null;
const listeners = new Set<(items: CatalogItem[]) => void>();

function fetchCatalog() {
  inflight ??= api
    .catalogo()
    .then((res) => {
      cache = res.items;
      listeners.forEach((fn) => fn(res.items));
      return res.items;
    })
    .finally(() => {
      inflight = null;
    });
  return inflight;
}

/** Catalogo compartido entre pantallas (se pide una vez y se refresca a mano). */
export function useCatalog() {
  const [items, setItems] = useState<CatalogItem[]>(cache ?? []);
  const [loading, setLoading] = useState(!cache);
  const [error, setError] = useState("");

  useEffect(() => {
    listeners.add(setItems);
    return () => {
      listeners.delete(setItems);
    };
  }, []);

  const reload = useCallback(() => {
    setLoading(true);
    return fetchCatalog()
      .then(() => setError(""))
      .catch((err: unknown) => setError(err instanceof Error ? err.message : "No pudimos cargar el catálogo."))
      .finally(() => setLoading(false));
  }, []);

  useEffect(() => {
    if (!cache) void reload();
  }, [reload]);

  return { items, loading, error, reload };
}

/** "VOLKSWAGEN" -> "Volkswagen", "MERCEDES-BENZ" -> "Mercedes-Benz"; siglas cortas (BMW, DS) quedan igual. */
export function brandLabel(brand: string | null | undefined) {
  const b = String(brand ?? "").trim();
  if (b.length <= 3 || b !== b.toUpperCase()) return b;
  return b.toLowerCase().replace(/(^|[\s-])(\p{L})/gu, (_, sep: string, ch: string) => sep + ch.toUpperCase());
}

export function catalogTitle(item: Pick<CatalogItem, "brand" | "unit">) {
  return [brandLabel(item.brand), item.unit].filter(Boolean).join(" ");
}

export function photosOf(item: Pick<CatalogItem, "photos" | "photo_url">): string[] {
  if (item.photos?.length) return item.photos.filter(Boolean);
  return item.photo_url ? [item.photo_url] : [];
}

/** Precio con el que se compara una baja (mismo criterio que el trigger de la base). */
export function referencePrice(item: Pick<CatalogItem, "cash_price" | "list_price">) {
  return item.cash_price ?? item.list_price ?? null;
}

/** Precio principal para mostrar grande, y el secundario (si se muestran ambos). */
export function prices(item: CatalogItem): { main: string; mainLabel: string; secondary?: string } {
  const cash = item.cash_price ? money(item.cash_price, item.currency) : "";
  const list = item.list_price ? money(item.list_price, item.currency) : "";
  if (!cash && !list) return { main: "Consultar precio", mainLabel: "" };
  const mode = catalogPrice();
  if (mode === "lista") return { main: list || cash, mainLabel: list ? "Precio de lista" : "Contado" };
  if (mode === "contado") return { main: cash || list, mainLabel: cash ? "Contado" : "Precio de lista" };
  if (cash && list && cash !== list) return { main: cash, mainLabel: "Contado", secondary: `Lista ${list}` };
  return { main: cash || list, mainLabel: cash ? "Contado" : "Precio de lista" };
}

/** Linea corta de datos: "2021 · 45.000 km · Automática". */
export function specLine(item: CatalogItem) {
  const parts = [item.year_label, kmLabel(item.km_label), item.gearbox].filter((v): v is string => Boolean(v && v.trim()));
  // "0 km" suele venir en el año y en los km: se muestra una vez.
  return parts.filter((v, i) => parts.findIndex((o) => o.replace(/\s/g, "").toLowerCase() === v.replace(/\s/g, "").toLowerCase()) === i).join(" · ");
}

const NEW_DAYS = 14;
export function isNew(item: CatalogItem) {
  if (!item.created_at) return false;
  return Date.now() - new Date(item.created_at).getTime() < NEW_DAYS * 86400000;
}

/** Si el cliente la guardo y despues bajo, cuanto bajo. */
export function priceDrop(item: CatalogItem, favorite?: Favorite) {
  const now = referencePrice(item);
  if (!favorite?.precio_al_guardar || !now || now >= favorite.precio_al_guardar) return null;
  return { before: favorite.precio_al_guardar, now, diff: favorite.precio_al_guardar - now };
}

export type SortKey = "recomendados" | "precio_asc" | "precio_desc" | "anio_desc" | "km_asc";
export const SORT_LABELS: Record<SortKey, string> = {
  recomendados: "Recomendados",
  precio_asc: "Menor precio",
  precio_desc: "Mayor precio",
  anio_desc: "Más nuevos",
  km_asc: "Menos kilómetros",
};

function firstNumber(value: string | null | undefined) {
  const match = String(value ?? "").replace(/\./g, "").match(/\d+/);
  return match ? Number(match[0]) : null;
}

/** "0km salon" cuenta como 0 km. */
function kmValue(item: CatalogItem) {
  if (/0\s*km/i.test(item.km_label ?? "") && !/\d{2,}/.test(item.km_label ?? "")) return 0;
  return firstNumber(item.km_label);
}

export function sortCatalog(items: CatalogItem[], key: SortKey) {
  const list = [...items];
  const last = (v: number | null, dir: 1 | -1) => (v === null ? Number.POSITIVE_INFINITY : v * dir);
  switch (key) {
    case "precio_asc":
      return list.sort((a, b) => last(referencePrice(a), 1) - last(referencePrice(b), 1));
    case "precio_desc":
      return list.sort((a, b) => last(referencePrice(a), -1) - last(referencePrice(b), -1));
    case "anio_desc":
      return list.sort((a, b) => last(firstNumber(a.year_label), -1) - last(firstNumber(b.year_label), -1));
    case "km_asc":
      return list.sort((a, b) => last(kmValue(a), 1) - last(kmValue(b), 1));
    default:
      return list;
  }
}
