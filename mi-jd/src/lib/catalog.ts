import { useCallback, useEffect, useState } from "react";
import { api, isOffline } from "./api";
import { catalogPrice } from "./config";
import { referencePrice } from "./filters";
import { money } from "./format";
import { keepPublished } from "./lists";
import { readSaved, writeSaved } from "./offline";
import { isZeroKm, specParts, unitTitle, yearValue } from "./units";
import type { CatalogItem, Favorite } from "./types";

export { newestFirst, referencePrice, SORT_LABELS, sortCatalog, type SortKey } from "./filters";
export { brandLabel } from "./units";

let cache: CatalogItem[] | null = null;
/** true si lo de cache vino del servidor en esta apertura (y no del guardado). */
let fresh = false;
let inflight: Promise<CatalogItem[]> | null = null;
const listeners = new Set<(items: CatalogItem[]) => void>();

// Lo guardado se muestra enseguida, mientras llega lo nuevo (o si no hay señal).
const restored = readSaved<CatalogItem[]>("catalogo").then((saved) => {
  if (cache || !saved?.data.length) return;
  cache = saved.data;
  listeners.forEach((fn) => fn(saved.data));
});

function fetchCatalog() {
  inflight ??= api
    .catalogo()
    .then((res) => {
      cache = res.items;
      fresh = true;
      void writeSaved("catalogo", res.items);
      keepPublished(new Set(res.items.map((i) => i.id)));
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
      .catch(async (err: unknown) => {
        await restored;
        // Sin señal pero con catálogo guardado: alcanza con el aviso de la pantalla (OfflineNotice).
        setError(isOffline(err) && cache ? "" : err instanceof Error ? err.message : "No pudimos cargar el catálogo.");
      })
      .finally(() => setLoading(false));
  }, []);

  useEffect(() => {
    if (!fresh) void reload();
  }, [reload]);

  return { items, loading, error, reload };
}

export function catalogTitle(item: Pick<CatalogItem, "brand" | "unit">) {
  return unitTitle(item);
}

export function photosOf(item: Pick<CatalogItem, "photos" | "photo_url">): string[] {
  if (item.photos?.length) return item.photos.filter(Boolean);
  return item.photo_url ? [item.photo_url] : [];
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
  return specParts(item).join(" · ");
}

/** "Toyota Hilux 2023", para mensajes y consultas. */
export function fullTitle(item: CatalogItem) {
  return [catalogTitle(item), yearValue(item) ?? (isZeroKm(item) ? "0 km" : "")].filter(Boolean).join(" ");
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
