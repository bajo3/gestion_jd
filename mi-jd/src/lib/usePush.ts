import { useCallback, useEffect, useState } from "react";
import { AppState, Linking, Platform } from "react-native";
import type { PushState } from "./push";

// push.ts se carga al usarlo para que la vista web no toque modulos nativos.
const load = () => import("./push");

/** Estado de las notificaciones en este celular y como activarlas. null mientras no se sabe. */
export function usePush() {
  const [state, setState] = useState<PushState | null>(Platform.OS === "web" ? "unavailable" : null);

  const check = useCallback(async () => {
    if (Platform.OS === "web") return;
    setState(await load().then((push) => push.pushState()).catch(() => "unavailable" as const));
  }, []);

  useEffect(() => {
    void check();
    // Puede volver de los ajustes del celular con el permiso cambiado.
    const sub = AppState.addEventListener("change", (next) => {
      if (next === "active") void check();
    });
    return () => sub.remove();
  }, [check]);

  /** Pide el permiso; si el celular ya no deja preguntar, abre los ajustes. */
  const enable = useCallback(async () => {
    if (state === "blocked") return Linking.openSettings();
    await load()
      .then((push) => push.registerPush({ ask: true }))
      .catch(() => undefined);
    await check();
  }, [state, check]);

  return { state, enable };
}
