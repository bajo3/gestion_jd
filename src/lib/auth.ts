import { useSyncExternalStore } from "react";
import type { Session } from "@supabase/supabase-js";
import { isSupabaseConfigured, supabase } from "@/services/supabaseClient";

/**
 * Sesion del personal con Supabase Auth. Ademas de tener usuario, hay que estar dado de alta
 * en gestion_jd_staff: la base (RLS) aplica la misma regla, esto solo evita mostrar un CRM vacio.
 */
export type AuthStatus = "loading" | "signedOut" | "pending" | "notStaff" | "staff";
export type StaffRole = "admin" | "vendedor";

type AuthState = { status: AuthStatus; session: Session | null; email: string; rol: StaffRole | null };

let state: AuthState = { status: "loading", session: null, email: "", rol: null };
const listeners = new Set<() => void>();
let started = false;

function setState(next: AuthState) {
  state = next;
  listeners.forEach((listener) => listener());
}

/** Estado del usuario en gestion_jd_staff: habilitado (con su rol), pendiente de aprobacion o sin alta. */
async function staffAccess(session: Session): Promise<{ status: AuthStatus; rol: StaffRole | null }> {
  if (!supabase) return { status: "notStaff", rol: null };
  const { data, error } = await supabase
    .from("gestion_jd_staff")
    .select("rol, activo")
    .eq("user_id", session.user.id)
    .maybeSingle();
  // Mientras no este aplicada la migracion de staff (20261207a) la tabla no existe:
  // se deja entrar a cualquier usuario autenticado, como antes con la base abierta.
  if (error) {
    const missing = error.code === "42P01" || error.code === "PGRST205";
    return missing ? { status: "staff", rol: null } : { status: "notStaff", rol: null };
  }
  if (!data) return { status: "notStaff", rol: null };
  if (!data.activo) return { status: "pending", rol: null };
  return { status: "staff", rol: data.rol === "admin" ? "admin" : "vendedor" };
}

async function resolve(session: Session | null) {
  if (!session) {
    setState({ status: "signedOut", session: null, email: "", rol: null });
    return;
  }
  const email = session.user.email ?? "";
  const access = await staffAccess(session);
  setState({ ...access, session, email });
}

function start() {
  if (started) return;
  started = true;

  if (!isSupabaseConfigured || !supabase) {
    // Sin base configurada (desarrollo local) la app usa datos locales y no hay nada que proteger.
    setState({ status: "staff", session: null, email: "", rol: "admin" });
    return;
  }

  void supabase.auth.getSession().then(({ data }) => resolve(data.session));
  supabase.auth.onAuthStateChange((event, session) => {
    // El refresco del token no cambia quien es: no hace falta volver a consultar staff.
    if (event === "TOKEN_REFRESHED" && session) {
      setState({ ...state, session });
      return;
    }
    if (event === "SIGNED_IN" || event === "SIGNED_OUT" || event === "USER_UPDATED") {
      // Fuera del callback: supabase-js no permite consultas dentro de onAuthStateChange.
      window.setTimeout(() => void resolve(session), 0);
    }
  });
}

function subscribe(listener: () => void) {
  start();
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function useAuth() {
  return useSyncExternalStore(subscribe, () => state);
}

export async function login(email: string, password: string) {
  if (!supabase) return "No hay conexión con la base.";
  const { data, error } = await supabase.auth.signInWithPassword({ email: email.trim(), password });
  if (!error) {
    // Se resuelve aca (y no solo en onAuthStateChange) para que la navegacion posterior ya vea la sesion.
    await resolve(data.session);
    return null;
  }
  if (error.message.toLowerCase().includes("invalid")) return "Email o contraseña incorrectos.";
  return `No se pudo iniciar sesión: ${error.message}`;
}

/** Alta del personal: crea el usuario (queda pendiente hasta que un admin lo habilite) y entra. */
export async function register(nombre: string, email: string, password: string) {
  try {
    const response = await fetch("/api/register", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ nombre, email, password }),
    });
    const result = (await response.json().catch(() => ({}))) as { ok?: boolean; error?: string };
    if (!response.ok || !result.ok) return result.error || "No se pudo completar el registro.";
  } catch {
    return "No se pudo conectar. Revisá tu conexión.";
  }
  return login(email, password);
}

/** Vuelve a consultar si el usuario ya fue habilitado. */
export async function refreshAccess() {
  if (!supabase) return;
  const { data } = await supabase.auth.getSession();
  await resolve(data.session);
}

export async function logout() {
  await supabase?.auth.signOut();
  setState({ status: "signedOut", session: null, email: "", rol: null });
}

/** Token del usuario para llamar a los endpoints de /api. */
export async function getAccessToken() {
  if (!supabase) return "";
  const { data } = await supabase.auth.getSession();
  return data.session?.access_token ?? "";
}

/** fetch a /api con el token del usuario. */
export async function apiFetch(input: string, init: RequestInit = {}) {
  const token = await getAccessToken();
  const headers = new Headers(init.headers);
  if (token) headers.set("Authorization", `Bearer ${token}`);
  return fetch(input, { ...init, headers });
}
