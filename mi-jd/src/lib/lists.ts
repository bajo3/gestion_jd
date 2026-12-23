// Listas cortas de unidades guardadas en el teléfono: vistas, para comparar y ya consultadas.
import { useSyncExternalStore } from "react";
import { onTokenChange } from "./api";
import { storage } from "./storage";

function createList(key: string, max: number) {
  let ids: string[] = [];
  const listeners = new Set<() => void>();
  let touched = false;

  function set(next: string[], save = true) {
    touched = true;
    ids = next.slice(0, max);
    listeners.forEach((fn) => fn());
    if (save) void storage.set(key, JSON.stringify(ids)).catch(() => undefined);
  }

  void storage.get(key).then((raw) => {
    if (touched || !raw) return;
    try {
      const saved: unknown = JSON.parse(raw);
      if (Array.isArray(saved)) set(saved.filter((v): v is string => typeof v === "string"), false);
    } catch {
      // Guardado roto: se empieza de cero.
    }
  });

  // Al cerrar sesión no queda nada para el próximo que use el teléfono.
  onTokenChange((token) => {
    if (token) return;
    set([], false);
    void storage.remove(key);
  });

  return {
    max,
    get: () => ids,
    set,
    subscribe: (fn: () => void) => {
      listeners.add(fn);
      return () => {
        listeners.delete(fn);
      };
    },
  };
}

const recent = createList("mi-jd-vistos", 10);
const compare = createList("mi-jd-comparar", 3);
/** Unidades por las que ya dejó sus datos sin tener cuenta. */
const asked = createList("mi-jd-consultadas", 30);

/** Saca las unidades que ya no están publicadas, así no ocupan un lugar que no se ve. */
export function keepPublished(published: Set<string>) {
  for (const list of [recent, compare]) {
    const next = list.get().filter((id) => published.has(id));
    if (next.length !== list.get().length) list.set(next);
  }
}

export function addRecent(id: string) {
  recent.set([id, ...recent.get().filter((v) => v !== id)]);
}

export function useRecent() {
  return useSyncExternalStore(recent.subscribe, recent.get, recent.get);
}

export function addAsked(id: string) {
  asked.set([id, ...asked.get().filter((v) => v !== id)]);
}

export function useAsked() {
  return useSyncExternalStore(asked.subscribe, asked.get, asked.get);
}

export function useCompare() {
  const ids = useSyncExternalStore(compare.subscribe, compare.get, compare.get);
  return {
    ids,
    max: compare.max,
    has: (id: string) => ids.includes(id),
    /** false si ya hay tres y no entra otra. */
    toggle: (id: string) => {
      if (ids.includes(id)) compare.set(ids.filter((v) => v !== id));
      else if (ids.length >= compare.max) return false;
      else compare.set([...ids, id]);
      return true;
    },
    replace: (next: string[]) => compare.set(next),
    clear: () => compare.set([]),
  };
}
