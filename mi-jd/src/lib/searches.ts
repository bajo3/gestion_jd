import { api } from "./api";
import { haptic } from "./haptics";
import { useSession } from "./session";
import { toast } from "@/components/Toast";
import { brandLabel } from "./catalog";
import type { SavedSearch } from "./types";

/** Cómo se muestra una búsqueda guardada: "Toyota hilux srv". */
export function searchLabel(s: { texto: string; marca: string }) {
  return [s.marca ? brandLabel(s.marca) : "", s.texto].filter(Boolean).join(" ") || "Cualquier auto";
}

const same = (s: SavedSearch, texto: string, marca: string) => s.texto.toLowerCase() === texto.trim().replace(/\s+/g, " ").toLowerCase() && s.marca === marca;

/** "Avisame cuando entre": se guarda en el servidor y el aviso llega por notificación. */
export function useSavedSearches() {
  const { me, patchMe, refresh } = useSession();
  const searches = me?.busquedas ?? [];

  const isSaved = (texto: string, marca: string) => searches.some((s) => same(s, texto, marca));

  async function save(texto: string, marca: string) {
    if (isSaved(texto, marca)) return;
    haptic.success();
    try {
      const { busqueda } = await api.addSearch(texto, marca);
      if (busqueda) patchMe((m) => ({ ...m, busquedas: [busqueda, ...(m.busquedas ?? []).filter((s) => s.id !== busqueda.id)] }));
      toast("Listo. Te avisamos cuando entre.");
    } catch (err) {
      toast(err instanceof Error ? err.message : "No se pudo guardar.", "danger");
    }
  }

  async function remove(id: string) {
    haptic.select();
    patchMe((m) => ({ ...m, busquedas: (m.busquedas ?? []).filter((s) => s.id !== id) }));
    try {
      await api.removeSearch(id);
    } catch (err) {
      toast(err instanceof Error ? err.message : "No se pudo borrar.", "danger");
      void refresh();
    }
  }

  return { searches, isSaved, save, remove };
}
