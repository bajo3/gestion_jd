import { useEffect, useState } from "react";
import { supabase } from "@/services/supabaseClient";

/**
 * Los documentos (PDF, fotos de DNI) estan en un bucket privado. En la base quedan guardados con
 * el enlace "publico" de siempre, que sirve como referencia: para abrirlos hay que pedir un enlace
 * firmado, que solo se obtiene con una sesion del personal y vence en una hora.
 */
const PRIVATE_BUCKET = "gestion-jd-documentos";
const MARKER = `/storage/v1/object/public/${PRIVATE_BUCKET}/`;
const SIGNED_SECONDS = 60 * 60;
// Se renueva unos minutos antes de vencer para no entregar un enlace a punto de caducar.
const REUSE_MS = (SIGNED_SECONDS - 5 * 60) * 1000;

const cache = new Map<string, { url: string; until: number }>();

/** Ruta dentro del bucket privado, o null si el enlace es de otro lado (data:, otro bucket, web). */
export function storedPath(url: string) {
  const index = url.indexOf(MARKER);
  if (index < 0) return null;
  const path = url.slice(index + MARKER.length).split("?")[0];
  try {
    return decodeURIComponent(path);
  } catch {
    return path;
  }
}

/** Enlace que se puede abrir ahora. Si no es del bucket privado, devuelve el mismo enlace. */
export async function signedUrl(url: string) {
  const path = storedPath(url);
  if (!path || !supabase) return url;

  const cached = cache.get(path);
  if (cached && cached.until > Date.now()) return cached.url;

  const { data, error } = await supabase.storage.from(PRIVATE_BUCKET).createSignedUrl(path, SIGNED_SECONDS);
  if (error || !data?.signedUrl) return url;
  cache.set(path, { url: data.signedUrl, until: Date.now() + REUSE_MS });
  return data.signedUrl;
}

/** Descarga el archivo (para leer el DNI con IA o meter la foto en un PDF). */
export async function fetchStoredBlob(url: string) {
  const path = storedPath(url);
  if (path && supabase) {
    const { data, error } = await supabase.storage.from(PRIVATE_BUCKET).download(path);
    if (!error && data) return data;
  }
  const response = await fetch(url);
  if (!response.ok) throw new Error(`No se pudo descargar el archivo (${response.status}).`);
  return await response.blob();
}

/** Version para JSX: arranca con el enlace guardado y lo reemplaza por el firmado. */
export function useSignedUrl(url: string) {
  const path = storedPath(url);
  const [signed, setSigned] = useState<{ url: string; value: string } | null>(null);

  useEffect(() => {
    if (!path) return;
    let active = true;
    void signedUrl(url).then((value) => {
      if (active) setSigned({ url, value });
    });
    return () => {
      active = false;
    };
  }, [url, path]);

  if (!path) return url;
  if (signed?.url === url) return signed.value;
  return cache.get(path)?.url ?? "";
}
