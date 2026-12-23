// La conversacion de una consulta, en orden. El primer mensaje es `mensaje`, lo que siguio esta en
// datos.hilo y la ultima respuesta de la agencia en `respuesta` (asi la ve tambien el CRM).
import type { ClientRequest, RequestMessage } from "./types.ts";

type Thread = Pick<ClientRequest, "mensaje" | "respuesta" | "datos" | "created_at" | "updated_at">;

export function threadOf(request: Thread): RequestMessage[] {
  const hilo = Array.isArray(request.datos?.hilo) ? request.datos.hilo.filter((m) => m?.texto) : [];
  return [
    ...(request.mensaje ? [{ de: "cliente", texto: request.mensaje, at: request.created_at } as const] : []),
    ...hilo,
    ...(request.respuesta ? [{ de: "agencia", texto: request.respuesta, at: request.updated_at } as const] : []),
  ];
}

/** Si hubo ida y vuelta (mas que la pregunta y una respuesta). */
export function hasReplies(request: Thread) {
  return Boolean(request.datos?.hilo?.length);
}
