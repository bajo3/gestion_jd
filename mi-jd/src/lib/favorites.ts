import { api } from "./api";
import { referencePrice } from "./catalog";
import { haptic } from "./haptics";
import { useSession } from "./session";
import { toast } from "@/components/Toast";
import type { CatalogItem } from "./types";

/** Favoritos con cambio inmediato en pantalla; si el servidor falla, se vuelve atras. */
export function useFavorites() {
  const { me, patchMe, refresh } = useSession();
  const favorites = me?.favorites ?? [];

  const favoriteOf = (id: string) => favorites.find((f) => f.price_list_id === id);
  const isFavorite = (id: string) => Boolean(favoriteOf(id));

  async function toggle(item: CatalogItem) {
    const on = !isFavorite(item.id);
    if (on) haptic.success();
    else haptic.select();
    patchMe((m) => ({
      ...m,
      favorites: on
        ? [{ price_list_id: item.id, precio_al_guardar: referencePrice(item), created_at: new Date().toISOString() }, ...m.favorites]
        : m.favorites.filter((f) => f.price_list_id !== item.id),
    }));
    if (on) toast("Guardada. Te avisamos si baja de precio.");
    try {
      if (on) await api.addFavorite(item.id);
      else await api.removeFavorite(item.id);
    } catch (err) {
      toast(err instanceof Error ? err.message : "No se pudo guardar.", "danger");
      void refresh();
    }
  }

  return { favorites, favoriteOf, isFavorite, toggle };
}
