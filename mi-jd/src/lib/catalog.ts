import { useCallback, useEffect, useState } from "react";
import { api } from "./api";
import { CATALOG_PRICE } from "./config";
import { money } from "./format";
import type { CatalogItem } from "./types";

let cache: CatalogItem[] | null = null;

export function useCatalog() {
  const [items, setItems] = useState<CatalogItem[]>(cache ?? []);
  const [loading, setLoading] = useState(!cache);
  const [error, setError] = useState("");

  const load = useCallback(() => {
    setLoading(true);
    return api
      .catalogo()
      .then((res) => {
        cache = res.items;
        setItems(res.items);
        setError("");
      })
      .catch((err: unknown) => setError(err instanceof Error ? err.message : "No pudimos cargar el catálogo."))
      .finally(() => setLoading(false));
  }, []);

  useEffect(() => {
    if (!cache) void load();
  }, [load]);

  return { items, loading, error, reload: load };
}

export function catalogTitle(item: CatalogItem) {
  return [item.brand, item.unit].filter(Boolean).join(" ");
}

/** Precio con el que se compara una baja (mismo criterio que el trigger de la base). */
export function referencePrice(item: Pick<CatalogItem, "cash_price" | "list_price">) {
  return item.cash_price ?? item.list_price ?? null;
}

export function priceLines(item: CatalogItem): string[] {
  const cash = item.cash_price ? `Contado ${money(item.cash_price, item.currency)}` : "";
  const list = item.list_price ? `Lista ${money(item.list_price, item.currency)}` : "";
  if (CATALOG_PRICE === "contado") return [cash || list].filter(Boolean);
  if (CATALOG_PRICE === "lista") return [list || cash].filter(Boolean);
  return [cash, list].filter(Boolean);
}
