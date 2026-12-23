import { api } from "./api";
import { referencePrice } from "./catalog";
import { haptic } from "./haptics";
import { useSession } from "./session";
import { toast } from "@/components/Toast";
import type { CatalogItem, Favorite } from "./types";

/**
 * Favoritos con cambio inmediato en pantalla; si el servidor falla, se vuelve atras.
 * Sin cuenta quedan en el telefono, y al ingresar pasan a la cuenta (ver session.tsx).
 */
export function useFavorites() {
  const { signedIn, favorites, setGuestFavorites, patchMe, refresh } = useSession();

  const favoriteOf = (id: string) => favorites.find((f) => f.price_list_id === id);
  const isFavorite = (id: string) => Boolean(favoriteOf(id));

  async function toggle(item: CatalogItem) {
    const on = !isFavorite(item.id);
    if (on) haptic.success();
    else haptic.select();
    const change = (list: Favorite[]) =>
      on
        ? [{ price_list_id: item.id, precio_al_guardar: referencePrice(item), created_at: new Date().toISOString() }, ...list]
        : list.filter((f) => f.price_list_id !== item.id);

    if (!signedIn) {
      setGuestFavorites(change(favorites));
      if (on) toast("Guardada en tus favoritos.");
      return;
    }
    patchMe((m) => ({ ...m, favorites: change(m.favorites) }));
    if (on) toast("Guardada. Te avisamos si baja de precio.");
    try {
      if (on) await api.addFavorite(item.id);
      else await api.removeFavorite(item.id);
    } catch (err) {
      toast(err instanceof Error ? err.message : "No se pudo guardar.", "danger");
      patchMe((m) => ({ ...m, favorites }));
      void refresh();
    }
  }

  return { favorites, favoriteOf, isFavorite, toggle };
}
