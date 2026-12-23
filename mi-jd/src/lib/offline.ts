// Ultimos datos en el telefono, para abrir la app sin señal. SecureStore no sirve para esto (es
// para valores chicos), asi que van en un archivo de la carpeta de cache: es privada de la app y
// no entra en las copias de seguridad del telefono.
import { Platform } from "react-native";

const web = Platform.OS === "web";

export type Saved<T> = { at: string; data: T };
type Name = "me" | "catalogo" | "agencia" | "favoritos";

const webKey = (name: Name) => `mi-jd-datos-${name}`;

// Se carga recien al usarlo: en la vista web el modulo no existe.
async function file(name: Name) {
  const { File, Paths } = await import("expo-file-system");
  return new File(Paths.cache, `mi-jd-${name}.json`);
}

/** Un guardado roto, viejo o que no esta es lo mismo que nada: null. */
export async function readSaved<T>(name: Name): Promise<Saved<T> | null> {
  try {
    let raw: string | null;
    if (web) raw = globalThis.localStorage?.getItem(webKey(name)) ?? null;
    else {
      const f = await file(name);
      raw = f.exists ? await f.text() : null;
    }
    const saved = raw ? (JSON.parse(raw) as Saved<T>) : null;
    return saved?.at && saved.data ? saved : null;
  } catch {
    return null;
  }
}

/** Nunca tira error: si no se pudo guardar, la proxima vez se vuelve a pedir. */
export async function writeSaved<T>(name: Name, data: T): Promise<void> {
  try {
    const raw = JSON.stringify({ at: new Date().toISOString(), data } satisfies Saved<T>);
    if (web) return globalThis.localStorage?.setItem(webKey(name), raw);
    const f = await file(name);
    if (!f.exists) f.create();
    await f.write(raw);
  } catch {
    // Sin espacio o sin el modulo: la app sigue igual, solo que sin datos guardados.
  }
}

export async function clearSaved(name: Name): Promise<void> {
  try {
    if (web) return globalThis.localStorage?.removeItem(webKey(name));
    const f = await file(name);
    if (f.exists) f.delete();
  } catch {
    // Idem.
  }
}
